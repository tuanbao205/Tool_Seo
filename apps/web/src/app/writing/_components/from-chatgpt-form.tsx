"use client"; // Dedicated writing flow: ChatGPT 3-step/1-pass SEO research & outline + saved sources -> Claude AI Writer.

import {
  ContentSourceSchema,
  countSourceWords,
  ProductGroupSchema,
  WpSiteSchema,
  type ContentSource,
  type Intent,
  type WritingStyle,
} from "@seo/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { WP_ROLE_LABEL } from "@/lib/domain/wp-sites";
import { useList } from "@/lib/hooks/use-load";
import { button, field, primary, Problem } from "../../_components/ui";
import { INTENT } from "../../research/_components/labels";
import { ChatGptResearchWizard, type ChatGptPipelineState } from "./chatgpt-research-wizard";
import { ContentSourcePicker } from "./content-source-picker";
import { ModelPicker, readStoredAiModel } from "./model-picker";
import { TONES } from "./style-fields";

const GroupsSchema = ProductGroupSchema.array();
const SitesSchema = WpSiteSchema.array();
const CreateResSchema = z.object({ id: z.number().int().positive(), started: z.boolean() });
const MAX_RESEARCH_CHARS = 40_000;

function mergeSourcesContent(sources: ContentSource[]): string {
  return sources.map((src, idx) => `### Nguồn ${idx + 1}: ${src.title}\n\n${src.content.trim()}`).join("\n\n---\n\n");
}

function parseKeywords(raw: string): string[] {
  return raw.split(/[\n,]+/).map((k) => k.trim()).filter(Boolean);
}

function buildCombinedResearch(pipeline: ChatGptPipelineState, libraryResearch: string): string {
  const parts: string[] = [];
  if (pipeline.keywordResearch.trim()) {
    parts.push(`### Nghiên cứu từ khóa (ChatGPT)\n\n${pipeline.keywordResearch.trim()}`);
  }
  if (pipeline.competitorResearch.trim()) {
    parts.push(`### Nghiên cứu đối thủ & Content Gap (ChatGPT)\n\n${pipeline.competitorResearch.trim()}`);
  }
  if (libraryResearch.trim()) {
    parts.push(`### Tài liệu bổ sung từ kho nguồn\n\n${libraryResearch.trim()}`);
  }
  return parts.join("\n\n---\n\n");
}

