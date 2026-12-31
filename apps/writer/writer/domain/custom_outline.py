"""Smart parser for externally prepared outlines, safe reference URL fetcher, and single-pass writer."""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Iterator
from urllib.parse import urljoin, urlparse

import httpx

from pydantic import BaseModel, Field

from writer.domain.complete import fill_internal_links
from writer.domain.context import safe, tagged
from writer.infra.errors import ApiError
from writer.domain.keywords import deaccent
from writer.infra.llm import LlmError
from writer.domain.models import OutlineDoc
from writer.services.outline_service import dump
from writer.domain.outside import add_outside_link, external_targets
from writer.domain.parts import INTRO, Part, assemble, clean_text
from writer.infra.prompts import Prompt, prompt_version
from writer.domain.site_brand import is_satellite_article, satellite_brand_block
from writer.domain.source_reader import MAX_BYTES, _Parser, _unsafe_host
from writer.infra.sse import event

MAX_REF_URLS = 5
MAX_REF_CHARS_PER_URL = 4500

_MD_HEADING = re.compile(r"^\s*(#{1,6})\s+(.+?)\s*#*\s*$")
_TAG_HEADING = re.compile(r"^\s*(?:\*{1,2}|_{1,2})?(?:H([1-4]))(?:\*{1,2}|_{1,2})?\s*[:\-–—\.]\s*(.+?)\s*$", re.IGNORECASE)
_SUB_NUMBERED = re.compile(r"^\s*(?:\*{1,2})?\d+\.\d+(?:\.\d+)?[.)]?\s+(.+?)\s*$")
_ROMAN_HEADING = re.compile(r"^\s*(?:\*{1,2})?[IVXLCDM]+[.)]\s+(.+?)\s*$")
_TOP_NUMBERED = re.compile(r"^\s*(?:\*{1,2})?\d+[.)]\s+(.+?)\s*$")
_BULLET = re.compile(r"^\s*[-*•+–—]\s+(.+?)\s*$")
_META_LINE = re.compile(
    r"^\s*(?:\*{1,2}|_{1,2})?(title(?:\s*seo)?|meta(?:\s*description)?|mô tả|slug|đường dẫn|sapo|mở bài)(?:\*{1,2}|_{1,2})?\s*[:\-]\s*(.+?)\s*$",
    re.IGNORECASE,
)
_WORD_RANGE_PAREN = re.compile(
    r"[\(\[]\s*(?:~|khoảng\s*)?(\d{2,4})\s*(?:[-–—]\s*(\d{2,4}))?\s*(?:từ|words?)\b[^\)\]]*[\)\]]",
    re.IGNORECASE,
)
_WORD_RANGE = re.compile(r"[\(\[]?\s*(?:~|khoảng\s*)?(\d{2,4})\s*(?:[-–—]\s*(\d{2,4}))?\s*(?:từ|words?)\s*[\)\]]?", re.IGNORECASE)
_FAQ_TITLE = re.compile(r"^(?:faq|câu hỏi thường gặp|hỏi đáp|giải đáp thắc mắc)\b", re.IGNORECASE)
_BRIEF_META_SECTION = re.compile(
    r"(?:chiến lược\s+internal\s+link|internal\s+link|liên kết nội bộ|keyword\s+mapping|phân bổ từ khóa|bộ từ khóa"
    r"|tỷ trọng nội dung|phân bổ nội dung|định hướng triển khai|đánh giá từng heading|những điểm cần tối ưu"
    r"|những vấn đề cần điều chỉnh|lưu ý biên tập|yêu cầu seo|tiêu chí seo|hướng dẫn viết bài|ghi chú biên tập"
    r"|ghi chú cho người viết|outline seo|cấu trúc bài viết|kế hoạch nội dung|mục tiêu bài viết)",
    re.IGNORECASE,
)
_PURE_PERCENT = re.compile(r"^\d{1,3}(?:[.,]\d+)?\s*%$")


def slugify_vi(text: str) -> str:
    plain = deaccent(unicodedata.normalize("NFC", text)).lower()
    slug = re.sub(r"[^a-z0-9]+", "-", plain).strip("-")
    return slug[:60] or "bai-viet-seo"


def _clean_md_bold(text: str) -> str:
    """Strips Markdown bold/italic wrappers and stray leading/trailing `*`/`_` markers from headings and meta fields."""
    cleaned = re.sub(r"\*\*(.+?)\*\*", r"\1", text.strip())
    cleaned = re.sub(r"__(.+?)__", r"\1", cleaned)
    cleaned = re.sub(r"^[\*_]+\s*|\s*[\*_]+$", "", cleaned)
    return cleaned.strip()


def _strip_word_hint(text: str) -> tuple[str, int | None]:
    match = _WORD_RANGE_PAREN.search(text)
    pattern = _WORD_RANGE_PAREN if match else _WORD_RANGE
    if not match:
        match = _WORD_RANGE.search(text)
    if not match:
        return _clean_md_bold(text), None
    low = int(match.group(1))
    high = int(match.group(2)) if match.group(2) else low
    avg = round((low + high) / 2 / 10) * 10
    cleaned = _clean_md_bold(pattern.sub("", text).strip(" -–—:;,."))
    return cleaned, max(40, min(avg, 1200))


