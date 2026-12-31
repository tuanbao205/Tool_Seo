"""Suggest independent sub-keywords from Google Suggest VN + AI filtering and angle splitting."""

import re
import unicodedata
from typing import Literal

from pydantic import Field

from writer.infra.be_client import BeClient
from writer.domain.context import tagged
from writer.infra.llm import Llm, LlmError
from writer.domain.models import Camel, Intent
from writer.infra.prompts import Prompt, prompt_version

_SYSTEM_TEXT = """Bạn là chuyên gia nghiên cứu từ khóa SEO tiếng Việt cho hệ thống nhiều website độc lập.

Nhiệm vụ: Từ một từ khóa chính và danh sách gợi ý tìm kiếm thực tế từ Google Việt Nam, hãy chọn lọc và đề xuất đúng số lượng từ khóa phụ (long-tail / từ khóa ngách) có nhu cầu tìm kiếm thật, rõ ý định người dùng.

Quy tắc bắt buộc:
1. Mỗi từ khóa phụ sẽ được viết thành MỘT BÀI VIẾT HOÀN TOÀN ĐỘC LẬP trên một website riêng biệt. Không trùng ý định, không giẫm chân từ khóa (cannibalization) với nhau và không lặp nguyên văn từ khóa chính.
2. 100% từ khóa phụ trả về PHẢI là tiếng Việt có dấu chuẩn xác (ví dụ nếu gợi ý Google là "tui giay dung qua" thì bắt buộc chuẩn hóa thành "túi giấy đựng quà"). Tuyệt đối KHÔNG trả từ khóa không dấu.
3. Ưu tiên giữ lại và chuẩn hóa dấu các từ khóa sát sản phẩm từ danh sách Google Suggest (gán source="google"). Nếu danh sách Google Suggest ít hoặc nhiều nhiễu, tự bổ sung thêm các từ khóa ngách sát nhu cầu thực tế của khách hàng Việt Nam (gán source="ai").
4. Loại bỏ hoàn toàn từ khóa lạc đề, từ khóa chứa tên thương hiệu đối thủ, từ khóa quá ngắn/chung chung, hoặc từ khóa sai ngữ cảnh sản phẩm.
5. Mỗi từ khóa phụ phải có:
   - keyword: cụm từ khóa tiếng Việt có dấu chuẩn, tự nhiên, chữ thường, rõ nghĩa (2–9 từ).
   - angle: 1 câu ngắn gọn (10–25 từ) nêu góc tiếp cận riêng của bài viết độc lập này (trả lời câu hỏi cụ thể gì, viết cho ai) để không trùng bố cục với các bài khác.
   - pageType: "product" nếu người tìm muốn xem quy cách/giá/mua hàng trực tiếp; "blog" nếu muốn tìm hiểu, so sánh, hướng dẫn chọn hoặc ứng dụng thực tế.
   - intent: "informational" | "commercial" | "transactional" | "navigational".
   - source: "google" nếu lấy hoặc chuẩn hóa trực tiếp từ danh sách Google Suggest đã cung cấp, ngược lại "ai".
"""

_PROMPT = Prompt(
    name="subkeywords",
    text=_SYSTEM_TEXT,
    version=prompt_version(_SYSTEM_TEXT),
)

_VI_ACCENT_RE = re.compile(
    r"[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]",
    re.IGNORECASE,
)


class SubKeywordItem(Camel):
    keyword: str = Field(min_length=2, max_length=200)
    angle: str = Field(default="", max_length=300)
    page_type: Literal["blog", "product"] = "blog"
    intent: Intent = "informational"
    source: Literal["google", "ai"] = "google"


class SubKeywordPlan(Camel):
    items: list[SubKeywordItem] = Field(min_length=1, max_length=20)


def _norm(value: str) -> str:
    return " ".join(value.strip().lower().split())


def _strip_accents(value: str) -> str:
    cleaned = value.replace("đ", "d").replace("Đ", "D")
    nfd = unicodedata.normalize("NFD", cleaned)
    no_marks = "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")
    return " ".join(re.findall(r"[a-z0-9]+", no_marks.lower()))


