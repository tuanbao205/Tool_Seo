from typing import Literal

from fastapi import APIRouter, Body, Depends, Query, Request, Response
from pydantic import BaseModel, Field

from writer.domain import views
from writer.infra.auth import require_internal_key
from writer.infra.be_client import BeError
from writer.infra.backlink_store import BacklinkHistoryStore
from writer.domain.backlinks import validate_backlink_urls, verify_backlink
from writer.domain.custom_outline import (
    build_outline_doc,
    extract_prompt_signals,
    fetch_external_references,
    generate_seo_meta_for_outline,
    parse_outline_text,
    write_direct_from_prompt,
    write_single_pass,
)
from writer.services.edit_service import EditService
from writer.infra.claude_cli import with_images
from writer.domain.complete import fill_internal_links
from writer.infra.errors import ApiError
from writer.services.ideas_service import IdeasService
from writer.infra.llm import LlmError, stream_with_model, use_model
from writer.domain.models import (
    Camel,
    AiModelSelection,
    ArticleCreate,
    ArticleImport,
    ArticleMany, ArticleSeries,
    ArticleDetail,
    ArticleFacts,
    ArticleKeyword,
    ArticleProductList,
    ArticleProducts,
    ArticleSummary,
    GenerateOptions,
    OutlineAiEdit,
    OutlineChatRequest,
    OutlineDoc,
    WritingStyle,
    ArticleTypeBody,
)
from writer.domain.outside import add_outside_link, external_targets
from writer.services.outline_service import OutlineService, dump
from writer.services.series_service import angle_note, plan_angles, write_whole
from writer.services.subkeywords_service import suggest_subkeywords
from writer.domain.rename_keyword import rename_keyword
from writer.domain.site_products import select_products
from writer.domain.presence import Visit
from writer.infra.sse import acquire, current_run, locked_sse, sse, start_run
from writer.domain.product_notes import notes_for, notes_text
from writer.domain.term_sense import sense_doc
from writer.domain.source_reader import SourceReader, SourceReadError

router = APIRouter(prefix="/writing/articles")
User = Depends(require_internal_key)


class JudgeChoice(BaseModel):
    useJudge: bool = False


class BacklinkRequest(Camel):
    source_url: str = Field(min_length=1, max_length=2048)
    published_url: str = Field(min_length=1, max_length=2048)


class BatchOutlineSource(Camel):
    outline_version_id: int = Field(gt=0)


class SuggestSubKeywordsRequest(Camel):
    main_keyword: str = Field(min_length=1, max_length=200)
    existing_keywords: list[str] = Field(default_factory=list, max_length=50)
    count: int = Field(default=8, ge=3, le=15)
    page_type: Literal["blog", "product", "mixed"] = "mixed"
    ai_model: AiModelSelection | None = None


class ArticleFromOutline(Camel):
    focus_keyword: str = Field(min_length=1, max_length=200)
    secondary_keywords: list[str] = Field(default_factory=list, max_length=30)
    page_type: Literal["blog", "product"] = "blog"
    intent: Literal["informational", "commercial", "transactional", "navigational"] = "informational"
    intents: list[Literal["informational", "commercial", "transactional", "navigational"]] = Field(default_factory=list, max_length=3)
    intent_layout: Literal["blocks", "mixed"] = "blocks"
    group_id: int = 0
    outline_text: str = Field(default="", max_length=20000)
    title: str = Field(default="", max_length=160)
    meta: str = Field(default="", max_length=240)
    slug: str = Field(default="", max_length=120)
    custom_prompt: str = Field(default="", max_length=25000)
    custom_prompt_mode: Literal["blend", "strict"] = "blend"
    custom_research: str = Field(default="", max_length=40000)
    content_source_ids: list[str] = Field(default_factory=list, max_length=10)
    reference_urls: list[str] = Field(default_factory=list, max_length=5)
    facts: str = Field(default="", max_length=4000)
    notes: str = Field(default="", max_length=2000)
    target_site_id: str | None = Field(default=None, max_length=120)
    target_site_url: str | None = Field(default=None, max_length=300)
    style: WritingStyle = Field(default_factory=WritingStyle)
    write_now: bool = True
    write_mode: Literal["sections", "single_pass"] = "sections"
    model: str | None = Field(default=None, max_length=160)
    provider: str | None = Field(default=None, max_length=80)


def _lines(values: list[str]) -> list[str]:
    return list(dict.fromkeys(v.strip() for v in values if v.strip()))


def _outlines(request: Request) -> OutlineService:
    s = request.app.state
    return OutlineService(s.store, s.be, s.llm, s.settings.knowledge_dir, s.settings)


def _backlink_history(request: Request) -> BacklinkHistoryStore:
    history = getattr(request.app.state, "backlink_history_store", None)
    if history is None:
        history = BacklinkHistoryStore(request.app.state.store)
        request.app.state.backlink_history_store = history
    return history


def _held(request: Request, article_id: int, job):
    """Runs a non-streamed AI job while holding the article."""
    store = request.app.state.store
    views.require_article(store, article_id)
    acquire(store, article_id)
    try:
        return job()
    except BeError as error:
        raise ApiError(502, "BE_ERROR", str(error)) from None
    finally:
        store.unlock(article_id)


