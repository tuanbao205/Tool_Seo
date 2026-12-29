"""Turns a scene, or the change a person asked for, into the English request a picture model follows best.

How a product is built comes word for word from structures.json: Muse draws from those texts far more reliably than
from what a small text model remembers. Each was checked against real Muse pictures (2026-12-26).
"""

import json
import logging
from functools import cache
from pathlib import Path
from zlib import crc32

from pydantic import Field

from writer.context import tagged
from writer.llm import Llm, LlmError
from writer.models import Camel
from writer.prompts import load_prompt
from writer.templates import plain

log = logging.getLogger(__name__)

_LOOK = (
    "a real camera photograph with a light professional retouch: true paper and board texture, clean straight edges, "
    "natural contact shadows, believable proportions and perspective, restrained true-to-life colors, "
    "highlights that keep detail, no plastic smoothness, no glow, no oversaturation. "
    "Every box or bag must be physically possible to fold and assemble. "
    "Do not invent Hupuna branding, certifications, machinery, or factory details. "
    "Show a logo, label or printed words only where the scene describes them. "
    "Do not add watermarks, decorative graphics, or unrelated products."
)


MAX_STRUCTURES = 3

# A scene that names its own surroundings keeps them; the look then brings only the light and the camera.
_PLACES = ("nền", "bàn", "mặt gỗ", "mặt đá", "kho", "xưởng", "cửa hàng", "quầy", "kệ", "sàn", "phòng", "ngoài trời", "bếp", "quanh pallet", "pallet hàng", "pallet xếp", "pallet thùng", "kiện pallet",
           "background", "table", "tabletop", "desk", "wall", "floor", "warehouse", "shop", "counter", "surface", "sweep")


@cache
def structures() -> dict[str, dict]:
    listed = json.loads(Path(__file__).with_name("structures.json").read_text(encoding="utf-8"))
    return {item["id"]: item for item in listed}


@cache
def looks() -> dict[str, dict]:
    """How a product photographer lights and frames each group of products."""
    return json.loads(Path(__file__).with_name("looks.json").read_text(encoding="utf-8"))


def _look(ids: list[str], scene: str) -> str:
    """The first product leads. The same scene always gets the same set, different scenes vary."""
    group = next((item.get("look", item["group"]) for item in map(structures().get, ids) if item), "general")
    look, words = looks()[group], f" {plain(scene)} "
    placed = any(f" {word} " in words for word in _PLACES)
    setting = "" if placed or not look["sets"] else f" Setting: {look['sets'][crc32(scene.encode()) % len(look['sets'])]}."
    return (f"\n\nHow it is photographed, unless the scene asks for another view or light:{setting} "
            f"Light: {look['light']} Camera: {look['camera']}")


_ABOUT_BUILD = ("quai", "khoen", "mắt cáo", "nắp", "đáy", "hông", "cánh", "vách", "mép", "nếp", "sóng", "tai", "cấu tạo", "kết cấu", "cấu trúc")


def _named(text: str) -> list[str]:
    """Kinds of product a Vietnamese scene names, in the order they appear; needs no AI.

    `words`: "a+b" needs both. `usual` counts only when nothing more exact of the same group is named.
    """
    typed = f" {plain(text)} "

    def at(rule: str) -> int:
        places = [typed.find(f" {plain(part)} ") for part in rule.split("+")]
        return -1 if -1 in places else max(places)

    def first(rules: list[str]) -> int:
        return min((place for place in map(at, rules) if place >= 0), default=-1)

    exact = {id: first(item["words"]) for id, item in structures().items()
             if first(item["words"]) >= 0 and first(item.get("not", [])) < 0}
    groups = {structures()[id]["group"] for id in exact}
    usual = {id: first(item["usual"]) for id, item in structures().items()
             if item["group"] not in groups and first(item["usual"]) >= 0}
    # Within one group the usual kinds exclude each other: the first named one counts.
    for id in sorted(usual, key=usual.get):
        if structures()[id]["group"] not in groups:
            groups.add(structures()[id]["group"])
            exact[id] = usual[id]
    return sorted(exact, key=exact.get)


def _choices() -> str:
    return tagged("kieu_san_pham", "\n".join(f"{item['id']}: {item['name']}" for item in structures().values()))