def _has_vi_accents(value: str) -> bool:
    return bool(_VI_ACCENT_RE.search(value))


def _is_relevant_to_main(candidate: str, main_keyword: str) -> bool:
    """Keep only suggestions that actually relate to the main keyword (drops DuckDuckGo noise like 'danh gia tu duy')."""
    main_plain = _strip_accents(main_keyword)
    cand_plain = _strip_accents(candidate)
    if not main_plain or not cand_plain:
        return False
    if main_plain in cand_plain:
        return True
    main_tokens = [t for t in main_plain.split() if len(t) >= 2]
    if not main_tokens:
        return False
    cand_tokens = set(cand_plain.split())
    matched = sum(1 for t in main_tokens if t in cand_tokens)
    min_needed = len(main_tokens) if len(main_tokens) <= 2 else 2
    return matched >= min_needed


def build_suggest_seeds(main_keyword: str) -> list[str]:
    kw = " ".join(main_keyword.split())
    seeds = [
        kw,
        f"cách chọn {kw}",
        f"{kw} là gì",
        f"giá {kw}",
        f"kích thước {kw}",
        f"so sánh {kw}",
    ]
    return list(dict.fromkeys(seeds))[:6]


def _guess_meta(keyword: str, mode: Literal["blog", "product", "mixed"]) -> tuple[Literal["blog", "product"], Intent]:
    low = _norm(keyword)
    buy_hints = ("mua ", "giá ", "báo giá", "xưởng ", "bán ", "sỉ ", "đặt in", "đặt làm", "gia ")
    compare_hints = ("so sánh", "nên mua", "nên dùng", "loại nào", "tốt nhất", "review", "ưu nhược", "so sanh")
    if mode == "product":
        return "product", "transactional"
    if mode == "blog":
        if any(h in low for h in compare_hints):
            return "blog", "commercial"
        return "blog", "informational"
    if any(h in low for h in buy_hints):
        return "product", "transactional"
    if any(h in low for h in compare_hints):
        return "blog", "commercial"
    return "blog", "informational"


def _filter_google_candidates(
    raw_suggestions: list[str],
    main_keyword: str,
    existing_norm: set[str],
) -> list[str]:
    """Filters irrelevant suggestions and prefers accented Vietnamese over accentless duplicates."""
    main_plain = _strip_accents(main_keyword)
    existing_plain = {_strip_accents(k) for k in existing_norm}

    # Prefer accented version when both accented and unaccented exist for the same phrase.
    by_plain: dict[str, str] = {}
    order: list[str] = []
    for item in raw_suggestions:
        cleaned = " ".join(item.split())
        if len(cleaned) < 3:
            continue
        if not _is_relevant_to_main(cleaned, main_keyword):
            continue
        plain = _strip_accents(cleaned)
        if not plain or plain == main_plain or plain in existing_plain:
            continue
        if plain not in by_plain:
            by_plain[plain] = cleaned
            order.append(plain)
        elif _has_vi_accents(cleaned) and not _has_vi_accents(by_plain[plain]):
            by_plain[plain] = cleaned

    accented = [by_plain[p] for p in order if _has_vi_accents(by_plain[p])]
    unaccented = [by_plain[p] for p in order if not _has_vi_accents(by_plain[p])]
    return (accented + unaccented)[:60]


def _fallback_items(
    main_keyword: str,
    google_candidates: list[str],
    existing: set[str],
    count: int,
    page_type: Literal["blog", "product", "mixed"],
) -> list[dict]:
    items: list[dict] = []
    seen_plain = {_strip_accents(main_keyword), *(_strip_accents(k) for k in existing)}
    # Strongly prefer accented Vietnamese candidates in fallback mode.
    ordered = [c for c in google_candidates if _has_vi_accents(c)]
    if len(ordered) < count:
        ordered = ordered + [c for c in google_candidates if not _has_vi_accents(c)]
    for cand in ordered:
        cleaned = " ".join(cand.split())
        plain = _strip_accents(cleaned)
        if not plain or plain in seen_plain:
            continue
        seen_plain.add(plain)
        pt, intent = _guess_meta(cleaned, page_type)
        items.append({
            "keyword": cleaned,
            "angle": f"Bài viết độc lập giải đáp cụ thể nhu cầu tìm kiếm \"{cleaned}\".",
            "pageType": pt,
            "intent": intent,
            "source": "google",
        })
        if len(items) >= count:
            break
    return items


