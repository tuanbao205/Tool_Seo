"""Suggest independent sub-keywords from Google Suggest VN + AI filtering and angle splitting."""

from typing import Literal

from pydantic import Field

from writer.be_client import BeClient
from writer.context import tagged
from writer.llm import Llm, LlmError
from writer.models import Camel, Intent
from writer.prompts import Prompt, prompt_version

_SYSTEM_TEXT = """Bạn là chuyên gia nghiên cứu từ khóa SEO tiếng Việt cho hệ thống nhiều website độc lập.

Nhiệm vụ: Từ một từ khóa chính và danh sách gợi ý tìm kiếm thực tế từ Google Việt Nam, hãy chọn lọc và đề xuất đúng số lượng từ khóa phụ (long-tail / từ khóa ngách) có nhu cầu tìm kiếm thật, rõ ý định người dùng.

Quy tắc bắt buộc:
1. Mỗi từ khóa phụ sẽ được viết thành MỘT BÀI VIẾT HOÀN TOÀN ĐỘC LẬP trên một website riêng biệt. Không trùng ý định, không giẫm chân từ khóa (cannibalization) với nhau và không lặp nguyên văn từ khóa chính.
2. Ưu tiên giữ lại các từ khóa hay từ danh sách Google Suggest (gán source="google"). Nếu danh sách Google Suggest ít hoặc nhiều nhiễu, tự bổ sung thêm các từ khóa ngách sát nhu cầu thực tế của khách hàng Việt Nam (gán source="ai").
3. Loại bỏ hoàn toàn từ khóa chứa tên thương hiệu đối thủ, từ khóa quá ngắn/chung chung, hoặc từ khóa sai ngữ cảnh sản phẩm.
4. Mỗi từ khóa phụ phải có:
   - keyword: cụm từ khóa tiếng Việt tự nhiên, chữ thường, rõ nghĩa (2–9 từ).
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
    buy_hints = ("mua ", "giá ", "báo giá", "xưởng ", "bán ", "sỉ ", "đặt in", "đặt làm")
    compare_hints = ("so sánh", "nên mua", "nên dùng", "loại nào", "tốt nhất", "review", "ưu nhược")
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


def _fallback_items(
    main_keyword: str,
    google_candidates: list[str],
    existing: set[str],
    count: int,
    page_type: Literal["blog", "product", "mixed"],
) -> list[dict]:
    items: list[dict] = []
    seen = {_norm(main_keyword), *existing}
    for cand in google_candidates:
        cleaned = " ".join(cand.split())
        key = _norm(cleaned)
        if not key or key in seen:
            continue
        seen.add(key)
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
    main_norm = _norm(clean_main)

    raw_suggestions = be.suggest(build_suggest_seeds(clean_main))
    google_candidates: list[str] = []
    seen_google: set[str] = {main_norm, *existing_norm}
    for item in raw_suggestions:
        cleaned = " ".join(item.split())
        key = _norm(cleaned)
        if not key or key in seen_google or len(cleaned) < 3:
            continue
        seen_google.add(key)
        google_candidates.append(cleaned)
        if len(google_candidates) >= 60:
            break

    google_norm_set = {_norm(c) for c in google_candidates}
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
        "Danh sách gợi ý từ Google Suggest Việt Nam:",
        *(f"- {cand}" for cand in google_candidates[:50]),
    ]
    if not google_candidates:
        data_lines.append("(Không lấy được gợi ý từ Google, hãy tự đề xuất các từ khóa phụ sát thị trường Việt Nam và gán source='ai'.)")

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
        seen_out = {main_norm, *existing_norm}
        for row in planned.items:
            kw = " ".join(row.keyword.split())
            key = _norm(kw)
            if not key or key in seen_out:
                continue
            seen_out.add(key)
            pt = page_type if page_type in ("blog", "product") else row.page_type
            src: Literal["google", "ai"] = "google" if key in google_norm_set else row.source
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
            extra = _fallback_items(clean_main, google_candidates, seen_out, count - len(deduped), page_type)
            deduped.extend(extra)
        return {
            "mainKeyword": clean_main,
            "googleCount": len(google_candidates),
            "items": deduped,
        }
    except LlmError:
        fallback = _fallback_items(clean_main, google_candidates, existing_norm, count, page_type)
        if fallback:
            return {
                "mainKeyword": clean_main,
                "googleCount": len(google_candidates),
                "items": fallback,
            }
        raise