def parse_outline_text(raw: str, focus_keyword: str, target_words: int = 1500) -> dict:
    """Parses Markdown, H1/H2/H3 labeled text, numbered outlines, or plain lines into structured outline data.

    Non-article SEO brief sections (e.g. "IV. Chiến lược Internal Link", "Tỷ trọng nội dung", "Keyword Mapping")
    are separated into `briefNotes` so they guide the AI without becoming fake H2 headings in the article.
    """
    focus = " ".join(focus_keyword.split()).strip()
    lines = [line.rstrip() for line in (raw or "").replace("\r\n", "\n").split("\n")]
    has_explicit_headings = any(
        _TAG_HEADING.match(l.strip()) or _MD_HEADING.match(l.strip())
        for l in lines
        if l.strip()
    )
    title = ""
    h1 = ""
    meta = ""
    slug = ""
    sapo_note = ""
    sections: list[dict] = []
    faq: list[str] = []
    brief_notes: list[str] = []
    brief_note_titles: list[str] = []
    in_faq = False
    in_brief_meta = False
    plain_candidates: list[str] = []

    def enter_brief_meta(heading_text: str) -> None:
        nonlocal in_faq, in_brief_meta
        in_faq = False
        in_brief_meta = True
        clean_title = _clean_md_bold(heading_text)
        if clean_title and clean_title not in brief_note_titles:
            brief_note_titles.append(clean_title)
        brief_notes.append(f"### {clean_title}")

    def add_section(level: int, raw_heading: str) -> None:
        nonlocal in_faq, in_brief_meta
        heading, words_hint = _strip_word_hint(_clean_md_bold(raw_heading))
        if not heading:
            return
        if _BRIEF_META_SECTION.search(heading):
            enter_brief_meta(heading)
            return
        if level == 2 and _FAQ_TITLE.search(heading):
            in_faq = True
            in_brief_meta = False
            return
        if in_faq and level == 3:
            faq.append(heading)
            return
        in_faq = False
        in_brief_meta = False
        sections.append({
            "heading": heading,
            "level": 3 if level >= 3 and sections else 2,
            "angle": f"Giải đáp rõ nội dung mục {heading}",
            "mustCover": [],
            "secondary": [],
            "terms": [],
            "needsData": [],
            "targetWords": words_hint or 0,
        })

    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue

        # 1. Explicit metadata lines (Title:, Meta:, Slug:, Sapo:)
        if m_meta := _META_LINE.match(stripped):
            key = m_meta.group(1).lower()
            val = _clean_md_bold(m_meta.group(2))
            if key.startswith("title"):
                title = val
            elif key.startswith(("meta", "mô tả")):
                meta = val
            elif key.startswith(("slug", "đường dẫn")):
                slug = slugify_vi(val)
            elif key.startswith(("sapo", "mở bài")):
                sapo_note = val
            continue

        # 2. Explicit labeled headings (H1:, H2:, H3:) — always exit brief-meta mode
        if m_tag := _TAG_HEADING.match(stripped):
            lvl = int(m_tag.group(1))
            text = _clean_md_bold(m_tag.group(2))
            if lvl == 1:
                h1, _ = _strip_word_hint(text)
                in_faq = False
                in_brief_meta = False
            else:
                add_section(lvl, text)
            continue

        # 3. Markdown headings (# / ## / ### / ####) — unwrap combined forms like `### **H2: ...**`
        if m_md := _MD_HEADING.match(stripped):
            lvl = len(m_md.group(1))
            text = _clean_md_bold(m_md.group(2))
            if inner_meta := _META_LINE.match(text):
                key = inner_meta.group(1).lower()
                val = _clean_md_bold(inner_meta.group(2))
                if key.startswith("title"):
                    title = val
                elif key.startswith(("meta", "mô tả")):
                    meta = val
                elif key.startswith(("slug", "đường dẫn")):
                    slug = slugify_vi(val)
                elif key.startswith(("sapo", "mở bài")):
                    sapo_note = val
                continue
            if inner_tag := _TAG_HEADING.match(text):
                lvl = int(inner_tag.group(1))
                text = _clean_md_bold(inner_tag.group(2))
            if _BRIEF_META_SECTION.search(text):
                enter_brief_meta(text)
                continue
            if lvl == 1:
                h1, _ = _strip_word_hint(text)
                in_faq = False
                in_brief_meta = False
            else:
                add_section(lvl, text)
            continue

        # 4. Roman numeral brief section headers (I., II., III., IV. ...)
        if m_roman := _ROMAN_HEADING.match(stripped):
            text = _clean_md_bold(m_roman.group(1))
            if _BRIEF_META_SECTION.search(text) or has_explicit_headings:
                if _BRIEF_META_SECTION.search(text):
                    enter_brief_meta(text)
                else:
                    # Document section wrapper like "I. Outline bài viết" — do not turn into an H2
                    in_brief_meta = False
                continue
            add_section(2, text)
            continue

        # 5. Numbered sub-heading (1.1. ...)
        if m_sub := _SUB_NUMBERED.match(stripped):
            if in_brief_meta:
                brief_notes.append(stripped)
            else:
                add_section(3, m_sub.group(1))
            continue

        # 6. Numbered top-heading (1. ...)
        if m_top := _TOP_NUMBERED.match(stripped):
            text = _clean_md_bold(m_top.group(1))
            if _BRIEF_META_SECTION.search(text):
                enter_brief_meta(text)
                continue
            if in_brief_meta:
                brief_notes.append(stripped)
                continue
            if in_faq:
                q, _ = _strip_word_hint(text)
                if q:
                    faq.append(q)
            elif has_explicit_headings:
                # Inside an explicit H1/H2/H3 outline, "1. ..." is a numbered note/brief section, not a new H2.
                if sections and len(sections[-1]["mustCover"]) < 8:
                    sections[-1]["mustCover"].append(text)
                else:
                    brief_notes.append(stripped)
            else:
                add_section(2, text)
            continue

        # 7. Unnumbered standalone SEO brief meta-header (e.g. "Tỷ trọng nội dung đề xuất", "Keyword Mapping")
        if _BRIEF_META_SECTION.search(stripped) and len(stripped) <= 90 and not _BULLET.match(stripped):
            enter_brief_meta(stripped)
            continue

        # While inside a brief meta-section (Internal Link table, Keyword Mapping, Tỷ trọng nội dung...), collect as AI notes!
        if in_brief_meta:
            brief_notes.append(stripped)
            continue

        # 8. Bullet items -> FAQ questions (if under FAQ) or mustCover ideas for current section
        if m_bul := _BULLET.match(stripped):
            item, words_hint = _strip_word_hint(_clean_md_bold(m_bul.group(1)))
            if not item or _PURE_PERCENT.match(item):
                if words_hint and sections and sections[-1]["targetWords"] == 0:
                    sections[-1]["targetWords"] = words_hint
                continue
            if in_faq:
                faq.append(item)
            elif sections:
                if words_hint and sections[-1]["targetWords"] == 0:
                    sections[-1]["targetWords"] = words_hint
                if len(sections[-1]["mustCover"]) < 8:
                    sections[-1]["mustCover"].append(item)
            else:
                plain_candidates.append(item)
            continue

        # 9. Standalone word-count line right under a heading (e.g. "150–200 từ")
        cleaned_line, words_hint = _strip_word_hint(stripped)
        if not cleaned_line and words_hint and sections and sections[-1]["targetWords"] == 0:
            sections[-1]["targetWords"] = words_hint
            continue

        # 10. Remaining plain text line
        if _PURE_PERCENT.match(stripped):
            brief_notes.append(stripped)
            continue
        if in_faq:
            if cleaned_line:
                faq.append(cleaned_line)
        elif sections:
            last = sections[-1]
            if words_hint and last["targetWords"] == 0:
                last["targetWords"] = words_hint
            if cleaned_line:
                if not last["mustCover"] and last["angle"].startswith("Giải đáp rõ nội dung mục "):
                    last["angle"] = cleaned_line
                elif len(last["mustCover"]) < 8:
                    last["mustCover"].append(cleaned_line)
        else:
            plain_candidates.append(stripped)

    # Fallback: if the user pasted plain lines without any markers, treat them as H2 headings.
    if not sections and plain_candidates:
        for line in plain_candidates:
            add_section(2, line)

    if not sections:
        raise ApiError(400, "BAD_OUTLINE", "Chưa nhận diện được mục H2/H3 nào trong dàn ý. Hãy nhập ít nhất 1 mục.")

    # Fill targetWords sensibly for sections without explicit counts.
    explicit = sum(s["targetWords"] for s in sections)
    missing = [s for s in sections if s["targetWords"] == 0]
    if missing:
        room = max(len(missing) * 100, target_words - explicit)
        # H2 right before H3 acts as a short lead-in; regular H2/H3 get proportional weight.
        weights = [
            0.4 if (s["level"] == 2 and i + 1 < len(sections) and sections[i + 1]["level"] == 3) else (0.75 if s["level"] == 3 else 1.0)
            for i, s in enumerate(sections)
            if s["targetWords"] == 0
        ]
        total_w = sum(weights) or 1.0
        for sec, w in zip(missing, weights):
            sec["targetWords"] = max(60, round((room * w / total_w) / 10) * 10)

    # Ensure every section has at least 2 concrete mustCover entries (schema expectation) or clean defaults.
    for sec in sections:
        if not sec["mustCover"]:
            sec["mustCover"] = [f"Trình bày đầy đủ và rõ ràng nội dung về {sec['heading']}"]

    resolved_h1 = h1 or title or (focus[:1].upper() + focus[1:] if focus else sections[0]["heading"])
    resolved_title = title or resolved_h1
    resolved_meta = meta or f"Tổng hợp thông tin chi tiết về {focus or resolved_h1}: cấu tạo, tiêu chí lựa chọn và hướng dẫn thực tế từ Hupuna."
    resolved_slug = slug or slugify_vi(focus or resolved_h1)

    return {
        "titles": (resolved_title, resolved_title, resolved_title),
        "h1": resolved_h1,
        "meta": resolved_meta[:160],
        "slug": resolved_slug,
        "focusKeyword": focus,
        "sections": sections,
        "faq": list(dict.fromkeys(q for q in faq if q.strip()))[:8],
        "sapoNote": sapo_note,
        "briefNotes": "\n".join(brief_notes).strip(),
        "briefNoteTitles": brief_note_titles,
        "hasExplicitTitle": bool(title),
        "hasExplicitMeta": bool(meta),
    }