def _advice(request: Request, article_id: int, job):
    """An AI answer that saves nothing. It can take a minute, so it does not hold the article:
    held, it refused "Viết nốt phần thiếu" and the autosave until the answer came."""
    views.require_article(request.app.state.store, article_id)
    try:
        return job()
    except LlmError as error:
        raise ApiError(502, "AI_ERROR", str(error)) from None
    except BeError as error:
        raise ApiError(502, "BE_ERROR", str(error)) from None


@router.get("/models")
def list_writing_models(request: Request, user: str = User) -> dict:
    """Available AI providers & models for the writing UI picker (never exposes API keys)."""
    llm = request.app.state.llm
    chosen = getattr(llm, "chosen", None)
    default_planning = (chosen.for_kind("planning").model if chosen and chosen.for_kind("planning") else llm.model_for("outline"))
    default_writing = (chosen.for_kind("writing").model if chosen and chosen.for_kind("writing") else llm.model_for("section"))
    env_models = [llm.model_for("outline"), llm.model_for("section"), llm.model_for("outline-chat")]
    if "openrouter.ai" in request.app.state.settings.opencode_base_url:
        # Other gateways do not know these names, so a run with one of them would only fail.
        env_models += [
            "nvidia/nemotron-3-ultra-550b-a55b:free",
            "openai/gpt-4.1-mini",
            "openai/gpt-4o-mini",
            "anthropic/claude-sonnet-4",
        ]
    env_models = list(dict.fromkeys(env_models))
    extra = getattr(llm, "extra_clients", {}) or {}
    builtin_extras: list[dict] = []
    if "gemini" in extra:
        builtin_extras.append({
            "id": "gemini",
            "name": "Google Gemini (AI Studio)",
            "models": ["gemini-2.5-flash", "gemini-2.5-pro"],
        })
    if "groq" in extra:
        builtin_extras.append({
            "id": "groq",
            "name": "Groq (Siêu nhanh)",
            "models": ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"],
        })
    from_settings = chosen.list_writer_providers() if chosen else []
    listed = {provider["id"] for provider in from_settings}
    providers = [
        {"id": "env", "name": "Mặc định (.env / OpenRouter)", "models": [m for m in env_models if m]},
        *(extra for extra in builtin_extras if extra["id"] not in listed),
        *from_settings,
    ]
    return {
        "defaultPlanning": default_planning,
        "defaultWriting": default_writing,
        "providers": providers,
    }


