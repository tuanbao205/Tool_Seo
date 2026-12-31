"use client"; // Guided 3-step (or 1-pass All-in-One) ChatGPT research -> competitor -> outline wizard.

import {
  buildChatGptAllInOnePrompt,
  buildChatGptStep1KeywordPrompt,
  buildChatGptStep2CompetitorPrompt,
  buildChatGptStep3OutlinePrompt,
  ContentSourcePageSchema,
  ContentSourceSchema,
  countSourceWords,
  extractLatestAssistantTurn,
  extractSecondaryFromKeywordResearch,
  ImportContentSourceResponseSchema,
  isLikelyUnansweredPrompt,
  splitChatGptAllInOneResponse,
  type ContentSource,
} from "@seo/shared";
import { useMemo, useState } from "react";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { button, field, primary, Problem } from "../../_components/ui";
import { previewOutlineText } from "../_utils/outline-preview";

type WizardMode = "three_step" | "all_in_one";
type StepId = 1 | 2 | 3;

export type ChatGptPipelineState = {
  keywordResearch: string;
  competitorResearch: string;
  outlineText: string;
};

type Props = {
  focusKeyword: string;
  secondaryKeywords: string[];
  pageType: "blog" | "product";
  targetSiteName?: string;
  targetWords: number;
  notes: string;
  value: ChatGptPipelineState;
  onChange: (next: ChatGptPipelineState) => void;
  onSourceSaved: (source: ContentSource) => void;
  onSecondaryDetected: (keywords: string[]) => void;
};

const MAX_URL_PROMPT_CHARS = 1800;