def _built(ids: list[str]) -> str:
    known = [structures()[id] for id in dict.fromkeys(ids) if id in structures()][:MAX_STRUCTURES]
    if not known:
        return ""
    facts = "\n".join(f"- {item['build']} {item['avoid']}" for item in known)
    return ("\n\nHow the products are built. Follow every fact that this view can show; "
            f"where the scene says otherwise, these facts win:\n{facts}")


class PictureBrief(Camel):
    prompt: str = Field(min_length=40, max_length=2000)
    structures: list[str] = Field(default_factory=list)


class ChangeBrief(Camel):
    change: str = Field(min_length=10, max_length=1200)
    keep: str = Field(min_length=5, max_length=800)
    structures: list[str] = Field(default_factory=list)


def new_picture(llm: Llm, shot: str, about: str = "", caption: str = "") -> str:
    """`caption`: what readers are told the picture shows; it stands in for the AI's reading of the article."""
    shot = shot.strip()
    try:
        wanted = llm.json_call("image-brief", load_prompt("image-photographer", task="image-brief"), [],
                              "\n\n".join(filter(None, (_choices(), about, tagged("canh_chup", shot)))), PictureBrief, 1200)
        scene, kinds = wanted.prompt, wanted.structures
    except LlmError:
        # The scene alone still makes a picture; that is better than none.
        log.warning("Không viết được yêu cầu chụp, dùng thẳng cảnh đã ghi", exc_info=True)
        scene, kinds = shot, _named(shot) or _named(caption)
        if caption.strip():
            scene += (f"\n\nReaders must recognize this in the picture: {caption.strip()} "
                      "Show it through the objects themselves, never as printed words.")
    # Told of a packaging company, Muse puts boxes on every desk, also in an article about software.
    use = ("a Vietnamese packaging company's website, taken by an experienced packaging photographer" if kinds else
           "a Vietnamese business article, taken by an experienced editorial photographer. Show only what the scene names")
    return (f"Create a photorealistic commercial photograph for {use}.\n\n"
            "Keep Vietnamese product, material, packaging, and cultural terms in the scene in Vietnamese. "
            "Use concise English only for camera, lighting, composition, or depth-of-field directions when useful; "
            "do not translate the whole scene or repeat details in both languages.\n\n"
            f"Scene: {scene}{_built(kinds)}{_look(kinds, scene)}\n\n"
            "Composition: the main subject is the clear hero, standing firmly on the surface with generous calm space around it; "
            "every product lies completely inside the frame unless the scene asks for a close-up; "
            "the upper right corner stays plain, light, even background. "
            "If the scene asks for two details far apart on one product, step back and show the whole product.\n"
            f"Finish: {_LOOK}")


def edited_picture(llm: Llm, shot: str, change: str, branded: bool) -> str:
    """`branded`: the picture that goes along already carries the tool's logo."""
    change, built = change.strip(), ""
    try:
        wanted = llm.json_call("image-edit", load_prompt("image-photographer", task="image-edit"), [],
                               f"{_choices()}\n\n{tagged('canh_chup', shot.strip())}\n\n{tagged('yeu_cau_sua', change)}", ChangeBrief, 1200)
        change, keep, built = wanted.change, f" In particular keep: {wanted.keep}", _built(wanted.structures)
    except LlmError:
        log.warning("Không viết lại được yêu cầu sửa, dùng thẳng lời người dùng", exc_info=True)
        keep = ""
        if any(f" {word} " in f" {plain(change)} " for word in _ABOUT_BUILD):
            built = _built(_named(f"{shot} {change}"))
    logo = (" The blue Hupuna mark in the upper right corner is an overlay, not part of the scene: "
            "remove it and continue the plain background there.") if branded else ""
    return (f"Edit the attached photograph. Make only this change: {change}{built}\n\n"
            "Everything else stays as it is in the attached photograph: the same objects in the same number and position, "
            f"camera angle, framing, background, light, colors and materials.{keep}{logo}\n\n"
            "The result is one full photograph, not a collage or a before and after. "
            "Do not add text, watermarks, logos or other objects unless the change asks for them. "
            "It must still pass for an unretouched photograph from a real camera.")