@router.get("")
def list_articles(
    request: Request,
    q: str | None = None,
    status: str | None = None,
    limit: int | None = Query(default=None, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: str = User,
) -> list[ArticleSummary] | dict:
    store = request.app.state.store
    if limit is not None:
        items, total = store.list_articles_page(q, status, limit, offset)
        return {"items": [views.summary(store, article) for article in items], "total": total, "limit": limit, "offset": offset}
    return [views.summary(store, a) for a in store.list_articles(q, status)]


class IdeaLinkRequest(Camel):
    focus_keyword: str = Field(min_length=1, max_length=500)
    secondary_keywords: list[str] = Field(default_factory=list, max_length=50)
    source_url: str | None = None
    target_site_url: str | None = Field(default=None, max_length=300)


@router.post("/presence")
def report_presence(request: Request, body: Visit, user: str = User) -> dict:
    """An open page says where it is and hears who else is around and what the AI is writing."""
    s = request.app.state
    return s.presence.report(body, user, s.store)


@router.post("/idea-links")
def idea_links(request: Request, body: IdeaLinkRequest, user: str = User) -> list[dict]:
    return _outlines(request).idea_links(
        " ".join(body.focus_keyword.split()),
        _lines(body.secondary_keywords),
        body.source_url,
        site_url=(body.target_site_url or "").strip().rstrip("/") or None,
    )


def _create(request: Request, body: ArticleCreate, user: str) -> int:
    store = request.app.state.store
    focus = " ".join(body.focus_keyword.split())
    if not focus:
        raise ApiError(400, "BAD_REQUEST", "Nhập từ khóa chính")
    if body.page_type == "rewrite":
        try: SourceReader(request.app.state.settings)._check(body.source_url or "")
        except SourceReadError as e: raise ApiError(422, "BAD_REQUEST", str(e)) from None
    target_site_id = (body.target_site_id or "").strip() or None
    target_site_url = (body.target_site_url or "").strip().rstrip("/") or None
    links = []
    if body.style.add_links and body.idea_link_urls != []:
        links = _outlines(request).idea_links(
            focus,
            _lines(body.secondary_keywords),
            body.source_url if body.page_type == "rewrite" else None,
            site_url=target_site_url,
        )
        if body.idea_link_urls is not None:
            links = [link for link in links if link["url"] in body.idea_link_urls]
            if len(links) != len(set(body.idea_link_urls)):
                raise ApiError(409, "LINKS_CHANGED", "Danh sách liên kết đã thay đổi. Hãy tải lại gợi ý.")
    return store.create_article({
        "idea_links": links,
        "focus_keyword": focus, "secondary": _lines(body.secondary_keywords), "questions": _lines(body.questions),
        "group_id": body.group_id, "intent": body.intent, "intents": body.intents or [body.intent],
        "intent_layout": body.intent_layout, "page_type": body.page_type, "research_mode": body.research_mode, "campaign_only": body.campaign_only, "notes": body.notes.strip(),
        "facts": body.facts.strip(), "competitor_run_id": body.competitor_run_id,
        "source_url": body.source_url if body.page_type == "rewrite" else None,
        "target_site_id": target_site_id, "target_site_url": target_site_url,
        "style": dump(body.style),
    }, user)


@router.post("")
def create(request: Request, body: ArticleCreate, user: str = User) -> ArticleDetail:
    store, be = request.app.state.store, request.app.state.be
    article_id = _create(request, body, user)
    try:
        similar = be.site_posts(store.get_article(article_id)["focus_keyword"])
    except BeError:
        similar = []
    return views.detail(store, article_id, similar)


def _write_in_background(
    request: Request,
    form: ArticleCreate,
    user: str,
    ai_model: AiModelSelection | None = None,
) -> int:
    s = request.app.state
    effective_site_url = (form.target_site_url or "").strip().rstrip("/") or s.settings.site_url
    drafts = EditService(s.store, s.be, s.llm, s.settings.writer_concurrency, s.settings.knowledge_dir,
                         cluster=s.settings.writer_cluster, refine=s.settings.writer_refine, external_links=s.settings.external_links, site_url=effective_site_url)
    article_id = _create(request, form, user)
    events = write_whole(
        _outlines(request).generate(article_id, user),
        lambda: drafts.approve_outline(article_id),
        lambda: drafts.generate(article_id, user),
        s.series_turn,
        lambda: _outlines(request).fix(article_id, user),
        outline_turn=s.outline_turn,
    )
    if ai_model:
        events = stream_with_model(ai_model.provider_id, ai_model.model, events)
    start_run(s.store, article_id, events)
    return article_id


@router.post("/suggest-subkeywords")
def suggest_subkeywords_route(request: Request, body: SuggestSubKeywordsRequest, user: str = User) -> dict:
    """Suggests distinct sub-keywords with independent angles from Google Suggest VN + AI."""
    s = request.app.state
    main_keyword = " ".join(body.main_keyword.split())
    if not main_keyword:
        raise ApiError(400, "BAD_REQUEST", "Nhập từ khóa chính")
    ai_model = body.ai_model
    try:
        with use_model(ai_model.provider_id if ai_model else None, ai_model.model if ai_model else None):
            return suggest_subkeywords(
                s.be,
                s.llm,
                main_keyword,
                existing_keywords=body.existing_keywords,
                count=body.count,
                page_type=body.page_type,
            )
    except LlmError as error:
        raise ApiError(502, "AI_FAILED", str(error)) from None


@router.post("/many")
def create_many(request: Request, body: ArticleMany, user: str = User) -> dict:
    """One article per keyword, written one after another in the background."""
    keywords = [" ".join(form.focus_keyword.split()) for form in body.articles]
    if len({k.casefold() for k in keywords}) != len(keywords):
        raise ApiError(400, "BAD_REQUEST", "Mỗi từ khóa chỉ nhập một lần")
    if not all(keywords):
        raise ApiError(400, "BAD_REQUEST", "Nhập từ khóa chính")
    if any(form.page_type == "rewrite" for form in body.articles):
        raise ApiError(400, "BAD_REQUEST", "Viết lại bài cũ chỉ tạo được từng bài")
    return {"articles": [{"id": _write_in_background(request, form, user, body.ai_model), "keyword": keyword}
                         for form, keyword in zip(body.articles, keywords)]}


@router.post("/series")
def create_series(request: Request, body: ArticleSeries, user: str = User) -> dict:
    """Several articles for one keyword, each with its own angle, written one after another in the background."""
    s = request.app.state
    form = body.article
    if form.page_type == "rewrite":
        raise ApiError(400, "BAD_REQUEST", "Viết lại bài cũ chỉ tạo được từng bài")
    focus = " ".join(form.focus_keyword.split())
    if not focus:
        raise ApiError(400, "BAD_REQUEST", "Nhập từ khóa chính")
    titles = [views.summary(s.store, a).title for a in s.store.list_articles(focus, None) if a["focus_keyword"].casefold() == focus.casefold()]
    try:
        angles = plan_angles(s.llm, focus, _lines(form.secondary_keywords), form.intent, form.page_type, form.notes.strip(),
                             [title for title in titles if title][:10], body.count,
                             notes_text(notes_for(s.store, focus)) or (sense_doc(s.be, focus) or {}).get("text", ""))
    except LlmError as error:
        raise ApiError(502, "AI_FAILED", str(error)) from None
    made = []
    for index, angle in enumerate(angles):
        note = "\n\n".join(filter(None, [form.notes.strip(), angle_note(angle, angles[:index] + angles[index + 1:])]))
        article_id = _write_in_background(request, form.model_copy(update={"notes": note}), user)
        made.append({"id": article_id, "angle": angle.name})
    return {"articles": made}


@router.post("/from-outline")
def create_from_outline(request: Request, body: ArticleFromOutline, user: str = User) -> dict:
    """Creates an article from any combination of user-supplied outline, custom prompt, and external research."""
    s = request.app.state
    focus = " ".join(body.focus_keyword.split())
    if not focus:
        raise ApiError(400, "BAD_REQUEST", "Nhập từ khóa chính")

    has_outline = bool(body.outline_text.strip())
    has_prompt = bool(body.custom_prompt.strip())
    has_research = bool(body.custom_research.strip()) or any(u.strip() for u in body.reference_urls)
    if not (has_outline or has_prompt or has_research):
        raise ApiError(400, "BAD_REQUEST", "Hãy nhập ít nhất một trong các mục: Dàn ý, Prompt riêng hoặc Tài liệu tham khảo.")

    parsed = parse_outline_text(body.outline_text, focus, body.style.target_words) if has_outline else None
    if parsed is not None:
        if body.title.strip():
            t = body.title.strip()
            parsed["titles"] = (t, t, t)
        if body.meta.strip():
            parsed["meta"] = body.meta.strip()
        if body.slug.strip():
            from writer.domain.custom_outline import slugify_vi
            parsed["slug"] = slugify_vi(body.slug.strip())

    secondary = _lines(body.secondary_keywords)
    prompt_signals = extract_prompt_signals(body.custom_prompt) if has_prompt else {
        "secondary": [],
        "semantic": [],
        "internal_link_hints": [],
    }
    if prompt_signals["secondary"]:
        seen_sec = {k.casefold() for k in secondary}
        for kw in prompt_signals["secondary"]:
            if kw.casefold() not in seen_sec and len(secondary) < 30:
                secondary.append(kw)
                seen_sec.add(kw.casefold())

    intents = body.intents or [body.intent]

    url_text, fetched_refs = fetch_external_references(body.reference_urls)
    combined_research = "\n\n".join(part for part in [body.custom_research.strip(), url_text] if part)

    notes_parts = [body.notes.strip()]
    if parsed and parsed.get("sapoNote"):
        notes_parts.append(f"Gợi ý mở bài (Sapo): {parsed['sapoNote']}")
    if parsed and parsed.get("briefNotes"):
        notes_parts.append(f"Ghi chú SEO đi kèm từ Brief (KHÔNG biến thành tiêu đề H2 trong bài):\n{parsed['briefNotes']}")
    merged_notes = "\n\n".join(p for p in notes_parts if p)

    target_site_id = (body.target_site_id or "").strip() or None
    target_site_url = (body.target_site_url or "").strip().rstrip("/") or None
    model_id = body.model.strip() if body.model else None
    provider_id = body.provider.strip() if body.provider else None

    if parsed is not None:
        # Attach semantic/LSI terms extracted from user's Prompt onto outline sections so every section uses them naturally.
        if prompt_signals["semantic"]:
            for sec in parsed["sections"]:
                if not sec.get("terms"):
                    sec["terms"] = prompt_signals["semantic"][:10]
        # When user supplied an outline + Prompt without typing SEO Title / Meta manually, ask AI to craft them per Prompt.
        if has_prompt and ((not body.title.strip() and not parsed.get("hasExplicitTitle")) or (not body.meta.strip() and not parsed.get("hasExplicitMeta"))):
            from writer.domain.site_brand import is_satellite_site
            with use_model(provider_id, model_id):
                seo_meta = generate_seo_meta_for_outline(
                    s.llm,
                    focus,
                    parsed["h1"],
                    parsed["sections"],
                    body.custom_prompt,
                    satellite=is_satellite_site(target_site_url, s.settings.site_url),
                )
            if seo_meta:
                gen_title, gen_meta = seo_meta
                if not body.title.strip() and not parsed.get("hasExplicitTitle"):
                    parsed["titles"] = (gen_title, gen_title, gen_title)
                if not body.meta.strip() and not parsed.get("hasExplicitMeta"):
                    parsed["meta"] = gen_meta

    links = []
    if body.style.add_links:
        try:
            outlines_svc = _outlines(request)
            links = outlines_svc.idea_links(focus, secondary, None, site_url=target_site_url)
            if prompt_signals["internal_link_hints"]:
                from writer.domain.links import same_topic as _same_topic
                from writer.domain.site_products import names_place as _names_place, names_size as _names_size
                known_urls = {l["url"] for l in links}
                for hint in prompt_signals["internal_link_hints"][:12]:
                    if len(links) >= 12:
                        break
                    try:
                        raw_hint_targets = (
                            s.be.link_targets([hint], site_url=target_site_url)
                            if target_site_url
                            else s.be.link_targets([hint])
                        )
                    except BeError:
                        continue
                    hint_asks_size = _names_size(hint)
                    hint_asks_place = _names_place(hint)
                    for item in (raw_hint_targets if isinstance(raw_hint_targets, list) else []):
                        if not isinstance(item, dict):
                            continue
                        url = str(item.get("url") or "").strip()
                        title = str(item.get("title") or "").strip()
                        kind = item.get("kind")
                        raw_id = item.get("id", item.get("targetId"))
                        if not url or not title or url in known_urls or kind not in ("post", "page", "product") or raw_id is None:
                            continue
                        if not _same_topic(title, [hint]):
                            continue
                        if not hint_asks_size and _names_size(title):
                            continue
                        if not hint_asks_place and _names_place(title):
                            continue
                        tid = str(raw_id) if ":" in str(raw_id) else f"{kind}:{raw_id}"
                        entry = {
                            "targetId": tid,
                            "title": title,
                            "url": url,
                            "kind": kind,
                            "purpose": "xem quy cách sản phẩm" if kind == "product" else "đọc thêm hướng dẫn",
                        }
                        if isinstance(item.get("summary"), str) and item["summary"].strip():
                            entry["summary"] = item["summary"].strip()[:500]
                        links.append(entry)
                        known_urls.add(url)
                        break
        except BeError:
            links = []

    if parsed is not None and links:
        # Assign relevant internal link targets to matching outline sections so section writing naturally includes them.
        from writer.domain.complete import topic_overlap
        used_urls: set[str] = set()
        for target in [t for t in links if t.get("kind") != "external"]:
            if target["url"] in used_urls:
                continue
            scored = [
                (
                    topic_overlap(
                        f"{sec['heading']} {' '.join(sec.get('mustCover') or [])}",
                        target["title"],
                    ),
                    -len(sec.get("linkTargets") or []),
                    i,
                )
                for i, sec in enumerate(parsed["sections"])
                if len(sec.get("linkTargets") or []) < 2
            ]
            if not scored:
                break
            best_score, _, best_idx = max(scored)
            if best_score >= 2 or (prompt_signals["internal_link_hints"] and best_score >= 1):
                best_sec = parsed["sections"][best_idx]
                best_sec["linkTargets"] = [*(best_sec.get("linkTargets") or []), target]
                used_urls.add(target["url"])

    article_id = s.store.create_article({
        "idea_links": links,
        "focus_keyword": focus,
        "secondary": secondary,
        "questions": parsed["faq"] if parsed else [],
        "group_id": body.group_id if body.group_id is not None else 0,
        "intent": intents[0],
        "intents": intents,
        "intent_layout": body.intent_layout,
        "page_type": body.page_type,
        "research_mode": False,
        "notes": merged_notes,
        "facts": body.facts.strip(),
        "custom_prompt": body.custom_prompt.strip(),
        "custom_prompt_mode": body.custom_prompt_mode,
        "custom_research": combined_research,
        "content_source_ids": _lines(body.content_source_ids)[:10],
        "competitor_run_id": None,
        "source_url": None,
        "target_site_id": target_site_id,
        "target_site_url": target_site_url,
        "style": dump(body.style),
    }, user)

    drafts = EditService(
        s.store, s.be, s.llm, s.settings.writer_concurrency, s.settings.knowledge_dir,
        cluster=s.settings.writer_cluster, refine=s.settings.writer_refine,
        external_links=s.settings.external_links, site_url=target_site_url or s.settings.site_url,
    )

    # Case A: User provided an outline -> skip AI outline generation completely.
    if parsed is not None:
        outline_doc = build_outline_doc(
            parsed,
            intent=intents[0],
            intents=intents,
            intent_layout=body.intent_layout,
            page_type=body.page_type,
            secondary=secondary,
            facts=body.facts.strip(),
        )
        outline_version_id = s.store.add_version(article_id, "outline", outline_doc, None, "user", "Dàn ý người dùng nhập sẵn", user)
        if not body.write_now:
            s.store.update_article(article_id, status="outline_review", outline_version_id=outline_version_id)
            return {"id": article_id, "started": False, "sections": len(parsed["sections"]), "references": fetched_refs}

        s.store.update_article(
            article_id,
            status="writing",
            outline_version_id=outline_version_id,
            outline_approval_version_id=outline_version_id,
        )
        if body.write_mode == "single_pass":
            gen = stream_with_model(provider_id, model_id, write_single_pass(drafts, article_id, user))
        else:
            gen = stream_with_model(provider_id, model_id, drafts.generate(article_id, user))
        start_run(s.store, article_id, gen)
        return {"id": article_id, "started": True, "sections": len(parsed["sections"]), "references": fetched_refs}

    # Case B: No separate outline provided
    if not body.write_now:
        gen = stream_with_model(provider_id, model_id, _outlines(request).generate(article_id, user))
        start_run(s.store, article_id, gen)
        return {"id": article_id, "started": True, "sections": 0, "references": fetched_refs}

    # If user pasted a ready-made Prompt and chose single-pass, execute their Prompt directly without a redundant outline AI step.
    if has_prompt and body.write_mode == "single_pass":
        s.store.update_article(article_id, status="writing")
        gen = stream_with_model(provider_id, model_id, write_direct_from_prompt(drafts, article_id, user))
        start_run(s.store, article_id, gen)
        return {"id": article_id, "started": True, "sections": 0, "references": fetched_refs}

    gen = stream_with_model(
        provider_id,
        model_id,
        write_whole(
            _outlines(request).generate(article_id, user),
            lambda: drafts.approve_outline(article_id),
            lambda: drafts.generate(article_id, user),
            s.series_turn,
            lambda: _outlines(request).fix(article_id, user),
            outline_turn=s.outline_turn,
        ),
    )
    start_run(s.store, article_id, gen)
    return {"id": article_id, "started": True, "sections": 0, "references": fetched_refs}


@router.post("/import")
def import_article(request: Request, body: ArticleImport, user: str = User) -> dict:
    """Saves a finished article as a draft. Its outline is read back from its headings, so every later step works."""
    s = request.app.state
    focus = " ".join(body.focus_keyword.split())
    if not focus or body.page_type == "rewrite":
        raise ApiError(400, "BAD_REQUEST", "Bài lưu vào cần có từ khóa chính và là blog hoặc trang sản phẩm")
    content = dump(body.draft)
    draft = content["draft"]
    draft.update(focusKeyword=focus, claims=[])
    secondary = _lines(body.secondary_keywords)
    intents = body.intents or [body.intent]
    raw_titles = [t.strip() for t in body.titles if t.strip()]
    if not raw_titles:
        raw_titles = [draft["title"]]
    while len(raw_titles) < 3:
        raw_titles.append(draft["title"])
    outline = dump(OutlineDoc.model_validate({
        "outline": {
            "titles": raw_titles[:3], "h1": draft["h1"], "meta": draft["meta"], "slug": draft["slug"],
            "focusKeyword": focus, "faq": [item["question"] for item in content["faq"]],
            "sections": [{
                "heading": section["heading"], "level": section["level"], "angle": section["heading"],
                "secondary": [], "targetWords": max(40, len(section["text"].split())),
            } for section in draft["sections"]],
        },
        "chosenTitle": 0,
        "brief": {"intent": body.intent, "intents": intents, "intentLayout": body.intent_layout,
                  "pageType": body.page_type, "secondaryKeywords": secondary, "facts": body.facts.strip()},
    }))
    article_id = s.store.create_article({
        "idea_links": [], "focus_keyword": focus, "secondary": secondary, "questions": _lines(body.questions),
        "group_id": body.group_id, "intent": body.intent, "intents": intents, "intent_layout": body.intent_layout,
        "page_type": body.page_type, "research_mode": False, "notes": body.notes.strip(), "facts": body.facts.strip(),
        "competitor_run_id": body.competitor_run_id, "source_url": None, "style": dump(body.style),
    }, user)
    try:
        version = s.store.add_version(article_id, "outline", outline, None, "ai", "Dàn ý của bài lưu vào", user)
        s.store.update_article(article_id, outline_version_id=version, outline_approval_version_id=version,
                               images=[dump(image) for image in body.images])
        service = EditService(s.store, s.be, s.llm, s.settings.writer_concurrency, s.settings.knowledge_dir)
        if body.style.add_links:
            targets = _outlines(request).idea_links(focus, secondary)
            content = fill_internal_links(content, [t for t in targets if t["kind"] != "external"], focus)
            content = add_outside_link(content, {"focus_keyword": focus, "secondary": secondary},
                                       external_targets(s.settings.external_links)) or content
        report = service.check(s.store.get_article(article_id), outline, content)
        service._save(article_id, content, report, "ai", "Bài viết ở Trợ lý riêng", user)
    except Exception as error:
        s.store.delete_article(article_id)  # Never leave half an article in the list.
        if isinstance(error, BeError):
            raise ApiError(502, "BE_ERROR", str(error)) from None
        raise
    return {"id": article_id}


@router.get("/{article_id}")
def read(request: Request, article_id: int, user: str = User) -> ArticleDetail:
    return views.detail(request.app.state.store, article_id)


@router.get("/{article_id}/run")
def follow_run(request: Request, article_id: int, start: int = Query(default=0, ge=0), user: str = User):
    """The article's AI job again, from event `start`, for a page that lost its connection."""
    return sse(current_run(request.app.state.store, article_id).read(start))


@router.post("/{article_id}/run/stop", status_code=204)
def stop_run(request: Request, article_id: int, user: str = User) -> Response:
    current_run(request.app.state.store, article_id).stop()
    return Response(status_code=204)


@router.get("/{article_id}/backlinks")
def list_backlinks(request: Request, article_id: int, user: str = User) -> list[dict]:
    store = request.app.state.store
    views.require_article(store, article_id)
    return _backlink_history(request).list(article_id)


@router.post("/{article_id}/backlinks")
def check_backlink(request: Request, article_id: int, body: BacklinkRequest, user: str = User) -> dict:
    store = request.app.state.store
    views.require_article(store, article_id)
    try:
        source_url, published_url = validate_backlink_urls(
            body.source_url, body.published_url, request.app.state.settings
        )
    except ValueError as error:
        raise ApiError(422, "BAD_REQUEST", str(error)) from None
    result = verify_backlink(source_url, published_url)
    return _backlink_history(request).add(article_id, source_url, published_url, result)


@router.delete("/{article_id}", status_code=204)
def delete(request: Request, article_id: int, user: str = User) -> Response:
    if request.app.state.group_repository.group_id_for_article(article_id):
        raise ApiError(409, "GROUP_MEMBER", "Không thể xóa bài còn thuộc nhóm; hãy gỡ khỏi nhóm trước")
    _held(request, article_id, lambda: request.app.state.store.delete_article(article_id))
    return Response(status_code=204)


@router.put("/{article_id}/style")
def save_style(request: Request, article_id: int, body: WritingStyle, user: str = User) -> ArticleDetail:
    """Used by the next outline or section; what is already written stays."""
    store = request.app.state.store
    _held(request, article_id, lambda: store.update_article(article_id, style=dump(body)))
    return views.detail(store, article_id)


@router.put("/{article_id}/type")
def save_type(request: Request, article_id: int, body: ArticleTypeBody, user: str = User) -> ArticleDetail:
    """Used by the next outline and draft; what is already written stays until it is regenerated."""
    store = request.app.state.store
    if body.page_type == "rewrite":
        try: SourceReader(request.app.state.settings)._check(body.source_url or "")
        except SourceReadError as e: raise ApiError(422, "BAD_REQUEST", str(e)) from None
    _held(request, article_id, lambda: store.update_article(
        article_id, page_type=body.page_type, research_mode=1 if body.research_mode else 0, source_url=body.source_url if body.page_type == "rewrite" else None, source_json=None if body.source_url != store.get_article(article_id).get("source_url") else store.get_article(article_id).get("source_json"),
    ))
    return views.detail(store, article_id)


@router.put("/{article_id}/facts")
def save_facts(request: Request, article_id: int, body: ArticleFacts, user: str = User) -> ArticleDetail:
    """'Thông tin của Hupuna cho bài này' và lượt phân tích đối thủ, dùng cho lần lập dàn ý kế tiếp."""
    store = request.app.state.store
    _held(request, article_id, lambda: store.update_article(
        article_id, facts=body.facts.strip(), competitor_run_id=body.competitor_run_id,
    ))
    return views.detail(store, article_id)


@router.put("/{article_id}/keyword")
def save_keyword(request: Request, article_id: int, body: ArticleKeyword, user: str = User) -> ArticleDetail:
    """Đổi từ khóa chính, và đổi luôn cụm đó trong dàn ý, bài và alt ảnh."""
    keyword = " ".join(body.focus_keyword.split())
    if not keyword:
        raise ApiError(422, "BAD_REQUEST", "Hãy nhập từ khóa chính")
    s = request.app.state
    edits = EditService(s.store, s.be, s.llm, s.settings.writer_concurrency)
    _held(request, article_id, lambda: rename_keyword(_outlines(request), edits, article_id, keyword, user))
    return views.detail(s.store, article_id)


@router.put("/{article_id}/products")
def save_products(request: Request, article_id: int, body: ArticleProducts, user: str = User) -> ArticleDetail:
    """The site products this article may use; null goes back to the tool's own choice. Takes effect at the next outline."""
    store = request.app.state.store
    _held(request, article_id, lambda: store.update_article(article_id, product_ids=body.product_ids))
    return views.detail(store, article_id)


@router.get("/{article_id}/products")
def list_products(request: Request, article_id: int, user: str = User) -> ArticleProductList:
    article = views.require_article(request.app.state.store, article_id)
    try:
        products = request.app.state.be.products()
    except BeError as error:  # an empty list here would let the picker overwrite the saved choice
        raise ApiError(502, "BE_ERROR", str(error)) from None
    chosen = [] if article.get("research_mode") else select_products(
        products, [article["focus_keyword"], *article["secondary"]], article.get("product_ids"))
    items = [{"id": p["id"], "name": p.get("name") or "", "price": p.get("price"), "synced_at": p.get("syncedAt")}
             for p in chosen]
    return ArticleProductList(auto=article["product_ids"] is None, items=items, stored_ids=article["product_ids"])


@router.post("/{article_id}/duplicate")
def duplicate(request: Request, article_id: int, user: str = User) -> ArticleDetail:
    store = request.app.state.store
    a = views.require_article(store, article_id)
    keys = ("idea_links", "focus_keyword", "secondary", "questions", "group_id", "intent", "intents", "intent_layout", "page_type", "research_mode", "notes", "style", "source_url", "source_json",
            "facts", "competitor_run_id", "product_ids", "target_site_id", "target_site_url")
    copy = store.create_article({k: a[k] for k in keys}, user)
    outline = views.version_of(store, a["outline_version_id"])
    if outline:
        version = store.add_version(copy, "outline", outline["content"], outline["report"], "user", f"Nhân bản từ bài {article_id}", user)
        store.update_article(copy, outline_version_id=version, status="outline_review")
    return views.detail(store, copy)

@router.post("/rewrite/preview")
def rewrite_preview(request: Request, body: dict, user: str = User) -> dict:
    url = body.get("url") if isinstance(body, dict) else None
    try:
        result = SourceReader(request.app.state.settings).read(url or "")
    except SourceReadError as e:
        raise ApiError(422, "BAD_REQUEST", str(e)) from None
    result.pop("text", None)
    return result


@router.post("/{article_id}/outline/generate")
def generate_outline(
    request: Request,
    article_id: int,
    body: GenerateOptions | None = Body(default=None),
    user: str = User,
):
    store = request.app.state.store
    views.require_article(store, article_id)
    ai_model: AiModelSelection | None = body.ai_model if body else None

    return locked_sse(store, article_id, lambda: stream_with_model(
        ai_model.provider_id if ai_model else None, ai_model.model if ai_model else None,
        _outlines(request).generate(article_id, user),
    ))

@router.post("/{article_id}/research")
def research(request: Request, article_id: int, user: str = User):
    def job():
        article = views.require_article(request.app.state.store, article_id)
        from writer.services.research_service import ResearchService
        try:
            data = ResearchService(request.app.state.store, request.app.state.settings).run(article)
        except Exception as error:
            raise ApiError(502, "RESEARCH_ERROR", str(error)) from None
        request.app.state.store.update_article(article_id, research=data)
        return views.detail(request.app.state.store, article_id)
    return _held(request, article_id, job)


@router.put("/{article_id}/outline")
def save_outline(request: Request, article_id: int, body: OutlineDoc, user: str = User) -> dict:
    return _held(request, article_id, lambda: _outlines(request).save(article_id, body, user))


@router.post("/{article_id}/outline/snapshot")
def freeze_batch_outline(request: Request, article_id: int, body: BatchOutlineSource, user: str = User) -> dict:
    def freeze() -> dict:
        store = request.app.state.store
        article = views.require_article(store, article_id)
        if article["outline_version_id"] != body.outline_version_id:
            raise ApiError(409, "STALE_OUTLINE", "Dàn ý đã thay đổi. Hãy chọn lại phiên bản hiện tại.")
        if article["status"] not in ("writing", "draft", "approved"):
            raise ApiError(409, "OUTLINE_NOT_APPROVED", "Hãy duyệt dàn ý trước khi dùng cho lượt viết lô.")
        version = store.get_version(body.outline_version_id)
        if not version or version["article_id"] != article_id or version["kind"] != "outline":
            raise ApiError(409, "STALE_OUTLINE", "Không còn dàn ý đã chọn.")
        embedded = version["content"].get("snapshot")
        if embedded is not None:
            snapshot = store.get_live_topic_snapshot(embedded["snapshotId"])
            if snapshot is None:
                raise ApiError(409, "SNAPSHOT_NOT_ELIGIBLE", "Dàn ý này chưa được xác nhận để viết lô bằng AI.")
        else:
            approved = article.get("outline_approval_version_id")
            legacy_approved = approved is None and article["status"] in ("writing", "approved")
            if approved != body.outline_version_id and not legacy_approved:
                raise ApiError(409, "OUTLINE_NOT_APPROVED", "Hãy duyệt phiên bản dàn ý hiện tại trước khi viết lô.")
            result = _outlines(request).prepare_topic({"articleId": article_id, "outlineVersionId": body.outline_version_id})
            snapshot = result["snapshot"]
            if snapshot is None:
                raise ApiError(409, "OUTLINE_NEEDS_REVIEW", "Hãy kiểm tra lại dàn ý và chứng cứ trước khi viết lô.")
            store.enable_live_topic_snapshot(snapshot["snapshotId"])
        return {"snapshotId": snapshot["snapshotId"], "focusKeyword": snapshot["focusKeyword"]}

    return _held(request, article_id, freeze)


@router.post("/{article_id}/outline/ai-edit")
def edit_outline(request: Request, article_id: int, body: OutlineAiEdit, user: str = User) -> dict:
    def job():
        try:
            return _outlines(request).ai_edit(article_id, body.instruction, body.section_index)
        except LlmError as error:
            raise ApiError(502, "AI_ERROR", str(error)) from None

    return _held(request, article_id, job)


@router.post("/{article_id}/outline/chat")
def chat_outline(request: Request, article_id: int, body: OutlineChatRequest, user: str = User) -> dict:
    def job():
        history = [{"role": t.role, "content": t.content} for t in body.history]
        ai_model = body.ai_model
        with use_model(ai_model.provider_id if ai_model else None, ai_model.model if ai_model else None), with_images(body.images):
            return _outlines(request).chat(article_id, body.message, history, body.section_index)

    return _advice(request, article_id, job)


@router.post("/{article_id}/outline/fix")
def fix_outline(request: Request, article_id: int, user: str = User):
    """Nút "Sửa lỗi bằng AI" (§6.3): một lần outline-fix trên các lỗi đang có, lưu thành phiên bản mới."""
    store = request.app.state.store
    views.require_article(store, article_id)
    return locked_sse(store, article_id, lambda: _outlines(request).fix(article_id, user))


class IdeaRequest(BaseModel):
    field: Literal["title", "meta", "sapo"]


@router.post("/{article_id}/ideas")
def ideas(request: Request, article_id: int, body: IdeaRequest, user: str = User) -> dict:
    s = request.app.state
    return _advice(request, article_id, lambda: IdeasService(s.store, s.be, s.llm).ideas(article_id, body.field))


@router.post("/{article_id}/outline/check")
def check_outline(request: Request, article_id: int, body: JudgeChoice, user: str = User) -> dict:
    return _held(request, article_id, lambda: _outlines(request).check(article_id, body.useJudge))