_PROMPT_SECONDARY_RE = re.compile(
    r"^\s*(?:[-*•]\s*)?(?:\*{1,2})?(?:keyword\s+phụ|từ\s+khóa\s+phụ|long[\s-]*tail\s+keywords?)(?:\*{1,2})?\s*[:\-]\s*(.+?)\s*$",
    re.IGNORECASE,
)
_PROMPT_SEMANTIC_RE = re.compile(
    r"^\s*(?:[-*•]\s*)?(?:\*{1,2})?(?:semantic\s+keywords?|lsi(?:\s*/\s*related)?\s+keywords?|related\s+keywords?)(?:\*{1,2})?\s*[:\-]\s*(.+?)\s*$",
    re.IGNORECASE,
)
_PROMPT_LINK_SECTION_RE = re.compile(
    r"^\s*(?:#{1,4}\s*|\*{1,2})?(?:\d+[.)]\s*)?(?:yêu\s+cầu\s+)?(?:internal\s+link|liên\s+kết\s+nội\s+bộ)\b",
    re.IGNORECASE,
)
_PROMPT_ANY_HEADING_RE = re.compile(r"^\s*(?:#{1,4}\s+|\*{2}\s*\d+[.)]|\d+[.)]\s+[A-ZÀ-Ỹ])")