export function ChatGptResearchWizard({
  focusKeyword,
  secondaryKeywords,
  pageType,
  targetSiteName,
  targetWords,
  notes,
  value,
  onChange,
  onSourceSaved,
  onSecondaryDetected,
}: Props) {
  const [mode, setMode] = useState<WizardMode>("three_step");
  const [step, setStep] = useState<StepId>(1);
  const [showPrompt, setShowPrompt] = useState(false);
  const [busy, setBusy] = useState<"clipboard" | "extension" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ctx = useMemo(
    () => ({ keyword: focusKeyword, secondaryKeywords, pageType, targetSiteName, targetWords, notes }),
    [focusKeyword, secondaryKeywords, pageType, targetSiteName, targetWords, notes],
  );

  const activePrompt = useMemo(() => {
    if (mode === "all_in_one") return buildChatGptAllInOnePrompt(ctx);
    if (step === 1) return buildChatGptStep1KeywordPrompt(ctx);
    if (step === 2) return buildChatGptStep2CompetitorPrompt(ctx, value.keywordResearch);
    return buildChatGptStep3OutlinePrompt(ctx, value.keywordResearch, value.competitorResearch);
  }, [mode, step, ctx, value.keywordResearch, value.competitorResearch]);

  const outlinePreview = useMemo(
    () => (value.outlineText.trim() ? previewOutlineText(value.outlineText, focusKeyword, targetWords) : null),
    [value.outlineText, focusKeyword, targetWords],
  );

  async function persistSource(title: string, content: string, tag: string) {
    try {
      const kwTag = focusKeyword.trim().toLowerCase().slice(0, 40);
      const res = await callBe(ImportContentSourceResponseSchema, "content-sources/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title,
          sourceType: "chatgpt",
          content,
          contentFormat: "markdown",
          tags: kwTag ? [tag, kwTag] : [tag],
          allowDuplicate: true,
        }),
      });
      onSourceSaved(res.item);
    } catch {
      // Non-blocking: user keeps the imported text inside the wizard even if archive fails.
    }
  }

  async function handleOpenChatGpt() {
    if (!focusKeyword.trim()) {
      setError("Hãy nhập Từ khóa chính ở trên trước khi mở ChatGPT.");
      return;
    }
    setError(null);
    if (activePrompt.length <= MAX_URL_PROMPT_CHARS) {
      window.open(`https://chatgpt.com/?q=${encodeURIComponent(activePrompt)}`, "_blank", "noopener,noreferrer");
      setNotice("Đã mở ChatGPT điền sẵn câu hỏi. Đợi ChatGPT trả lời xong → bấm nút Copy (📋) dưới câu trả lời → quay lại đây bấm Dán.");
    } else {
      try {
        await navigator.clipboard?.writeText(activePrompt);
      } catch {
        // Clipboard may be blocked; user can still copy from "Xem Prompt sẽ gửi".
      }
      window.open("https://chatgpt.com/", "_blank", "noopener,noreferrer");
      setNotice("Prompt dài kèm ngữ cảnh bước trước đã sao chép vào Clipboard: bấm Ctrl+V rồi Enter trên ChatGPT → xong hãy bấm Copy (📋) câu trả lời của ChatGPT rồi quay lại đây.");
    }
  }

  async function applyPulledText(raw: string, savedSource: ContentSource | null, fromLabel: string) {
    const clean = extractLatestAssistantTurn(raw);
    if (!clean) throw new Error("Nội dung nhận được đang trống.");
    if (isLikelyUnansweredPrompt(raw, activePrompt)) {
      throw new Error(
        "Nội dung vừa dán vẫn là Prompt gửi đi (chưa phải câu trả lời của ChatGPT). Hãy sang tab ChatGPT, đợi trả lời xong rồi bấm nút Copy (📋) ở cuối câu trả lời của ChatGPT, sau đó quay lại bấm Dán.",
      );
    }
    const kwLabel = focusKeyword.trim() || "Chủ đề mới";

    if (mode === "all_in_one") {
      const split = splitChatGptAllInOneResponse(clean);
      onChange({
        keywordResearch: split.keywordResearch || value.keywordResearch,
        competitorResearch: split.competitorResearch || value.competitorResearch,
        outlineText: split.outlineText || value.outlineText,
      });
      const extracted = extractSecondaryFromKeywordResearch(split.keywordResearch);
      if (extracted.length > 0) onSecondaryDetected(extracted);
      if (savedSource) onSourceSaved(savedSource);
      else await persistSource(`ChatGPT All-in-One: ${kwLabel}`, clean, "all-in-one");
      setNotice(`Đã tự tách ${split.detectedSections} phần từ ${fromLabel} (Từ khóa + Đối thủ + Outline) và lưu vào kho.`);
      return;
    }

    if (step === 1) {
      onChange({ ...value, keywordResearch: clean });
      const extracted = extractSecondaryFromKeywordResearch(clean);
      if (extracted.length > 0) onSecondaryDetected(extracted);
      if (savedSource) onSourceSaved(savedSource);
      else await persistSource(`B1 Từ khóa: ${kwLabel}`, clean, "nghien-cuu-tu-khoa");
      setNotice(`Đã nạp Bước 1 (Từ khóa) từ ${fromLabel}. Chuyển sang Bước 2 để phân tích đối thủ.`);
      return;
    }

    if (step === 2) {
      onChange({ ...value, competitorResearch: clean });
      if (savedSource) onSourceSaved(savedSource);
      else await persistSource(`B2 Đối thủ: ${kwLabel}`, clean, "nghien-cuu-doi-thu");
      setNotice(`Đã nạp Bước 2 (Đối thủ) từ ${fromLabel}. Chuyển sang Bước 3 để lên Outline.`);
      return;
    }

    onChange({ ...value, outlineText: clean });
    if (savedSource) onSourceSaved(savedSource);
    else await persistSource(`B3 Outline: ${kwLabel}`, clean, "outline-chatgpt");
    setNotice(`Đã nạp Bước 3 (Outline chuẩn SEO) từ ${fromLabel}. Kiểm tra dàn ý bên dưới rồi bấm Viết bài bằng Claude!`);
  }

  async function handlePull(kind: "clipboard" | "extension") {
    setBusy(kind);
    setError(null);
    setNotice(null);
    try {
      if (kind === "clipboard") {
        if (!navigator.clipboard?.readText) {
          throw new Error("Trình duyệt chặn đọc Clipboard tự động — hãy dán (Ctrl+V) trực tiếp vào ô bên dưới.");
        }
        const text = await navigator.clipboard.readText();
        if (!text.trim()) throw new Error("Clipboard đang trống. Hãy bấm Copy câu trả lời trên ChatGPT trước.");
        await applyPulledText(text, null, "Clipboard");
      } else {
        const page = await callBe(ContentSourcePageSchema, "content-sources?limit=1&offset=0");
        const latest = page.items[0];
        if (!latest) throw new Error("Kho nguồn chưa có mục nào. Hãy bấm Đồng bộ trên Chrome Extension trước.");
        const full = await callBe(ContentSourceSchema, `content-sources/${encodeURIComponent(latest.id)}`);
        await applyPulledText(full.content, full, `Extension ("${full.title}")`);
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  const stepMeta: Array<{ id: StepId; title: string; done: boolean }> = [
    { id: 1, title: "1. Nghiên cứu từ khóa", done: Boolean(value.keywordResearch.trim()) },
    { id: 2, title: "2. Nghiên cứu đối thủ", done: Boolean(value.competitorResearch.trim()) },
    { id: 3, title: "3. Lên Outline chuẩn SEO", done: Boolean(value.outlineText.trim()) },
  ];
  const currentFieldValue =
    step === 1 ? value.keywordResearch : step === 2 ? value.competitorResearch : value.outlineText;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-raised/35 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold text-text">Quy trình nghiên cứu & lên dàn ý bằng ChatGPT (0 đồng)</span>
          <span className="text-xs text-muted">
            Bước sau tự kế thừa ngữ cảnh bước trước, hoặc chọn 1 lượt gộp nhanh rồi đẩy thẳng Outline + nguồn vào Claude viết bài.
          </span>
        </div>
        <div className="segmented" role="group" aria-label="Chế độ quy trình ChatGPT">
          <button type="button" aria-pressed={mode === "three_step"} onClick={() => setMode("three_step")}>
            3 bước chuyên sâu
          </button>
          <button type="button" aria-pressed={mode === "all_in_one"} onClick={() => setMode("all_in_one")}>
            1 lượt gộp nhanh
          </button>
        </div>
      </div>

      {mode === "three_step" && (
        <div className="grid gap-2 sm:grid-cols-3">
          {stepMeta.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setStep(item.id);
                setError(null);
                setNotice(null);
              }}
              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                step === item.id
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-line bg-surface text-text hover:bg-raised/60"
              }`}
            >
              <span>{item.title}</span>
              {item.done && <span className="rounded-full bg-ok/15 px-1.5 py-0.5 text-xs text-ok">✓</span>}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={`${primary} btn-sm`} onClick={() => void handleOpenChatGpt()}>
            {mode === "all_in_one" ? "Mở ChatGPT (Prompt gộp 3 bước) ↗" : `Mở ChatGPT (Prompt Bước ${step}) ↗`}
          </button>
          <button type="button" className={`${button} btn-sm`} disabled={busy !== null} onClick={() => void handlePull("clipboard")}>
            {busy === "clipboard" ? "Đang dán…" : mode === "all_in_one" ? "Dán & Tự tách 3 phần" : `Dán kết quả Bước ${step}`}
          </button>
          <button type="button" className={`${button} btn-sm`} disabled={busy !== null} onClick={() => void handlePull("extension")}>
            {busy === "extension" ? "Đang nạp…" : "Nạp mới nhất từ Extension"}
          </button>
        </div>
        <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => setShowPrompt((p) => !p)}>
          {showPrompt ? "Ẩn Prompt gửi ChatGPT" : "Xem Prompt sẽ gửi"}
        </button>
      </div>

      {showPrompt && <textarea rows={6} readOnly className={`${field} bg-surface font-mono text-xs text-muted`} value={activePrompt} />}
      {notice && <p role="status" className="rounded-lg bg-ok/10 px-3 py-2 text-xs text-ok">{notice}</p>}
      {error && <Problem message={error} />}

      {mode === "three_step" ? (
        <label className="flex flex-col gap-1 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium text-text">
              {step === 1 ? "Kết quả Bước 1: Nghiên cứu từ khóa" : step === 2 ? "Kết quả Bước 2: Nghiên cứu đối thủ & Content Gap" : "Kết quả Bước 3: Dàn ý chuẩn SEO (Outline)"}
            </span>
            <span className="text-xs tabular-nums text-muted">{countSourceWords(currentFieldValue)} từ</span>
          </div>
          <textarea
            rows={step === 3 ? 9 : 7}
            className={`${field} bg-surface font-mono text-xs`}
            value={currentFieldValue}
            onChange={(e) => {
              const nextVal = e.target.value;
              if (step === 1) onChange({ ...value, keywordResearch: nextVal });
              else if (step === 2) onChange({ ...value, competitorResearch: nextVal });
              else onChange({ ...value, outlineText: nextVal });
            }}
            placeholder={
              step === 3
                ? "Dán dàn ý H1 / H2 / H3 từ ChatGPT vào đây — hệ thống sẽ tự nhận cấu trúc và giao cho Claude viết bài…"
                : "Dán kết quả từ ChatGPT vào đây (hoặc bấm nút Dán / Nạp từ Extension ở trên)…"
            }
          />
        </label>
      ) : (
        <div className="grid gap-3 lg:grid-cols-3">
          {([
            ["keywordResearch", "1. Nghiên cứu từ khóa", "Tự điền sau khi tách Phần 1…"],
            ["competitorResearch", "2. Nghiên cứu đối thủ", "Tự điền sau khi tách Phần 2…"],
            ["outlineText", "3. Outline chuẩn SEO", "Tự điền sau khi tách Phần 3…"],
          ] as const).map(([key, label, placeholder]) => (
            <label key={key} className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-text">
                {label} ({countSourceWords(value[key])} từ)
              </span>
              <textarea
                rows={6}
                className={`${field} bg-surface font-mono text-xs`}
                value={value[key]}
                onChange={(e) => onChange({ ...value, [key]: e.target.value })}
                placeholder={placeholder}
              />
            </label>
          ))}
        </div>
      )}

      {outlinePreview && outlinePreview.sections.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ok">
              ✓ Đã nhận diện Outline: {outlinePreview.sections.length} mục (~{outlinePreview.estimatedWords} từ)
              {outlinePreview.faq.length > 0 ? ` · ${outlinePreview.faq.length} FAQ` : ""}
            </span>
          </div>
          <div className="flex flex-col gap-0.5 rounded-lg bg-raised/40 px-2.5 py-2 text-muted">
            {outlinePreview.title && (
              <div><strong className="text-text">Title SEO:</strong> {outlinePreview.title}</div>
            )}
            {outlinePreview.meta && (
              <div><strong className="text-text">Meta:</strong> {outlinePreview.meta}</div>
            )}
            {outlinePreview.h1 && (
              <div><strong className="text-text">H1:</strong> {outlinePreview.h1}</div>
            )}
          </div>
          <ul className="flex flex-col gap-0.5 pl-1 text-muted">
            {outlinePreview.sections.slice(0, 8).map((sec, idx) => (
              <li key={`${sec.heading}-${idx}`} className={sec.level === 3 ? "pl-4" : "font-medium text-text"}>
                {sec.level === 2 ? "H2: " : "H3: "}
                {sec.heading}
              </li>
            ))}
            {outlinePreview.sections.length > 8 && <li className="text-muted">…và {outlinePreview.sections.length - 8} mục nữa</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
