"""Writer package with layer subpackages (routes, services, infra, domain, data)."""

import importlib
import importlib.abc
import importlib.machinery
import sys

# Maps legacy flat module paths (e.g. `writer.errors`) to their layered locations so
# sibling packages like `writer.images` stay untouched and share the exact same module object.
_LEGACY_ALIASES: dict[str, str] = {
    "ai_settings": "writer.infra.ai_settings",
    "assistant_service": "writer.services.assistant_service",
    "auth": "writer.infra.auth",
    "autofix": "writer.domain.autofix",
    "backlink_store": "writer.infra.backlink_store",
    "backlinks": "writer.domain.backlinks",
    "be_client": "writer.infra.be_client",
    "brief": "writer.domain.brief",
    "claude_cli": "writer.infra.claude_cli",
    "complete": "writer.domain.complete",
    "config": "writer.infra.config",
    "context": "writer.domain.context",
    "custom_outline": "writer.domain.custom_outline",
    "draft_service": "writer.services.draft_service",
    "edit_service": "writer.services.edit_service",
    "encyclopedia": "writer.domain.encyclopedia",
    "errors": "writer.infra.errors",
    "evaluation": "writer.domain.evaluation",
    "export_service": "writer.services.export_service",
    "factcheck": "writer.domain.factcheck",
    "group_repository": "writer.infra.group_repository",
    "ideas_service": "writer.services.ideas_service",
    "job_service": "writer.services.job_service",
    "keywords": "writer.domain.keywords",
    "knowledge": "writer.domain.knowledge",
    "line_breaks": "writer.domain.line_breaks",
    "links": "writer.domain.links",
    "llm": "writer.infra.llm",
    "models": "writer.domain.models",
    "openai_compat": "writer.infra.openai_compat",
    "outline_service": "writer.services.outline_service",
    "outside": "writer.domain.outside",
    "parts": "writer.domain.parts",
    "presence": "writer.domain.presence",
    "product_notes": "writer.domain.product_notes",
    "product_profile": "writer.domain.product_profile",
    "prompts": "writer.infra.prompts",
    "reading": "writer.domain.reading",
    "refine": "writer.domain.refine",
    "rename_keyword": "writer.domain.rename_keyword",
    "research_service": "writer.services.research_service",
    "routes_articles": "writer.routes.routes_articles",
    "routes_assistant": "writer.routes.routes_assistant",
    "routes_draft": "writer.routes.routes_draft",
    "routes_groups": "writer.routes.routes_groups",
    "routes_jobs": "writer.routes.routes_jobs",
    "routes_knowledge": "writer.routes.routes_knowledge",
    "routes_templates": "writer.routes.routes_templates",
    "routes_topic_prepare": "writer.routes.routes_topic_prepare",
    "series_service": "writer.services.series_service",
    "site_brand": "writer.domain.site_brand",
    "site_pages": "writer.domain.site_pages",
    "site_products": "writer.domain.site_products",
    "source_reader": "writer.domain.source_reader",
    "sources": "writer.domain.sources",
    "sqlite_import": "writer.infra.sqlite_import",
    "sse": "writer.infra.sse",
    "store": "writer.infra.store",
    "style": "writer.domain.style",
    "subkeywords_service": "writer.services.subkeywords_service",
    "targeting": "writer.domain.targeting",
    "templates": "writer.domain.templates",
    "term_sense": "writer.domain.term_sense",
    "topic_prepare_service": "writer.services.topic_prepare_service",
    "understanding": "writer.domain.understanding",
    "views": "writer.domain.views",
    "voice_cleanup": "writer.domain.voice_cleanup",
}


class _AliasLoader(importlib.abc.Loader):
    def __init__(self, target: str) -> None:
        self._target = target

    def create_module(self, spec: importlib.machinery.ModuleSpec):
        module = importlib.import_module(self._target)
        sys.modules[spec.name] = module
        return module

    def exec_module(self, module) -> None:
        return None


class _AliasFinder(importlib.abc.MetaPathFinder):
    def find_spec(self, fullname: str, path=None, target=None):
        if not fullname.startswith("writer."):
            return None
        short = fullname.removeprefix("writer.")
        mapped = _LEGACY_ALIASES.get(short)
        if not mapped:
            return None
        return importlib.machinery.ModuleSpec(fullname, _AliasLoader(mapped))


if not any(isinstance(f, _AliasFinder) for f in sys.meta_path):
    sys.meta_path.insert(0, _AliasFinder())