def _split_kw_list(raw: str) -> list[str]:
    out: list[str] = []
    for part in re.split(r"[,;|\n]+", raw):
        cleaned = _clean_md_bold(part).strip(" .;:•-*")
        if 2 <= len(cleaned) <= 90 and len(cleaned.split()) <= 10:
            out.append(cleaned)
    return out


def extract_prompt_signals(prompt_text: str) -> dict[str, list[str]]:
    """Extracts secondary keywords, semantic/LSI terms, and requested internal-link topics from a structured user Prompt."""
    secondary: list[str] = []
    semantic: list[str] = []
    link_hints: list[str] = []
    in_links = False

    for line in (prompt_text or "").replace("\r\n", "\n").split("\n"):
        stripped = line.strip()
        if not stripped:
            continue
        if m_sec := _PROMPT_SECONDARY_RE.match(stripped):
            secondary.extend(_split_kw_list(m_sec.group(1)))
            in_links = False
            continue
        if m_sem := _PROMPT_SEMANTIC_RE.match(stripped):
            semantic.extend(_split_kw_list(m_sem.group(1)))
            in_links = False
            continue
        if _PROMPT_LINK_SECTION_RE.match(stripped):
            in_links = True
            continue
        if in_links:
            if _PROMPT_ANY_HEADING_RE.match(stripped):
                in_links = False
                continue
            if m_bul := _BULLET.match(stripped):
                item = _clean_md_bold(m_bul.group(1)).strip(" .;:—–-")
                # Keep short page/product names (avoid long instruction sentences).
                if item and 2 <= len(item.split()) <= 8 and not re.search(r"^(?:ưu tiên|anchor|không|chèn|tránh)\b", item, re.IGNORECASE):
                    link_hints.append(item)

    def dedup(items: list[str], limit: int) -> list[str]:
        seen: set[str] = set()
        res: list[str] = []
        for item in items:
            key = item.casefold()
            if key not in seen:
                seen.add(key)
                res.append(item)
                if len(res) >= limit:
                    break
        return res

    return {
        "secondary": dedup(secondary, 25),
        "semantic": dedup(semantic, 30),
        "internal_link_hints": dedup(link_hints, 20),
    }


class _SeoMetaOutput(BaseModel):
    title: str = Field(min_length=15, max_length=90)
    meta: str = Field(min_length=60, max_length=200)


def generate_seo_meta_for_outline(
    llm,
    focus: str,
    h1: str,
    sections: list[dict],
    custom_prompt: str,
    *,
    satellite: bool = False,
) -> tuple[str, str] | None:
    """Generates a proper 50-60 char SEO Title and 140-160 char Meta Description honoring the user's Prompt."""
    headings = "\n".join(f"- H{s.get('level', 2)}: {s.get('heading', '')}" for s in sections[:12])
    brand_note = (
        'Tuyệt đối KHÔNG nhắc từ "Hupuna" vì đây là website vệ tinh.'
        if satellite
        else "Bám sát thương hiệu và mục tiêu thương mại nêu trong Prompt."
    )
    sys_text = (
        "Bạn là chuyên gia SEO Onpage tiếng Việt. Hãy viết đúng 1 SEO Title (50–60 ký tự, chứa từ khóa chính) "
        "và 1 Meta Description (140–160 ký tự, chứa từ khóa chính, rõ giá trị/chuyển đổi) "
        f"bám sát dàn ý và Prompt của người biên tập. {brand_note} "
        'Chỉ trả JSON {"title":"...","meta":"..."}, không markdown, không dấu **.'
    )
    question = (
        f"Từ khóa chính: {focus}\n"
        f"H1: {h1}\n"
        f"Các mục chính:\n{headings}\n\n"
        f"Prompt của người biên tập:\n{custom_prompt[:3500]}"
    )
    try:
        out = llm.json_call(
            "outline",
            Prompt("custom-seo-meta", sys_text, prompt_version(sys_text)),
            [],
            question,
            _SeoMetaOutput,
            400,
        )
        title = _clean_md_bold(out.title)[:90]
        meta = _clean_md_bold(out.meta)[:165]
        return (title, meta) if title and meta else None
    except (LlmError, ValueError, Exception):
        return None


