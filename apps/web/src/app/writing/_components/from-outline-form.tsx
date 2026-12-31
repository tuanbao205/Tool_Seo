"use client"; // Single full-width card workflow for writing from ready-made Outline, Prompt, and external research.

import {
  MAX_INTENTS,
  ProductGroupSchema,
  WpSiteSchema,
  type Intent,
  type IntentLayout,
  type WritingStyle,
} from "@seo/shared";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { z } from "zod";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { useList } from "@/lib/hooks/use-load";
import { WP_ROLE_LABEL } from "@/lib/domain/wp-sites";
import { SlidingTabs } from "../../_components/sliding-tabs";
import { button, field, primary, Problem } from "../../_components/ui";
import { INTENT } from "../../research/_components/labels";
import { toggleIntent } from "../_utils/intent-pick";
import { previewOutlineText } from "../_utils/outline-preview";
import { SheetHint } from "./frame-field";
import { ModelPicker, readStoredAiModel } from "./model-picker";
import { TONES } from "./style-fields";

const GroupsSchema = ProductGroupSchema.array();
const SitesSchema = WpSiteSchema.array();
const FromOutlineResSchema = z.object({
  id: z.number().int().positive(),
  started: z.boolean(),
  sections: z.number().int().min(0),
});

const SAMPLE_OUTLINE = `H1: Kinh nghiệm chọn hộp carton 3 lớp phù hợp với hàng hóa
H2: Tại sao nên dùng hộp carton 3 lớp để đóng gói? (150–200 từ)
- Trọng lượng nhẹ, tiết kiệm phí vận chuyển
- Phù hợp hàng nhẹ và vừa dưới 15kg
H2: Đặc điểm các loại sóng carton 3 lớp phổ biến (200–250 từ)
- Sóng E mỏng, bề mặt phẳng đẹp, hợp hộp ship COD nhỏ
- Sóng B và sóng C dày hơn, chịu lực ép tốt hơn
H2: Kinh nghiệm chọn hộp carton 3 lớp theo loại hàng hóa (300 từ)
H3: Chọn theo kích thước lọt lòng và khoảng chèn lót
H3: Chọn theo trọng lượng và quãng đường vận chuyển
H2: Những sai lầm thường gặp khi chọn hộp carton 3 lớp (150 từ)
H2: Câu hỏi thường gặp
- Hộp carton 3 lớp chịu được tối đa bao nhiêu kg?
- Nên chọn hộp nắp đối hay nắp gài cho đơn hàng online?`;

type MaterialTab = "outline" | "prompt" | "research";
type OutlineView = "edit" | "preview";

