"""Khung bài cho từng kiểu bài và phiếu cho từng loại hàng: có sẵn trong mã nguồn, người dùng sửa hoặc thêm trên web."""

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from writer.domain.knowledge import fold
from writer.infra.prompts import PROMPT_DIR

SHEET_DOC = "Phiếu sản phẩm"
MAX_SHEETS = 2
FALLBACK = {"product": "danh_muc", "blog": "kien_thuc"}
SHEET_PARTS = {"specs": "Thông số phải nêu", "questions": "Khách hay hỏi", "mistakes": "Không được viết sai"}
# Bài tạo trước khi có khung ghi việc này trong ghi chú.
CUSTOM_NOTE = "Dịch vụ sản xuất / gia công theo yêu cầu —"


def plain(text: str) -> str:
    return " ".join(re.findall(r"\w+", unicodedata.normalize("NFC", text).lower()))


@lru_cache(maxsize=1)
def built_in_frames() -> tuple[dict, ...]:
    """Cùng danh sách với packages/shared/src/article-frames.ts; một test giữ hai bản giống nhau."""
    listed = json.loads((Path(__file__).resolve().parents[1] / "data" / "article-frames.json").read_text(encoding="utf-8"))
    return tuple(f | {"body": (PROMPT_DIR / "frames" / f"{f['id']}.md").read_text(encoding="utf-8").strip()} for f in listed)


@lru_cache(maxsize=1)
def built_in_sheets() -> tuple[dict, ...]:
    return tuple(json.loads((Path(__file__).resolve().parents[1] / "data" / "product-sheets.json").read_text(encoding="utf-8")))


@lru_cache(maxsize=1)
def built_in_prompts() -> tuple[dict, ...]:
    """Bộ Prompt viết bài mẫu dựng sẵn để team chọn nhanh hoặc sửa lại dùng chung."""
    return (
        {
            "id": "blog_ve_tinh",
            "name": "Blog vệ tinh tư vấn chuyên sâu",
            "pageType": "blog",
            "mode": "blend",
            "description": "Viết giọng chuyên gia thực tế, ưu tiên giải đáp rõ ràng và không bán hàng lộ liễu.",
            "body": (
                "- Viết theo góc nhìn người có kinh nghiệm thực tế ngành bao bì, giải thích rõ nguyên nhân và ví dụ tình huống cụ thể.\n"
                "- Không bán hàng dồn dập ở thân bài; chỉ nhắc giải pháp Hupuna ngắn gọn, tự nhiên ở phần kết.\n"
                "- Ưu tiên câu ngắn, bảng hoặc gạch đầu dòng khi so sánh thông số để người đọc dễ quét nhanh."
            ),
        },
        {
            "id": "san_pham_chuyen_doi",
            "name": "Trang sản phẩm tập trung chuyển đổi",
            "pageType": "product",
            "mode": "blend",
            "description": "Đi thẳng vào kích thước, quy cách có sẵn, ứng dụng thực tế và lý do chọn mua tại Hupuna.",
            "body": (
                "- Trình bày súc tích, tập trung vào quy cách, độ bền, ứng dụng thực tế và lợi ích trực tiếp cho người mua sỉ/lẻ.\n"
                "- Không lan man giải thích khái niệm cơ bản quá dài; dẫn dắt tự nhiên sang bước chọn quy cách phù hợp.\n"
                "- Làm nổi bật điểm mạnh hàng có sẵn, cắt/in theo yêu cầu (khi có trong dữ liệu Hupuna)."
            ),
        },
        {
            "id": "bam_sat_prompt",
            "name": "Bám sát 100% dàn ý & Prompt riêng",
            "pageType": "all",
            "mode": "strict",
            "description": "Nới lỏng khuôn mẫu mặc định, ưu tiên tối đa phong cách và yêu cầu riêng bạn nhập.",
            "body": (
                "- Tuân thủ chặt chẽ thứ tự mục, giọng văn, góc nhìn và cách diễn đạt đã chỉ định trong Prompt của người biên tập.\n"
                "- Vẫn đảm bảo tiếng Việt tự nhiên, không bịa giá bán hay chính sách chưa có trong tài liệu cung cấp."
            ),
        },
    )


def _merged(built_in: tuple[dict, ...], saved: list[dict]) -> list[dict]:
    changes = {doc["id"]: doc for doc in saved}
    own = [item | changes.pop(item["id"], {}) | {"builtIn": True, "edited": item["id"] in {d["id"] for d in saved}} for item in built_in]
    return own + [doc | {"builtIn": False, "edited": False} for doc in changes.values()]


def frames(store) -> list[dict]:
    return _merged(built_in_frames(), store.list_templates("frame") if store else [])


def sheets(store) -> list[dict]:
    return _merged(built_in_sheets(), store.list_templates("sheet") if store else [])


def prompts(store) -> list[dict]:
    return _merged(built_in_prompts(), store.list_templates("prompt") if store else [])


def detect_frame(keyword: str, page_type: str) -> str:
    kind = "product" if page_type == "product" else "blog"
    text = f" {plain(keyword)}"
    return next((f["id"] for f in built_in_frames()
                 if f["pageType"] == kind and f["pattern"] and re.search(f" (?:{f['pattern']})(?= |$)", text)), FALLBACK[kind])


def frame_of(store, article: dict) -> dict:
    """Khung người dùng chọn; để tự chọn, khung đã xóa hoặc sai kiểu trang thì theo từ khóa."""
    listed = {f["id"]: f for f in frames(store)}
    page_type = article.get("page_type") or "blog"
    chosen = listed.get((article.get("style") or {}).get("frame") or "auto")
    # Bài đổi giữa trang sản phẩm và bài kiến thức thì khung cũ không còn đúng.
    if chosen and (chosen["pageType"] == "product") == (page_type == "product"):
        return chosen
    if page_type == "product" and CUSTOM_NOTE in (article.get("notes") or ""):
        return listed["dat_san_xuat"]
    return listed[detect_frame(article["focus_keyword"], page_type)]


def frame_text(frame: dict) -> str:
    return f"Khung \"{frame['name']}\":\n{frame['body']}"


def sheets_for(store, keyword: str) -> list[dict]:
    """Phiếu có tên gọi nằm trọn trong từ khóa, tên cụ thể hơn đứng trước. Có dấu thì so có dấu: "giày" không phải "giấy"."""
    typed = plain(keyword)
    same = plain if typed != fold(typed) else (lambda name: fold(plain(name)))
    found = []
    for sheet in sheets(store):
        hits = [name for name in map(same, [sheet["name"], *sheet["aliases"]]) if name and f" {name} " in f" {typed} "]
        if hits:
            found.append((-max(map(len, hits)), len(found), sheet))
    return [sheet for *_, sheet in sorted(found, key=lambda item: item[:2])][:MAX_SHEETS]


def sheets_text(found: list[dict]) -> str:
    blocks = []
    for sheet in found:
        lines = [sheet["name"]]
        for part, label in SHEET_PARTS.items():
            if sheet[part]:
                lines += [f"{label}:", *(f"- {line}" for line in sheet[part])]
        blocks.append("\n".join(lines))
    return "\n\n".join(blocks)