def fetch_external_references(urls: list[str]) -> tuple[str, list[dict]]:
    """Safely fetches public http(s) reference URLs (blocking private/loopback hosts) for custom research."""
    clean_urls = list(dict.fromkeys(u.strip() for u in urls if u.strip()))[:MAX_REF_URLS]
    if not clean_urls:
        return "", []
    blocks: list[str] = []
    results: list[dict] = []
    headers = {"user-agent": "Mozilla/5.0 (compatible; HupunaSEOBot/1.0)"}

    with httpx.Client(timeout=15, follow_redirects=False, headers=headers) as client:
        for raw_url in clean_urls:
            current = raw_url
            try:
                content_html = ""
                for _ in range(4):
                    parsed = urlparse(current)
                    if parsed.scheme not in ("http", "https") or not parsed.hostname or _unsafe_host(parsed.hostname):
                        raise ValueError("URL không hợp lệ hoặc bị chặn vì lý do bảo mật")
                    res = client.get(current)
                    if res.status_code in (301, 302, 303, 307, 308):
                        loc = res.headers.get("location")
                        if not loc:
                            raise ValueError("Chuyển hướng không có đích")
                        current = urljoin(current, loc)
                        continue
                    res.raise_for_status()
                    if "text/html" not in res.headers.get("content-type", "").lower():
                        raise ValueError("Trang không phải HTML")
                    if len(res.content) > MAX_BYTES:
                        raise ValueError("Trang quá lớn")
                    content_html = res.content.decode(res.encoding or "utf-8", errors="replace")
                    break
                if not content_html:
                    raise ValueError("Không đọc được nội dung")
                parser = _Parser()
                parser.feed(content_html)
                title = " ".join(parser.title.split()) or urlparse(current).hostname or current
                text = " ".join(" ".join(parser.parts).split())[:MAX_REF_CHARS_PER_URL]
                if not text:
                    raise ValueError("Không trích được văn bản")
                blocks.append(f"### Nguồn tham khảo: {title} ({current})\n{text}")
                results.append({"url": current, "title": title, "ok": True, "chars": len(text)})
            except Exception as err:
                results.append({"url": raw_url, "title": "", "ok": False, "error": str(err)})

    return "\n\n".join(blocks), results


def build_outline_doc(
    parsed: dict,
    *,
    intent: str,
    intents: list[str],
    intent_layout: str,
    page_type: str,
    secondary: list[str],
    facts: str,
) -> dict:
    """Converts parsed outline dictionary into a schema-valid OutlineDoc dict."""
    outline_doc = OutlineDoc.model_validate({
        "outline": {
            "titles": parsed["titles"],
            "h1": parsed["h1"],
            "meta": parsed["meta"],
            "slug": parsed["slug"],
            "focusKeyword": parsed["focusKeyword"],
            "sections": parsed["sections"],
            "faq": parsed["faq"],
            "reader": f"Người đang tìm hiểu hoặc chọn mua về {parsed['focusKeyword']}",
            "articleGoal": f"Giải đáp trọn vẹn theo dàn ý về {parsed['focusKeyword']}",
        },
        "chosenTitle": 0,
        "brief": {
            "intent": intent,
            "intents": intents or [intent],
            "intentLayout": intent_layout,
            "pageType": page_type,
            "secondaryKeywords": secondary,
            "lockedHeadings": [s["heading"] for s in parsed["sections"]],
            "facts": facts,
        },
    })
    return dump(outline_doc)


def _split_markdown_by_sections(markdown: str, sections: list[dict], faq_questions: list[str]) -> tuple[str, list[str], list[dict]]:
    """Maps a single-pass Markdown article back to intro, ordered section bodies, and FAQ answers."""
    text = markdown.replace("\r\n", "\n").strip()
    # Strip optional leading H1 line
    text = re.sub(r"^\s*#\s+[^\n]+\n+", "", text)

    heading_rx = re.compile(r"(?m)^\s*(#{2,3})\s+(.+?)\s*#*\s*$")
    matches = list(heading_rx.finditer(text))
    if not matches:
        return clean_text(text), [""] * len(sections), [{"question": q, "answer": ""} for q in faq_questions]

    intro = clean_text(text[: matches[0].start()])
    raw_blocks: list[tuple[int, str, str]] = []
    for idx, match in enumerate(matches):
        lvl = len(match.group(1))
        title = _clean_md_bold(match.group(2))
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(text)
        body = clean_text(text[match.end() : end])
        raw_blocks.append((lvl, title, body))

    # Extract FAQ block if present
    faq_out: list[dict] = []
    content_blocks: list[tuple[int, str, str]] = []
    in_faq = False
    for lvl, title, body in raw_blocks:
        if lvl == 2 and _FAQ_TITLE.search(title):
            in_faq = True
            continue
        if in_faq and lvl == 3:
            faq_out.append({"question": title, "answer": body})
            continue
        in_faq = False
        content_blocks.append((lvl, title, body))

    def norm(s: str) -> str:
        return re.sub(r"[^a-z0-9]+", " ", deaccent(s).lower()).strip()

    used: set[int] = set()
    section_texts: list[str] = []
    for idx, sec in enumerate(sections):
        target_key = norm(sec["heading"])
        chosen = next((i for i, (_, t, _) in enumerate(content_blocks) if i not in used and norm(t) == target_key), None)
        if chosen is None:
            chosen = next((i for i, (_, t, _) in enumerate(content_blocks) if i not in used and (target_key in norm(t) or norm(t) in target_key)), None)
        if chosen is None and idx < len(content_blocks) and idx not in used:
            chosen = idx
        if chosen is not None:
            used.add(chosen)
            section_texts.append(content_blocks[chosen][2])
        else:
            section_texts.append("")

    if not faq_out and faq_questions:
        faq_out = [{"question": q, "answer": ""} for q in faq_questions]

    return intro, section_texts, faq_out


