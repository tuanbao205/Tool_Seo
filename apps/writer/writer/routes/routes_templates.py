"""Đọc và sửa khung bài, phiếu sản phẩm."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request
from pydantic import Field, StringConstraints

from writer.infra.auth import require_internal_key
from writer.infra.be_client import BeError
from writer.domain.context import tagged
from writer.infra.errors import ApiError
from writer.infra.llm import LlmError
from writer.domain.models import Camel
from writer.domain.product_notes import note_key
from writer.infra.prompts import load_prompt
from writer.domain.site_products import render_product_doc, select_products
from writer.domain.templates import built_in_frames, built_in_prompts, built_in_sheets, frames, prompts, sheets, sheets_for

router = APIRouter(prefix="/writing/templates", dependencies=[Depends(require_internal_key)])
User = Depends(require_internal_key)

Line = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
DRAFT_PRODUCTS = 6
PRODUCT_CHARS = 2500


class FrameBody(Camel):
    # Trống: thêm mới.
    id: str | None = Field(default=None, max_length=60)
    name: Name
    page_type: Literal["blog", "product"] = "blog"
    example: str = Field(default="", max_length=120)
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=20, max_length=6000)]


class SheetParts(Camel):
    aliases: list[Line] = Field(default_factory=list, max_length=20)
    specs: list[Line] = Field(default_factory=list, max_length=15)
    questions: list[Line] = Field(default_factory=list, max_length=15)
    mistakes: list[Line] = Field(default_factory=list, max_length=15)


class SheetBody(SheetParts):
    id: str | None = Field(default=None, max_length=60)
    name: Name


class PromptBody(Camel):
    id: str | None = Field(default=None, max_length=60)
    name: Name
    page_type: Literal["all", "blog", "product"] = "all"
    mode: Literal["blend", "strict"] = "blend"
    description: str = Field(default="", max_length=240)
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=8000)]


class SheetDraft(Camel):
    # Không có giá trị sẵn: Gemini bỏ qua mọi trường không bắt buộc.
    aliases: list[str]
    specs: list[str]
    questions: list[str]
    mistakes: list[str]


class SheetQuestion(Camel):
    name: Name


def _save(request: Request, kind: str, listed: list[dict], body: FrameBody | SheetBody | PromptBody, user: str) -> dict:
    known = {item["id"] for item in listed}
    if body.id and body.id not in known:
        raise ApiError(404, "NOT_FOUND", "Không tìm thấy mục này, có thể người khác vừa xóa")
    key = body.id or note_key(body.name)
    if not key or key == "auto":
        raise ApiError(400, "BAD_REQUEST", "Tên này không dùng được, hãy đặt tên khác")
    if not body.id and key in known:
        raise ApiError(409, "EXISTS", "Đã có mục cùng tên, hãy mở mục đó để sửa")
    fields = body.model_dump(by_alias=True, exclude={"id"})
    # Kiểu trang của khung có sẵn quyết định tool tự gợi ý nó ở đâu, nên không đổi được.
    if own := next((f for f in built_in_frames() if kind == "frame" and f["id"] == key), None):
        fields["pageType"] = own["pageType"]
    request.app.state.store.save_template(kind, key, fields, user)
    return {"id": key}


@router.get("")
def read_templates(request: Request) -> dict:
    store = request.app.state.store
    shown = ("id", "name", "pageType", "example", "body", "builtIn", "edited")
    prompt_fields = ("id", "name", "pageType", "mode", "description", "body", "builtIn", "edited")
    return {"frames": [{key: frame.get(key) for key in shown} for frame in frames(store)],
            "sheets": [{key: sheet[key] for key in ("id", "name", "aliases", "specs", "questions", "mistakes", "builtIn", "edited")}
                       for sheet in sheets(store)],
            "prompts": [{key: item.get(key) for key in prompt_fields} for item in prompts(store)]}


@router.get("/sheets/match")
def match_sheets(request: Request, keyword: str = "") -> dict:
    return {"items": [{"id": s["id"], "name": s["name"]} for s in sheets_for(request.app.state.store, keyword[:200])]}


@router.post("/frames")
def save_frame(body: FrameBody, request: Request, user: str = User) -> dict:
    return _save(request, "frame", frames(request.app.state.store), body, user)


@router.post("/sheets")
def save_sheet(body: SheetBody, request: Request, user: str = User) -> dict:
    return _save(request, "sheet", sheets(request.app.state.store), body, user)


@router.post("/prompts")
def save_prompt(body: PromptBody, request: Request, user: str = User) -> dict:
    return _save(request, "prompt", prompts(request.app.state.store), body, user)


@router.post("/sheets/generate")
def draft_sheet(body: SheetQuestion, request: Request) -> dict:
    """Bản nháp để người dùng sửa, chưa lưu."""
    s = request.app.state
    try:
        found = select_products(s.be.products(), [body.name], None, DRAFT_PRODUCTS)
    except BeError:
        found = []
    pages = "\n\n".join(render_product_doc(product)["text"][:PRODUCT_CHARS] for product in found)
    packet = "\n\n".join([tagged("loai_hang", body.name), tagged("trang_san_pham", pages or "(website chưa có sản phẩm này)")])
    try:
        parts = s.llm.json_call("product-sheet", load_prompt("product-sheet"), [], packet, SheetDraft, 2000)
    except LlmError as error:
        raise ApiError(502, "AI_ERROR", str(error)) from None
    lines = {part: [line.strip()[:300] for line in values if line.strip()][:15] for part, values in parts.model_dump(by_alias=True).items()}
    return lines | {"name": body.name, "products": [str(p.get("name") or "") for p in found]}


@router.delete("/{kind}/{template_id}")
def delete_template(kind: Literal["frames", "sheets", "prompts"], template_id: str, request: Request) -> dict:
    """Mục có sẵn thì quay về bản gốc, mục tự thêm thì mất hẳn."""
    if not request.app.state.store.delete_template(kind[:-1], template_id):
        raise ApiError(404, "NOT_FOUND", "Không tìm thấy bản đã sửa")
    return {"deleted": template_id, "restored": any(t["id"] == template_id for t in (*built_in_frames(), *built_in_sheets(), *built_in_prompts()))}