export function FromChatGptForm() {
  const router = useRouter();
  const prefillSourceId = useSearchParams().get("sourceId");

  const groups = useList(GroupsSchema, "catalog/groups");
  const wpSites = useList(SitesSchema, "wordpress/sites");

  const [focusKeyword, setFocusKeyword] = useState("");
  const [secondaryText, setSecondaryText] = useState("");
  const [pageType, setPageType] = useState<"blog" | "product">("blog");
  const [intent, setIntent] = useState<Intent>("informational");
  const [groupId, setGroupId] = useState<number>(0);
  const [targetSiteId, setTargetSiteId] = useState("");
  const [targetWords, setTargetWords] = useState(1400);
  const [tone, setTone] = useState<WritingStyle["tone"]>("tu_van");
  const [notes, setNotes] = useState("");

  const [pipeline, setPipeline] = useState<ChatGptPipelineState>({
    keywordResearch: "",
    competitorResearch: "",
    outlineText: "",
  });
  const [pickedSources, setPickedSources] = useState<ContentSource[]>([]);
  const [savedWizardIds, setSavedWizardIds] = useState<string[]>([]);
  const [libraryResearch, setLibraryResearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  const [submitting, setSubmitting] = useState<"outline" | "write" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!prefillSourceId) return;
    let cancelled = false;
    callBe(ContentSourceSchema, `content-sources/${encodeURIComponent(prefillSourceId)}`)
      .then((src) => {
        if (cancelled) return;
        setPickedSources([src]);
        setLibraryResearch(mergeSourcesContent([src]));
        setFocusKeyword((prev) => prev || src.title.replace(/^(Nghiên cứu ChatGPT|B[1-3][^:]*):\s*/i, "").slice(0, 120));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [prefillSourceId]);

  const combinedResearch = useMemo(
    () => buildCombinedResearch(pipeline, libraryResearch),
    [pipeline, libraryResearch],
  );
  const hasOutline = pipeline.outlineText.trim().length > 0;
  const charCount = combinedResearch.length;
  const totalWords = countSourceWords(combinedResearch) + countSourceWords(pipeline.outlineText);
  const pickedSite = (wpSites.data ?? []).find((s) => s.id === targetSiteId);

  function handleApplySources(sources: ContentSource[]) {
    setPickedSources(sources);
    setLibraryResearch(sources.length > 0 ? mergeSourcesContent(sources) : "");
  }

  function handleRemoveSource(id: string) {
    const next = pickedSources.filter((s) => s.id !== id);
    setPickedSources(next);
    setLibraryResearch(next.length > 0 ? mergeSourcesContent(next) : "");
  }

  function handleSourceSaved(source: ContentSource) {
    setSavedWizardIds((prev) => (prev.includes(source.id) ? prev : [...prev, source.id].slice(0, 10)));
  }

  function handleSecondaryDetected(detected: string[]) {
    setSecondaryText((prev) => (prev.trim() ? prev : detected.join(", ")));
  }

  async function submitArticle(writeNow: boolean) {
    const kw = focusKeyword.trim();
    const outline = pipeline.outlineText.trim();
    if (!kw) return setError("Hãy nhập Từ khóa chính cho bài viết.");
    if (!outline && !combinedResearch) {
      return setError("Hãy chạy quy trình ChatGPT ở trên (hoặc chọn nguồn từ kho) trước khi tạo bài viết.");
    }
    if (combinedResearch.length > MAX_RESEARCH_CHARS) {
      return setError(`Tổng dữ liệu nghiên cứu vượt quá ${MAX_RESEARCH_CHARS.toLocaleString("vi-VN")} ký tự. Hãy rút gọn bớt.`);
    }

    const storedModel = readStoredAiModel();
    const contentSourceIds = Array.from(new Set([...pickedSources.map((s) => s.id), ...savedWizardIds])).slice(0, 10);

    setSubmitting(writeNow ? "write" : "outline");
    setError(null);
    try {
      const res = await callBe(CreateResSchema, "writing/articles/from-outline", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          focusKeyword: kw,
          secondaryKeywords: parseKeywords(secondaryText),
          pageType,
          intent,
          intents: [intent],
          intentLayout: "blocks",
          groupId,
          targetSiteId: pickedSite?.id ?? null,
          targetSiteUrl: pickedSite?.siteUrl ?? null,
          outlineText: outline,
          customResearch: combinedResearch,
          contentSourceIds,
          notes: notes.trim(),
          style: { tone, targetWords, allowH3: true, frame: "auto", addLinks: true },
          writeNow,
          writeMode: "sections",
          model: storedModel?.model ?? null,
          provider: storedModel?.providerId ?? null,
        }),
      });
      router.push(`/writing/${res.id}`);
    } catch (cause) {
      setError(errorMessage(cause));
      setSubmitting(null);
    }
  }

  return (
    <section className="card flex flex-col gap-5" aria-label="Viết bài từ nguồn ChatGPT">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-text">Nghiên cứu & Viết bài từ nguồn ChatGPT</h2>
          <p className="text-xs text-muted">
            Nhập từ khóa → Dùng ChatGPT nghiên cứu từ khóa, phân tích đối thủ và lên Outline → Đưa toàn bộ dữ liệu vào Claude viết bài chuẩn SEO.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/sources" className={`${button} btn-sm`}>Mở kho nguồn</Link>
          <button type="button" className={`${primary} btn-sm`} onClick={() => setPickerOpen(true)}>
            + Gắn thêm nguồn đã lưu ({pickedSources.length})
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          <span className="font-medium text-text">Từ khóa chính</span>
          <input
            type="text"
            className={field}
            value={focusKeyword}
            onChange={(e) => setFocusKeyword(e.target.value)}
            placeholder="VD: hộp carton nắp gài gói hàng"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Loại bài</span>
          <select className={field} value={pageType} onChange={(e) => setPageType(e.target.value as "blog" | "product")}>
            <option value="blog">Bài viết Blog</option>
            <option value="product">Trang Sản phẩm / Danh mục</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Ý định tìm kiếm</span>
          <select className={field} value={intent} onChange={(e) => setIntent(e.target.value as Intent)}>
            {(Object.keys(INTENT) as Intent[]).map((key) => (
              <option key={key} value={key}>{INTENT[key]}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Website đích (gắn link nội bộ)</span>
          <select className={field} value={targetSiteId} onChange={(e) => setTargetSiteId(e.target.value)}>
            <option value="">Mặc định (Hupuna.com)</option>
            {(wpSites.data ?? []).map((site) => (
              <option key={site.id} value={site.id}>{site.name} ({WP_ROLE_LABEL[site.role]})</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Nhóm sản phẩm tham khảo</span>
          <select className={field} value={groupId} onChange={(e) => setGroupId(Number(e.target.value))}>
            <option value={0}>Tự chọn theo từ khóa</option>
            {(groups.data ?? []).map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Giọng văn</span>
          <select className={field} value={tone} onChange={(e) => setTone(e.target.value as WritingStyle["tone"])}>
            {(Object.keys(TONES) as WritingStyle["tone"][]).map((toneKey) => (
              <option key={toneKey} value={toneKey}>{TONES[toneKey]}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Độ dài mục tiêu (từ)</span>
          <input
            type="number"
            min={600}
            max={3500}
            step={100}
            className={field}
            value={targetWords}
            onChange={(e) => setTargetWords(Number(e.target.value) || 1400)}
          />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Từ khóa phụ (tự điền từ Bước 1 hoặc nhập tay)</span>
          <input
            type="text"
            className={field}
            value={secondaryText}
            onChange={(e) => setSecondaryText(e.target.value)}
            placeholder="Ngăn cách bằng dấu phẩy"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Ghi chú thêm cho AI Writer (tùy chọn)</span>
          <input
            type="text"
            className={field}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="VD: Nhấn mạnh kích thước phổ biến cho shop thời trang"
          />
        </label>
      </div>

      <ChatGptResearchWizard
        focusKeyword={focusKeyword}
        secondaryKeywords={parseKeywords(secondaryText)}
        pageType={pageType}
        targetSiteName={pickedSite?.name}
        targetWords={targetWords}
        notes={notes}
        value={pipeline}
        onChange={setPipeline}
        onSourceSaved={handleSourceSaved}
        onSecondaryDetected={handleSecondaryDetected}
      />

      {(pickedSources.length > 0 || libraryResearch.trim().length > 0) && (
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-raised/30 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-muted">Nguồn bổ sung từ kho:</span>
              {pickedSources.map((src) => (
                <span key={src.id} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs text-text">
                  <span className="max-w-[180px] truncate">{src.title}</span>
                  <button type="button" className="text-muted hover:text-danger" aria-label={`Bỏ nguồn ${src.title}`} onClick={() => handleRemoveSource(src.id)}>×</button>
                </span>
              ))}
            </div>
            <span className={`text-xs tabular-nums ${charCount > MAX_RESEARCH_CHARS ? "text-danger" : "text-muted"}`}>
              Tổng tài liệu: {charCount.toLocaleString("vi-VN")}/{MAX_RESEARCH_CHARS.toLocaleString("vi-VN")} ký tự
            </span>
          </div>
          <textarea
            rows={5}
            className={`${field} bg-surface font-mono text-xs`}
            value={libraryResearch}
            onChange={(e) => setLibraryResearch(e.target.value)}
            placeholder="Nội dung gộp từ các nguồn đã chọn trong kho…"
          />
        </div>
      )}

      {error && <Problem message={error} />}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <div className="flex flex-wrap items-center gap-3">
          <ModelPicker />
          <span className={`text-xs tabular-nums ${charCount > MAX_RESEARCH_CHARS ? "text-danger" : "text-muted"}`}>
            {totalWords.toLocaleString("vi-VN")} từ dữ liệu · {hasOutline ? "Đã có Outline sẵn" : "Chưa có Outline"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={button} disabled={submitting !== null} onClick={() => void submitArticle(false)}>
            {submitting === "outline" ? "Đang xử lý…" : hasOutline ? "Lưu dàn ý để duyệt trước" : "Tạo dàn ý trước (khuyên dùng)"}
          </button>
          <button type="button" className={primary} disabled={submitting !== null} onClick={() => void submitArticle(true)}>
            {submitting === "write" ? "Đang khởi chạy…" : hasOutline ? "Viết bài ngay bằng Claude" : "Lập dàn ý & Viết bài luôn"}
          </button>
        </div>
      </div>

      <ContentSourcePicker
        open={pickerOpen}
        selectedIds={pickedSources.map((s) => s.id)}
        onClose={() => setPickerOpen(false)}
        onConfirm={handleApplySources}
      />
    </section>
  );
}