def write_single_pass(service, article_id: int, user: str) -> Iterator[bytes]:
    """Writes the entire article in ONE cohesive pass following the user's outline + custom prompt + reference material."""
    article, doc, cached = service._context(article_id)
    outline = doc["outline"]
    sections = outline["sections"]
    faq_questions = outline.get("faq") or []
    target_total = sum(s.get("targetWords") or 120 for s in sections)

    yield event("status", {"message": "AI đang viết liền mạch toàn bài theo dàn ý & Prompt của bạn…"})

    outline_lines = [f"# {outline.get('h1') or outline['titles'][0]}"]
    for sec in sections:
        prefix = "##" if sec.get("level", 2) == 2 else "###"
        outline_lines.append(f"{prefix} {sec['heading']} (~{sec.get('targetWords', 150)} từ)")
        for idea in sec.get("mustCover") or []:
            outline_lines.append(f"- {idea}")
    if faq_questions:
        outline_lines.append("## Câu hỏi thường gặp")
        for q in faq_questions:
            outline_lines.append(f"### {q}")

    strict = (article.get("custom_prompt_mode") or "blend") == "strict"
    satellite = is_satellite_article(article)
    role_line = (
        "Bạn là chuyên gia viết bài SEO tiếng Việt về ngành bao bì đóng gói. "
        if satellite
        else "Bạn là chuyên gia viết bài SEO tiếng Việt cho Hupuna (công ty bao bì). "
    )
    system_prompt = (
        role_line
        + "Hãy viết trọn vẹn 1 bài viết mạch lạc, tự nhiên, bám sát chính xác dàn ý Markdown được cung cấp "
        "(giữ nguyên đúng từng tiêu đề ## và ### theo đúng thứ tự, không tự bỏ mục hay đổi tên mục). "
        "Mở bài ngay đầu (không viết lại H1), sau đó lần lượt từng ## và ###, cuối cùng trả lời ## Câu hỏi thường gặp (nếu dàn ý có). "
        "Không bịa giá bán hay chính sách chưa có trong tài liệu; không dùng emoji, không chèn URL thô."
    )
    if not strict:
        system_prompt += (
            " Viết trung tính khách quan, gọi người đọc là 'bạn' (tuyệt đối không nhắc Hupuna, không xưng 'chúng tôi' hay 'quý khách'); đoạn ngắn 2–4 câu, câu rõ nghĩa, số liệu viết bằng chữ số."
            if satellite
            else " Xưng 'Hupuna', gọi người đọc là 'bạn'; đoạn ngắn 2–4 câu, câu rõ nghĩa, số liệu viết bằng chữ số."
        )

    question = "\n\n".join([
        tagged("dan_y_bat_buoc", "\n".join(outline_lines)),
        tagged("yeu_cau_viet", f"Tổng độ dài mục tiêu: khoảng {target_total} từ. Hãy viết đầy đủ tất cả các mục trong <dan_y_bat_buoc> bằng Markdown chuẩn."),
    ])

    chunks: list[str] = []
    max_tokens = max(2500, min(8000, int(target_total * 2.8) + 800))
    prompt_obj = Prompt("single-pass", system_prompt, prompt_version(system_prompt))
    for piece in service.llm.stream_text("section", prompt_obj, cached, question, max_tokens):
        chunks.append(piece)

    raw_md = "".join(chunks).strip()
    intro, sec_texts, faq_items = _split_markdown_by_sections(raw_md, sections, faq_questions)
    parts = [Part(INTRO, intro, bool(intro)), *[Part(i, txt, bool(txt)) for i, txt in enumerate(sec_texts)]]
    draft_doc = assemble(doc, parts, faq_items)

    # Auto internal & external links when enabled
    if (article.get("style") or {}).get("addLinks", True):
        idea_links = article.get("idea_links") or []
        if idea_links:
            draft_doc = fill_internal_links(
                draft_doc,
                [t for t in idea_links if t.get("kind") != "external"],
                article["focus_keyword"],
                satellite=satellite,
            )
        if service.external_links:
            draft_doc = add_outside_link(draft_doc, article, external_targets(service.external_links)) or draft_doc

    yield event("status", {"message": "Đang chấm bài theo bộ quy tắc SEO…"})
    report = service.check(article, doc, draft_doc)
    version_id = service._save(article_id, draft_doc, report, "ai", "Viết liền mạch từ dàn ý & Prompt riêng", user)
    yield event("done", {"versionId": version_id, "incomplete": draft_doc["incomplete"]})