function parseKeywords(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseLines(raw: string): string[] {
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function FromOutlineForm() {
  const router = useRouter();
  const groups = useList(GroupsSchema, "catalog/groups");
  const wpSites = useList(SitesSchema, "wordpress/sites");

  const [focusKeyword, setFocusKeyword] = useState("");
  const [secondaryText, setSecondaryText] = useState("");
  const [pageType, setPageType] = useState<"blog" | "product">("blog");
  const [intents, setIntents] = useState<Intent[]>(["informational"]);
  const [intentLayout, setIntentLayout] = useState<IntentLayout>("blocks");
  const [groupId, setGroupId] = useState<number>(0);
  const [targetSiteId, setTargetSiteId] = useState<string>("");
  const [targetWords, setTargetWords] = useState(1400);
  const [tone, setTone] = useState<WritingStyle["tone"]>("tu_van");

  const [materialTab, setMaterialTab] = useState<MaterialTab>("outline");
  const [outlineView, setOutlineView] = useState<OutlineView>("edit");

  const [outlineText, setOutlineText] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [customMeta, setCustomMeta] = useState("");
  const [customSlug, setCustomSlug] = useState("");

  const [customPrompt, setCustomPrompt] = useState("");
  const [customResearch, setCustomResearch] = useState("");
  const [refUrlsText, setRefUrlsText] = useState("");
  const [facts, setFacts] = useState("");

  const [submitting, setSubmitting] = useState<"write" | "outline" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(
    () => (outlineText.trim() ? previewOutlineText(outlineText, focusKeyword, targetWords) : null),
    [outlineText, focusKeyword, targetWords],
  );

  const sectionCount = preview?.sections.length ?? 0;
  const h2Count = preview ? preview.sections.filter((s) => s.level === 2).length : 0;
  const h3Count = preview ? preview.sections.filter((s) => s.level === 3).length : 0;
  const refUrls = parseLines(refUrlsText).slice(0, 5);

  const hasOutline = sectionCount > 0;
  const hasPrompt = Boolean(customPrompt.trim());
  const hasResearch = Boolean(customResearch.trim()) || refUrls.length > 0;
  // Always use the full section-by-section Hupuna pipeline (reads catalog, specs, rules & writes each section deeply).
  const writeMode = "sections" as const;

  async function handleSubmit(writeNow: boolean) {
    if (!focusKeyword.trim()) {
      setError("Hãy nhập từ khóa chính của bài viết.");
      return;
    }
    if (!hasOutline && !hasPrompt && !hasResearch) {
      setError("Hãy nhập ít nhất một trong ba mục: Dàn ý / Outline, Prompt có sẵn hoặc Tài liệu ngoài.");
      return;
    }

    setSubmitting(writeNow ? "write" : "outline");
    setError(null);
    try {
      const modelSelection = readStoredAiModel();
      const selectedSite = targetSiteId
        ? (wpSites.data ?? []).find((s) => s.id === targetSiteId) ?? null
        : null;
      const res = await callBe(FromOutlineResSchema, "writing/articles/from-outline", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          focusKeyword: focusKeyword.trim(),
          secondaryKeywords: parseKeywords(secondaryText).slice(0, 30),
          pageType,
          intent: intents[0] ?? "informational",
          intents,
          intentLayout,
          groupId,
          targetSiteId: selectedSite?.id ?? null,
          targetSiteUrl: selectedSite?.siteUrl ?? null,
          outlineText: outlineText.trim(),
          title: customTitle.trim(),
          meta: customMeta.trim(),
          slug: customSlug.trim(),
          customPrompt: customPrompt.trim(),
          customPromptMode: hasPrompt ? "strict" : "blend",
          customResearch: customResearch.trim(),
          referenceUrls: refUrls,
          facts: facts.trim(),
          style: { targetWords, tone, allowH3: hasOutline ? h3Count > 0 : true },
          writeNow,
          writeMode,
          ...(modelSelection?.model ? { model: modelSelection.model } : {}),
          ...(modelSelection?.providerId ? { provider: modelSelection.providerId } : {}),
        }),
      });
      router.push(`/writing/${res.id}`);
    } catch (cause) {
      setError(errorMessage(cause));
      setSubmitting(null);
    }
  }

  return (
    <section className="card flex w-full min-w-0 flex-col gap-4" aria-label="Viết bài từ Dàn ý / Outline và Prompt">
      {/* 1. Compact full-width metadata */}
      <div className="flex flex-col gap-3 border-b border-line pb-4">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] md:items-end">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Từ khóa chính
            <input
              className={field}
              value={focusKeyword}
              onChange={(e) => setFocusKeyword(e.target.value)}
              placeholder="VD: hộp carton 3 lớp"
              required
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Từ khóa phụ (tùy chọn, ngăn bằng dấu phẩy)
            <input
              className={field}
              value={secondaryText}
              onChange={(e) => setSecondaryText(e.target.value)}
              placeholder="VD: giá hộp carton 3 lớp, sóng carton 3 lớp"
            />
          </label>
          <div className="flex items-center md:pb-0.5">
            <ModelPicker compact disabled={submitting !== null} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Website đích (gắn link)
            <select
              className={field}
              value={targetSiteId}
              onChange={(e) => setTargetSiteId(e.target.value)}
            >
              <option value="">Mặc định (Web chính Hupuna)</option>
              {(wpSites.data ?? []).map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name} ({WP_ROLE_LABEL[site.role]})
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Loại trang
            <select
              className={field}
              value={pageType}
              onChange={(e) => {
                const next = e.target.value as "blog" | "product";
                setPageType(next);
                setIntents(next === "product" ? ["commercial", "transactional"] : ["informational"]);
              }}
            >
              <option value="blog">Bài blog / Kiến thức</option>
              <option value="product">Trang sản phẩm / Danh mục</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Nhóm sản phẩm Hupuna
            <select
              className={field}
              value={groupId}
              onChange={(e) => setGroupId(Number(e.target.value))}
            >
              <option value={0}>Không gắn nhóm sản phẩm</option>
              {(groups.data ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Độ dài mục tiêu (từ)
            <input
              className={field}
              type="number"
              min={500}
              max={5000}
              step={100}
              value={targetWords}
              onChange={(e) => setTargetWords(Math.max(500, Math.min(5000, Number(e.target.value) || 1400)))}
            />
          </label>

          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Giọng văn
            <select
              className={field}
              value={tone}
              onChange={(e) => setTone(e.target.value as WritingStyle["tone"])}
            >
              {Object.entries(TONES).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <SheetHint keyword={focusKeyword} />

        {/* Multi-select Search Intents */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-muted">Ý định (1–{MAX_INTENTS}):</span>
            {(Object.keys(INTENT) as Intent[]).map((key) => {
              const idx = intents.indexOf(key);
              const ticked = idx >= 0;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={ticked}
                  disabled={!ticked && intents.length >= MAX_INTENTS}
                  onClick={() => setIntents(toggleIntent(intents, key))}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                    ticked
                      ? "border-accent bg-accent/8 text-accent"
                      : "border-line bg-surface text-muted hover:border-accent/50 hover:text-text"
                  }`}
                >
                  {INTENT[key]}
                  {idx === 0 ? " (chính)" : ""}
                </button>
              );
            })}
          </div>
          {intents.length > 1 && (
            <div className="flex items-center gap-3 text-xs text-muted">
              <label className="flex cursor-pointer items-center gap-1">
                <input
                  type="radio"
                  name="outline-intent-layout"
                  checked={intentLayout === "blocks"}
                  onChange={() => setIntentLayout("blocks")}
                />
                Chia khối
              </label>
              <label className="flex cursor-pointer items-center gap-1">
                <input
                  type="radio"
                  name="outline-intent-layout"
                  checked={intentLayout === "mixed"}
                  onChange={() => setIntentLayout("mixed")}
                />
                Trộn đều
              </label>
            </div>
          )}
        </div>
      </div>

      {/* 2. Material tabs + WordPress-style Edit / Preview switch on the right */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SlidingTabs
            className="w-full sm:max-w-lg"
            label="Chọn đầu vào bạn đã chuẩn bị"
            value={materialTab}
            onChange={(next) => {
              setMaterialTab(next);
              if (next !== "outline") setOutlineView("edit");
            }}
            tabs={[
              {
                id: "outline",
                label: "Dàn ý / Outline",
                badge: hasOutline ? sectionCount : undefined,
                badgeLabel: `${sectionCount} mục`,
              },
              {
                id: "prompt",
                label: "Prompt có sẵn",
                badge: hasPrompt ? "Có" : undefined,
                badgeLabel: "Đã nhập Prompt",
              },
              {
                id: "research",
                label: "Tài liệu ngoài",
                badge: hasResearch ? "Có" : undefined,
                badgeLabel: "Đã nhập tài liệu ngoài",
              },
            ]}
          />

          {materialTab === "outline" && (
            <div className="flex flex-wrap items-center gap-2">
              {outlineText.trim() && (
                <button
                  type="button"
                  className={`${button} btn-sm text-danger`}
                  onClick={() => {
                    setOutlineText("");
                    setOutlineView("edit");
                  }}
                >
                  Xóa
                </button>
              )}
              <button
                type="button"
                className={`${button} btn-sm`}
                onClick={() => {
                  setOutlineText(SAMPLE_OUTLINE);
                  if (!focusKeyword.trim()) setFocusKeyword("hộp carton 3 lớp");
                }}
              >
                Chèn mẫu
              </button>
              {/* WordPress-style Nhập / Xem trước switch */}
              <div className="segmented" role="group" aria-label="Chế độ xem dàn ý">
                <button
                  type="button"
                  aria-pressed={outlineView === "edit"}
                  onClick={() => setOutlineView("edit")}
                >
                  Nhập
                </button>
                <button
                  type="button"
                  aria-pressed={outlineView === "preview"}
                  onClick={() => setOutlineView("preview")}
                >
                  Xem trước{hasOutline ? ` (${sectionCount})` : ""}
                </button>
              </div>
            </div>
          )}

          {materialTab === "prompt" && customPrompt.trim() && (
            <button
              type="button"
              className={`${button} btn-sm text-danger`}
              onClick={() => setCustomPrompt("")}
            >
              Xóa Prompt
            </button>
          )}
        </div>

        {materialTab === "outline" && (
          <div className="flex flex-col gap-2.5">
            {outlineView === "edit" ? (
              <textarea
                aria-label="Dàn ý / Outline"
                className={`${field} text-sm leading-relaxed`}
                rows={9}
                value={outlineText}
                onChange={(e) => setOutlineText(e.target.value)}
                placeholder={"Dán trực tiếp Dàn ý / Outline từ ChatGPT, Claude hoặc Google Docs (hỗ trợ H1/H2/H3, Markdown ##/###, đánh số 1./1.1)…\n\nH1: Tiêu đề chính của bài\nSapo: Tóm tắt mở bài (nếu có)\nH2: Mục 1 (200 từ)\n- Ý chính cần nêu\nH2: Mục 2\nH3: Mục con 2.1"}
              />
            ) : (
              <div className="flex min-h-[220px] flex-col gap-3 rounded-lg border border-line bg-raised/30 p-4">
                {!hasOutline || !preview ? (
                  <p className="m-auto text-sm text-muted">
                    Chưa có dàn ý nào để xem trước. Chuyển sang tab <strong>Nhập</strong> để dán dàn ý của bạn.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
                      <div className="min-w-0">
                        <span className="mr-2 rounded bg-accent/10 px-1.5 py-0.5 text-xs font-semibold text-accent">H1</span>
                        <span className="font-semibold text-text">{preview.h1}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        <span className="rounded bg-surface px-2 py-0.5 text-text tabular-nums">{h2Count} H2</span>
                        {h3Count > 0 && <span className="rounded bg-surface px-2 py-0.5 text-text tabular-nums">{h3Count} H3</span>}
                        {preview.faq.length > 0 && (
                          <span className="rounded bg-surface px-2 py-0.5 text-text tabular-nums">{preview.faq.length} FAQ</span>
                        )}
                        <span className="rounded bg-surface px-2 py-0.5 text-muted tabular-nums">
                          ~{preview.estimatedWords.toLocaleString("vi-VN")} từ
                        </span>
                      </div>
                    </div>

                    <ol className="flex max-h-[300px] flex-col gap-2 overflow-y-auto pr-1 text-sm">
                      {preview.sections.map((sec, idx) => (
                        <li key={idx} className={sec.level === 3 ? "pl-6" : ""}>
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="min-w-0 text-text">
                              <span className="mr-1.5 text-xs font-semibold text-muted">H{sec.level}</span>
                              <span className={sec.level === 2 ? "font-medium" : ""}>{sec.heading}</span>
                            </span>
                            <span className="shrink-0 text-xs text-muted tabular-nums">{sec.targetWords} từ</span>
                          </div>
                          {sec.mustCover.length > 0 && (
                            <ul className="mt-1 flex flex-col gap-0.5 pl-6 text-xs text-muted">
                              {sec.mustCover.map((idea, j) => (
                                <li key={j} className="list-disc">
                                  {idea}
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ol>

                    {preview.faq.length > 0 && (
                      <div className="border-t border-line pt-2 text-xs text-muted">
                        <span className="font-medium text-text">Câu hỏi thường gặp ({preview.faq.length}): </span>
                        {preview.faq.join(" · ")}
                      </div>
                    )}

                    {preview.briefNoteTitles.length > 0 && (
                      <p className="rounded-lg bg-ok/8 px-3 py-2 text-xs text-ok">
                        Đã tự tách phần ghi chú SEO ({preview.briefNoteTitles.join(", ")}) làm chỉ dẫn cho AI, không tạo thành tiêu đề H2 trong bài.
                      </p>
                    )}
                  </>
                )}
              </div>
            )}

            <details className="rounded-lg border border-line bg-raised/40 px-3 py-2 text-xs">
              <summary className="cursor-pointer font-medium text-text">
                Tùy chỉnh Title SEO, Meta, Slug (tùy chọn)
              </summary>
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Title SEO
                  <input
                    className={field}
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="Để trống tự lấy theo H1"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Slug đường dẫn
                  <input
                    className={field}
                    value={customSlug}
                    onChange={(e) => setCustomSlug(e.target.value)}
                    placeholder="VD: hop-carton-3-lop"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Meta description
                  <input
                    className={field}
                    value={customMeta}
                    onChange={(e) => setCustomMeta(e.target.value)}
                    placeholder="Để trống tự tạo theo từ khóa chính"
                  />
                </label>
              </div>
            </details>
          </div>
        )}

        {materialTab === "prompt" && (
          <textarea
            aria-label="Dán Prompt đã chuẩn bị sẵn"
            className={`${field} text-sm leading-relaxed`}
            rows={10}
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder={"Dán nguyên đoạn Prompt bạn đã chuẩn bị sẵn (kể cả Prompt đã chứa sẵn dàn ý, từ khóa, yêu cầu giọng văn bên trong).\n\nHệ thống tự động kết hợp Prompt của bạn với bộ quy tắc an toàn dữ liệu của Hupuna. Nếu Prompt đã có sẵn bố cục bài viết, bạn không cần dán lại ở tab Dàn ý / Outline."}
          />
        )}

        {materialTab === "research" && (
          <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              Tài liệu, số liệu hoặc ghi chú tự tìm bên ngoài
              <textarea
                className={`${field} text-sm`}
                rows={7}
                value={customResearch}
                onChange={(e) => setCustomResearch(e.target.value)}
                placeholder="Dán thông số kỹ thuật, bảng dữ liệu, ý chính tìm được. AI sẽ bám sát dữ kiện này và không báo thiếu nguồn."
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              Link tham khảo ngoài (tối đa 5, mỗi dòng 1 URL)
              <textarea
                className={`${field} text-sm`}
                rows={7}
                value={refUrlsText}
                onChange={(e) => setRefUrlsText(e.target.value)}
                placeholder={"https://example.com/bai-1\nhttps://example.com/bai-2"}
              />
            </label>
          </div>
        )}
      </div>

      {/* 3. Always-visible Hupuna facts */}
      <label className="flex flex-col gap-1 border-t border-line pt-3 text-xs font-medium text-muted">
        Thông tin riêng Hupuna cho bài này (giá, quy cách, chính sách, đơn hàng thực tế…)
        <textarea
          className={`${field} text-sm`}
          rows={2}
          value={facts}
          onChange={(e) => setFacts(e.target.value)}
          placeholder="VD: Hàng có sẵn tại kho Hà Nội & TP.HCM, nhận in logo từ 500 hộp, giao nhanh trong ngày…"
        />
      </label>

      {error && <Problem message={error} />}

      {/* 4. Clean bottom action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className={`rounded px-2 py-0.5 ${hasOutline ? "bg-ok/10 text-ok" : "bg-raised text-muted"}`}>
            {hasOutline ? `Outline: ${h2Count} H2${h3Count ? ` · ${h3Count} H3` : ""}` : "Outline: AI tự lập"}
          </span>
          <span className={`rounded px-2 py-0.5 ${hasPrompt ? "bg-ok/10 text-ok" : "bg-raised text-muted"}`}>
            {hasPrompt ? "Có Prompt sẵn" : "Prompt mặc định"}
          </span>
          {hasResearch && (
            <span className="rounded bg-ok/10 px-2 py-0.5 text-ok">
              Tài liệu ngoài{refUrls.length ? ` (${refUrls.length} link)` : ""}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={button}
            disabled={submitting !== null}
            onClick={() => void handleSubmit(false)}
          >
            {submitting === "outline"
              ? "Đang xử lý…"
              : hasOutline
                ? "Lưu dàn ý để chỉnh thêm"
                : "Chỉ lập dàn ý trước"}
          </button>
          <button
            type="button"
            className={primary}
            disabled={submitting !== null}
            onClick={() => void handleSubmit(true)}
          >
            {submitting === "write"
              ? "Đang tạo và bắt đầu viết…"
              : hasOutline
                ? "Viết bài theo dàn ý"
                : hasPrompt
                  ? "Viết bài theo Prompt"
                  : "Lập dàn ý & viết bài ngay"}
          </button>
        </div>
      </div>
    </section>
  );
}