def suggest_subkeywords(
    be: BeClient,
    llm: Llm,
    main_keyword: str,
    existing_keywords: list[str] | None = None,
    count: int = 8,
    page_type: Literal["blog", "product", "mixed"] = "mixed",
) -> dict:
    """Fetches free Google Suggest VN candidates, then uses the active LLM to filter and split independent angles."""
    clean_main = " ".join(main_keyword.split())
    existing_norm = {_norm(k) for k in (existing_keywords or []) if k.strip()}

    raw_suggestions = be.suggest(build_suggest_seeds(clean_main))
    google_candidates = _filter_google_candidates(raw_suggestions, clean_main, existing_norm)
    google_plain_set = {_strip_accents(c) for c in google_candidates}

    type_rule = (
        "Tất cả đều ưu tiên dạng bài blog chia sẻ kiến thức/tư vấn (pageType='blog')."
        if page_type == "blog"
        else "Tất cả đều ưu tiên trang sản phẩm/quy cách/báo giá (pageType='product')."
        if page_type == "product"
        else "Kết hợp linh hoạt giữa bài blog (kiến thức, chọn loại, so sánh) và trang sản phẩm (quy cách, giá, mua hàng) tùy ý định từng từ khóa."
    )

    data_lines = [
        f"Từ khóa chính: {clean_main}",
        f"Số lượng từ khóa phụ cần trả về: {count}",
        f"Định hướng loại bài: {type_rule}",
        f"Từ khóa đã có (KHÔNG được trả trùng): {', '.join(existing_keywords or []) or '(chưa có)'}",
        "Danh sách gợi ý từ Google Suggest Việt Nam (đã lọc sơ bộ, nếu có từ không dấu hãy khôi phục dấu tiếng Việt chuẩn):",
        *(f"- {cand}" for cand in google_candidates[:50]),
    ]
    if not google_candidates:
        data_lines.append("(Không lấy được gợi ý từ Google, hãy tự đề xuất các từ khóa phụ có dấu tiếng Việt chuẩn sát thị trường Việt Nam và gán source='ai'.)")

    try:
        planned = llm.json_call(
            "angles",
            _PROMPT,
            [],
            tagged("du_lieu", "\n".join(data_lines)),
            SubKeywordPlan,
            2500,
        )
        deduped: list[dict] = []
        seen_plain = {_strip_accents(clean_main), *(_strip_accents(k) for k in existing_norm)}
        for row in planned.items:
            kw = " ".join(row.keyword.split())
            plain = _strip_accents(kw)
            if not plain or plain in seen_plain:
                continue
            seen_plain.add(plain)
            pt = page_type if page_type in ("blog", "product") else row.page_type
            src: Literal["google", "ai"] = "google" if plain in google_plain_set else row.source
            deduped.append({
                "keyword": kw,
                "angle": row.angle.strip() or f"Bài viết độc lập phân tích chi tiết về {kw}.",
                "pageType": pt,
                "intent": row.intent,
                "source": src,
            })
            if len(deduped) >= count:
                break
        if len(deduped) < count and google_candidates:
            extra = _fallback_items(clean_main, google_candidates, seen_plain, count - len(deduped), page_type)
            deduped.extend(extra)
        return {
            "mainKeyword": clean_main,
            "googleCount": len(google_candidates),
            "aiUsed": True,
            "aiWarning": None,
            "items": deduped,
        }
    except LlmError as error:
        fallback = _fallback_items(clean_main, google_candidates, existing_norm, count, page_type)
        if fallback:
            return {
                "mainKeyword": clean_main,
                "googleCount": len(google_candidates),
                "aiUsed": False,
                "aiWarning": f"AI chưa phản hồi ({error}) nên hệ thống đang lấy tạm gợi ý Google Việt Nam. Hãy chọn model đang hoạt động (như Claude của bạn) rồi thử lại.",
                "items": fallback,
            }
        raise