def _strip_inline_links(text: str) -> str:
    """Internal links are managed separately in DraftDoc.links; keep only anchor text inside section prose."""
    return re.sub(r"\[([^\]]+)\]\(https?://[^)]+\)", r"\1", text)


def _extract_article_from_markdown(markdown: str, focus: str) -> tuple[str, str, list[dict], list[dict]]:
    """Extracts (h1, intro, sections[{heading,level,text}], faq[{question,answer}]) from a generated Markdown article."""
    text = _strip_inline_links(markdown.replace("\r\n", "\n").strip())
    # Strip optional code fences wrapping the whole output
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z0-9_-]*\n", "", text)
        text = re.sub(r"\n```\s*$", "", text).strip()

    h1 = ""
    if m_h1 := re.match(r"^\s*#\s+(.+?)\s*#*\s*(?:\n+|$)", text):
        h1 = _clean_md_bold(m_h1.group(1))
        text = text[m_h1.end() :]

    heading_rx = re.compile(r"(?m)^\s*(#{2,3})\s+(.+?)\s*#*\s*$")
    matches = list(heading_rx.finditer(text))
    if not matches:
        fallback_h1 = h1 or (focus[:1].upper() + focus[1:])
        return fallback_h1, "", [{"heading": fallback_h1, "level": 2, "text": clean_text(text)}], []

    intro = clean_text(text[: matches[0].start()])
    sections: list[dict] = []
    faq: list[dict] = []
    in_faq = False
    for idx, match in enumerate(matches):
        lvl = len(match.group(1))
        title = _clean_md_bold(match.group(2))
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(text)
        body = clean_text(text[match.end() : end])
        if lvl == 2 and _FAQ_TITLE.search(title):
            in_faq = True
            continue
        if in_faq and lvl == 3:
            faq.append({"question": title, "answer": body})
            continue
        in_faq = False
        clean_title, _ = _strip_word_hint(title)
        if not clean_title:
            continue
        if _BRIEF_META_SECTION.search(clean_title) or re.search(
            r"^(?:thông tin chung|tránh keyword cannibalization|cần xác nhận|đoạn mở đầu|mở bài|sapo)\b",
            clean_title,
            re.IGNORECASE,
        ):
            if re.match(r"^(?:đoạn mở đầu|mở bài|sapo)\b", clean_title, re.IGNORECASE) and not intro:
                intro = body
            continue
        sections.append({"heading": clean_title, "level": 3 if lvl >= 3 and sections else 2, "text": body})

    resolved_h1 = h1 or (focus[:1].upper() + focus[1:])
    if not sections:
        sections = [{"heading": resolved_h1, "level": 2, "text": intro or clean_text(text)}]
        intro = ""
    return resolved_h1, intro, sections, faq


def write_direct_from_prompt(service, article_id: int, user: str) -> Iterator[bytes]:
    """Executes a user-prepared complete Prompt directly in one pass, then extracts Outline + Draft into the editor."""
    from writer import views
    from writer.domain.brief import reference
    from writer.domain.context import render_reference

    article = views.require_article(service.store, article_id)
    focus = article["focus_keyword"]
    user_prompt = (article.get("custom_prompt") or "").strip()
    custom_research = (article.get("custom_research") or "").strip()
    strict = (article.get("custom_prompt_mode") or "blend") == "strict"
    target_words = int((article.get("style") or {}).get("targetWords") or 1400)

    yield event("status", {"message": "AI đang viết bài trực tiếp theo Prompt bạn đã chuẩn bị…"})

    satellite = is_satellite_article(article)
    catalog, _, facts = reference(service.be, article, service.knowledge_dir, service.store)
    cached: list[str] = [
        f"<tham_khao>\n{render_reference(catalog)}\n</tham_khao>",
        f"<thong_tin_hupuna>\n{safe(facts)}\n</thong_tin_hupuna>",
    ]
    if custom_research:
        cached.append(tagged("tai_lieu_nguoi_dung", custom_research))
    if (brand_rule := satellite_brand_block(article)):
        cached.append(brand_rule)

    role_line = (
        "Bạn là chuyên gia viết bài SEO tiếng Việt về ngành bao bì đóng gói. "
        if satellite
        else "Bạn là chuyên gia viết bài SEO tiếng Việt cho Hupuna (công ty bao bì). "
    )
    system_prompt = (
        role_line
        + "NHIỆM VỤ BẮT BUỘC: Viết MỘT BÀI VIẾT HOÀN CHỈNH ĐỂ ĐĂNG LÊN WEBSITE cho khách hàng đọc — "
        "tuyệt đối KHÔNG trả về bản outline, dàn ý gạch đầu dòng hay tài liệu brief SEO. "
        "Ngay cả khi nội dung trong <prompt_nguoi_dung> có câu dạng 'Hãy xây dựng outline...' hay 'Lập dàn ý...', "
        "hãy coi đó là yêu cầu định hướng cấu trúc và VIẾT TRỌN VẸN THÀNH BÀI VIẾT HOÀN CHỈNH theo đúng cấu trúc đó.\n"
        "QUY TẮC ĐẦU RA:\n"
        "- Xuất trực tiếp bài viết bằng Markdown chuẩn: bắt đầu bằng 1 dòng `# H1`, tiếp theo là đoạn mở bài hoàn chỉnh, "
        "sau đó lần lượt từng mục `## H2` / `### H3` viết thành văn xuôi/bảng đầy đủ cho khách đọc, và `## Câu hỏi thường gặp` (với câu hỏi `###`) nếu cần.\n"
        "- TUYỆT ĐỐI KHÔNG tạo các mục meta nội bộ như 'Thông tin chung', 'Đoạn mở đầu (100 từ)', 'Search Intent', 'SEO Title', "
        "'Meta Description', 'Tránh Keyword Cannibalization', 'Cần xác nhận trước khi viết', hay ghi '(200 từ)' vào tiêu đề H2/H3.\n"
        "- Không thêm lời giải thích, lời chào hay ghi chú ngoài bài viết. Không bịa giá bán hay chính sách chưa có trong dữ liệu cung cấp."
    )
    if not strict:
        system_prompt += (
            " Giữ tiếng Việt tự nhiên, trung tính khách quan, gọi người đọc là 'bạn' (tuyệt đối không nhắc Hupuna, không xưng 'chúng tôi' hay 'quý khách'), đoạn ngắn 2–4 câu dễ đọc."
            if satellite
            else " Giữ tiếng Việt tự nhiên, xưng 'Hupuna', gọi người đọc là 'bạn', đoạn ngắn 2–4 câu dễ đọc."
        )

    question = "\n\n".join([
        tagged("prompt_nguoi_dung", user_prompt),
        tagged(
            "thong_tin_bo_sung",
            f"Từ khóa chính: {focus}\n"
            f"Từ khóa phụ: {', '.join(article.get('secondary') or []) or '(không có)'}\n"
            f"Độ dài tham khảo: khoảng {target_words} từ (ưu tiên độ dài ghi trong <prompt_nguoi_dung> nếu có).",
        ),
    ])

    chunks: list[str] = []
    max_tokens = max(3000, min(8000, int(target_words * 3) + 1000))
    prompt_obj = Prompt("direct-prompt", system_prompt, prompt_version(system_prompt))
    for piece in service.llm.stream_text("section", prompt_obj, cached, question, max_tokens):
        chunks.append(piece)

    raw_md = "".join(chunks).strip()
    h1, intro, sections, faq_items = _extract_article_from_markdown(raw_md, focus)

    parsed_outline = {
        "titles": (h1, h1, h1),
        "h1": h1,
        "meta": f"Tổng hợp thông tin chi tiết về {focus}: quy cách, hướng dẫn lựa chọn và giải đáp thực tế từ Hupuna."[:160],
        "slug": slugify_vi(focus),
        "focusKeyword": focus,
        "sections": [
            {
                "heading": sec["heading"],
                "level": sec["level"],
                "angle": sec["heading"],
                "mustCover": [sec["heading"]],
                "secondary": [],
                "terms": [],
                "needsData": [],
                "targetWords": max(50, len(sec["text"].split())),
            }
            for sec in sections
        ],
        "faq": [item["question"] for item in faq_items],
    }

    intents = article.get("intents") or [article.get("intent") or "informational"]
    outline_doc = build_outline_doc(
        parsed_outline,
        intent=intents[0],
        intents=intents,
        intent_layout=article.get("intent_layout") or "blocks",
        page_type=article.get("page_type") or "blog",
        secondary=article.get("secondary") or [],
        facts=article.get("facts") or "",
    )
    outline_version_id = service.store.add_version(
        article_id, "outline", outline_doc, None, "ai", "Dàn ý rút ra từ bài viết theo Prompt sẵn", user,
    )
    service.store.update_article(
        article_id,
        outline_version_id=outline_version_id,
        outline_approval_version_id=outline_version_id,
    )

    parts = [Part(INTRO, intro, bool(intro)), *[Part(i, sec["text"], bool(sec["text"])) for i, sec in enumerate(sections)]]
    draft_doc = assemble(outline_doc, parts, faq_items)

    if (article.get("style") or {}).get("addLinks", True):
        idea_links = article.get("idea_links") or []
        if idea_links:
            draft_doc = fill_internal_links(
                draft_doc,
                [t for t in idea_links if t.get("kind") != "external"],
                focus,
                satellite=satellite,
            )
        if service.external_links:
            draft_doc = add_outside_link(draft_doc, article, external_targets(service.external_links)) or draft_doc

    yield event("status", {"message": "Đang chấm bài theo bộ quy tắc SEO…"})
    fresh_article = views.require_article(service.store, article_id)
    report = service.check(fresh_article, outline_doc, draft_doc)
    version_id = service._save(article_id, draft_doc, report, "ai", "Viết trực tiếp từ Prompt có sẵn", user)
    yield event("done", {"versionId": version_id, "incomplete": draft_doc["incomplete"]})

