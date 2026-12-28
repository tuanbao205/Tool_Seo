"use client"; // Guided workflow to write an SEO article using any combination of ready-made outline, custom prompt, and external research.

import { ProductGroupSchema, type Intent } from "@seo/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { z } from "zod";
import { callBe, errorMessage } from "@/lib/be-client";
import { TemplatesSchema } from "@/lib/templates";
import { useList } from "@/lib/use-load";
import { SlidingTabs } from "../../_components/sliding-tabs";
import { button, Card, field, primary, Problem } from "../../_components/ui";
import { previewOutlineText } from "../_utils/outline-preview";
import { ModelPicker, readStoredAiModel } from "./model-picker";

const GroupsSchema = ProductGroupSchema.array();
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

function parseLines(raw: string): string[] {
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function FromOutlineForm() {
  const router = useRouter();
  const groups = useList(GroupsSchema, "catalog/groups");
  const templates = useList(TemplatesSchema, "writing/templates");

  const [focusKeyword, setFocusKeyword] = useState("");
  const [secondaryText, setSecondaryText] = useState("");
  const [pageType, setPageType] = useState<"blog" | "product">("blog");
  const [intent, setIntent] = useState<Intent>("informational");
  const [groupId, setGroupId] = useState<number>(0);
  const [targetWords, setTargetWords] = useState(1400);

  const [materialTab, setMaterialTab] = useState<MaterialTab>("outline");

  const [outlineText, setOutlineText] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [customMeta, setCustomMeta] = useState("");
  const [customSlug, setCustomSlug] = useState("");

  const [presetId, setPresetId] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [customPromptMode, setCustomPromptMode] = useState<"blend" | "strict">("blend");

  const [customResearch, setCustomResearch] = useState("");
  const [refUrlsText, setRefUrlsText] = useState("");
  const [facts, setFacts] = useState("");

  const [writeMode, setWriteMode] = useState<"sections" | "single_pass">("sections");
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

  function applyPromptPreset(nextId: string) {
    setPresetId(nextId);
    const chosen = templates.data?.prompts.find((p) => p.id === nextId);
    if (!chosen) return;
    setCustomPrompt(chosen.body);
    setCustomPromptMode(chosen.mode);
  }

  async function handleSubmit(writeNow: boolean) {
    if (!focusKeyword.trim()) {
      setError("Hãy nhập từ khóa chính của bài viết.");
      return;
    }
    if (!hasOutline && !hasPrompt && !hasResearch) {
      setError("Hãy nhập ít nhất một trong ba mục: Dàn ý, Prompt riêng hoặc Tài liệu tìm ngoài.");
      return;
    }

    setSubmitting(writeNow ? "write" : "outline");
    setError(null);
    try {
      const modelSelection = readStoredAiModel();
      const res = await callBe(FromOutlineResSchema, "writing/articles/from-outline", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          focusKeyword: focusKeyword.trim(),
          secondaryKeywords: parseLines(secondaryText).slice(0, 30),
          pageType,
          intent,
          intents: [intent],
          groupId,
          outlineText: outlineText.trim(),
          title: customTitle.trim(),
          meta: customMeta.trim(),
          slug: customSlug.trim(),
          customPrompt: customPrompt.trim(),
          customPromptMode,
          customResearch: customResearch.trim(),
          referenceUrls: refUrls,
          facts: facts.trim(),
          style: { targetWords, allowH3: hasOutline ? h3Count > 0 : true },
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

  const promptPresets = templates.data?.prompts ?? [];

  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.9fr)] lg:items-start">
      {/* Left column: Compact 2-card input */}
      <div className="flex min-w-0 flex-col gap-5">
        <Card title="1. Thông tin bài viết">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">
              Từ khóa chính
              <input
                className={field}
                value={focusKeyword}
                onChange={(e) => setFocusKeyword(e.target.value)}
                placeholder="VD: hộp carton 3 lớp"
                required
              />
            </label>

            <label className="flex flex-col gap-1 text-sm">
              Loại trang
              <select
                className={field}
                value={pageType}
                onChange={(e) => {
                  const next = e.target.value as "blog" | "product";
                  setPageType(next);
                  setIntent(next === "product" ? "commercial" : "informational");
                }}
              >
                <option value="blog">Bài blog / Kiến thức</option>
                <option value="product">Trang sản phẩm / Danh mục</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-sm">
              Ý định tìm kiếm
              <select
                className={field}
                value={intent}
                onChange={(e) => setIntent(e.target.value as Intent)}
              >
                <option value="informational">Tìm hiểu kiến thức</option>
                <option value="commercial">So sánh / cân nhắc mua</option>
                <option value="transactional">Mua hàng / báo giá</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-sm">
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

            <label className="flex flex-col gap-1 text-sm">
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

            <label className="flex flex-col gap-1 text-sm sm:col-span-2">
              Từ khóa phụ (tùy chọn, mỗi dòng 1 từ)
              <textarea
                className={field}
                rows={2}
                value={secondaryText}
                onChange={(e) => setSecondaryText(e.target.value)}
                placeholder={"kinh nghiệm chọn hộp carton 3 lớp\ncác loại sóng carton 3 lớp"}
              />
            </label>
          </div>
        </Card>

        <Card title="2. Đầu vào viết bài">
          <div className="flex flex-col gap-3">
            <SlidingTabs
              className="w-full"
              label="Chọn đầu vào bạn đã chuẩn bị"
              value={materialTab}
              onChange={setMaterialTab}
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
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                  <span>Hỗ trợ:</span>
                  <span className="rounded bg-raised px-1.5 py-0.5 font-mono text-text">H1 / H2 / H3</span>
                  <span className="rounded bg-raised px-1.5 py-0.5 font-mono text-text">## / ###</span>
                  <span className="rounded bg-raised px-1.5 py-0.5 font-mono text-text">1. / 1.1</span>
                </div>
                <div className="flex items-center gap-2">
                  {outlineText.trim() && (
                    <button
                      type="button"
                      className={`${button} btn-sm text-danger`}
                      onClick={() => setOutlineText("")}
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
                </div>
              </div>

              <textarea
                className={`${field} text-sm leading-relaxed`}
                rows={11}
                value={outlineText}
                onChange={(e) => setOutlineText(e.target.value)}
                placeholder={"Dán trực tiếp Dàn ý / Outline từ ChatGPT, Claude hoặc Google Docs…\n\nH1: Tiêu đề chính của bài\nSapo: Tóm tắt mở bài (nếu có)\nH2: Mục 1 (200 từ)\n- Ý chính cần nêu\nH2: Mục 2\nH3: Mục con 2.1\n\n(Để trống nếu bạn muốn AI tự lập dàn ý theo Prompt & Tài liệu ngoài)"}
              />

              <details className="rounded-lg border border-line bg-raised/40 px-3 py-2.5 text-sm">
                <summary className="cursor-pointer font-medium text-text">
                  Tùy chỉnh Title SEO, Meta, Slug (tùy chọn)
                </summary>
                <div className="mt-3 grid gap-3">
                  <label className="flex flex-col gap-1 text-xs text-muted">
                    Title SEO
                    <input
                      className={field}
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="Để trống sẽ lấy theo Title: trong outline hoặc H1"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-muted">
                    Meta description
                    <textarea
                      className={field}
                      rows={2}
                      value={customMeta}
                      onChange={(e) => setCustomMeta(e.target.value)}
                      placeholder="Để trống sẽ tự tạo mô tả ngắn theo từ khóa chính"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-muted">
                    Slug đường dẫn
                    <input
                      className={field}
                      value={customSlug}
                      onChange={(e) => setCustomSlug(e.target.value)}
                      placeholder="VD: kinh-nghiem-chon-hop-carton-3-lop"
                    />
                  </label>
                </div>
              </details>
            </div>
          )}

          {materialTab === "prompt" && (
            <div className="flex flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-sm">
                  <span className="flex items-center justify-between gap-2">
                    <span>Chọn Prompt mẫu</span>
                    <Link href="/templates?tab=prompts" className="text-link text-xs font-normal">
                      Quản lý Prompt
                    </Link>
                  </span>
                  <select
                    className={field}
                    value={presetId}
                    onChange={(e) => applyPromptPreset(e.target.value)}
                  >
                    <option value="">Tự nhập Prompt riêng</option>
                    {promptPresets.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-sm">
                  Mức độ áp dụng
                  <select
                    className={field}
                    value={customPromptMode}
                    onChange={(e) => setCustomPromptMode(e.target.value as "blend" | "strict")}
                  >
                    <option value="blend">Kết hợp chuẩn Hupuna</option>
                    <option value="strict">Bám sát Prompt riêng</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center justify-between gap-2">
                  <span>Dán Prompt đã chuẩn bị sẵn</span>
                  {customPrompt.trim() && (
                    <button
                      type="button"
                      className="text-xs font-normal text-muted hover:text-danger"
                      onClick={() => {
                        setCustomPrompt("");
                        setPresetId("");
                      }}
                    >
                      Xóa Prompt
                    </button>
                  )}
                </span>
                <textarea
                  className={`${field} text-sm leading-relaxed`}
                  rows={10}
                  value={customPrompt}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCustomPrompt(next);
                    if (next.trim() && !hasOutline) setWriteMode("single_pass");
                  }}
                  placeholder={"Dán nguyên đoạn Prompt bạn đã chuẩn bị sẵn từ ChatGPT / Claude (kể cả Prompt đã chứa sẵn dàn ý, từ khóa, yêu cầu giọng văn bên trong).\n\nNếu Prompt đã có sẵn bố cục bài viết, bạn không cần dán lại ở tab Dàn ý / Outline — chọn chế độ 'Chạy thẳng theo Prompt (1 lượt)' ở cột phải là viết luôn."}
                />
              </label>
            </div>
          )}

          {materialTab === "research" && (
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm">
                Tài liệu, số liệu hoặc ghi chú bạn đã tìm sẵn bên ngoài
                <textarea
                  className={field}
                  rows={6}
                  value={customResearch}
                  onChange={(e) => setCustomResearch(e.target.value)}
                  placeholder="Dán thông số kỹ thuật, bảng dữ liệu, ý chính từ tài liệu bạn tìm được. AI sẽ bám sát dữ kiện này và không bị cảnh báo thiếu nguồn."
                />
              </label>

              <label className="flex flex-col gap-1 text-sm">
                Link trang tham khảo ngoài để tool tự đọc (tối đa 5 link, mỗi dòng 1 URL)
                <textarea
                  className={field}
                  rows={3}
                  value={refUrlsText}
                  onChange={(e) => setRefUrlsText(e.target.value)}
                  placeholder={"https://example.com/bai-tham-khao-1\nhttps://example.com/bai-tham-khao-2"}
                />
              </label>

              <label className="flex flex-col gap-1 text-sm">
                Thông tin riêng của Hupuna cho bài này (tùy chọn)
                <textarea
                  className={field}
                  rows={2}
                  value={facts}
                  onChange={(e) => setFacts(e.target.value)}
                  placeholder="VD: Nhận in từ 500 hộp, giao nhanh nội thành Hà Nội & TP.HCM"
                />
              </label>
            </div>
          )}
          </div>
        </Card>
      </div>

      {/* Right column: Live status summary + outline preview + run panel */}
      <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6">
        <Card title="Tóm tắt đầu vào & Outline">
          <div className="flex flex-col gap-2 rounded-lg bg-raised/60 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Dàn ý / Outline</span>
              <span className={hasOutline ? "font-medium text-ok" : "text-muted"}>
                {hasOutline ? `${h2Count} H2${h3Count ? ` · ${h3Count} H3` : ""} (bỏ qua bước AI lập)` : "Chưa nhập · AI sẽ tự lập"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Prompt có sẵn</span>
              <span className={hasPrompt ? "font-medium text-ok" : "text-muted"}>
                {hasPrompt
                  ? customPromptMode === "strict"
                    ? "Bám sát Prompt riêng"
                    : "Kết hợp chuẩn Hupuna"
                  : "Dùng chuẩn mặc định Hupuna"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Tài liệu ngoài</span>
              <span className={hasResearch ? "font-medium text-ok" : "text-muted"}>
                {hasResearch
                  ? [customResearch.trim() ? "Có ghi chú" : "", refUrls.length ? `${refUrls.length} link` : ""].filter(Boolean).join(" · ")
                  : "Không có"}
              </span>
            </div>
          </div>

          {hasOutline && preview ? (
            <div className="flex flex-col gap-2.5">
              {preview.h1 && (
                <div className="rounded-lg border border-line bg-surface p-2.5 text-sm">
                  <span className="mr-1.5 text-xs font-semibold text-accent">H1</span>
                  <span className="font-semibold text-text">{preview.h1}</span>
                </div>
              )}

              <ol className="flex max-h-[320px] flex-col gap-1.5 overflow-y-auto pr-1 text-sm">
                {preview.sections.map((sec, idx) => (
                  <li key={idx} className={sec.level === 3 ? "pl-5" : ""}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 text-text">
                        <span className="mr-1.5 text-xs font-semibold text-muted">H{sec.level}</span>
                        <span className={sec.level === 2 ? "font-medium" : ""}>{sec.heading}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted tabular-nums">{sec.targetWords}t</span>
                    </div>
                    {sec.mustCover.length > 0 && (
                      <ul className="mt-0.5 flex flex-col gap-0.5 pl-6 text-xs text-muted">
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
                <p className="border-t border-line pt-2 text-xs text-muted">
                  Kèm {preview.faq.length} câu hỏi thường gặp · Dự kiến ~{preview.estimatedWords.toLocaleString("vi-VN")} từ
                </p>
              )}

              {preview.briefNoteTitles.length > 0 && (
                <p className="rounded-lg bg-ok/8 px-2.5 py-2 text-xs text-ok">
                  Đã tự tách phần ghi chú SEO ({preview.briefNoteTitles.join(", ")}) làm chỉ dẫn cho AI, không tạo thành tiêu đề H2 trong bài.
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted">
              {hasPrompt && writeMode === "single_pass"
                ? "AI sẽ chạy thẳng toàn bộ Prompt bạn đã dán trong 1 lượt để tạo bài hoàn chỉnh, sau đó tự tách H1/H2/H3 vào trình soạn thảo để gắn ảnh, kiểm tra Rank Math và đẩy WordPress."
                : hasPrompt || hasResearch
                  ? "Bạn chưa dán dàn ý riêng — AI sẽ tự lập dàn ý dựa trên Prompt và Tài liệu bạn cung cấp, rồi viết từng mục."
                  : "Chọn tab Dàn ý / Outline, Prompt có sẵn hoặc Tài liệu ngoài ở khung bên trái. Có sẵn phần nào thì điền phần đó."}
            </p>
          )}
        </Card>

        <Card title="Cách viết & Model AI">
          <div className="flex flex-col gap-2 text-sm">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-surface p-2.5">
              <input
                type="radio"
                name="writeMode"
                className="mt-0.5"
                checked={writeMode === "sections"}
                onChange={() => setWriteMode("sections")}
              />
              <span className="flex flex-col gap-0.5">
                <span className="font-medium text-text">Viết từng mục theo dàn ý (khuyên dùng)</span>
                <span className="text-xs text-muted">
                  Giữ đúng các mục H2/H3, đủ số từ mục tiêu, dễ sửa từng mục và ổn định cho bài dài.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-surface p-2.5">
              <input
                type="radio"
                name="writeMode"
                className="mt-0.5"
                checked={writeMode === "single_pass"}
                onChange={() => setWriteMode("single_pass")}
              />
              <span className="flex flex-col gap-0.5">
                <span className="font-medium text-text">Chạy thẳng theo Prompt (viết liền 1 lượt)</span>
                <span className="text-xs text-muted">
                  Chạy nguyên Prompt bạn đã chuẩn bị sẵn (không qua bước AI tự lập dàn ý lại), ra bài mạch lạc rồi tự đổ vào trình soạn thảo.
                </span>
              </span>
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
            <span className="text-xs text-muted">Model AI sử dụng</span>
            <ModelPicker compact disabled={submitting !== null} />
          </div>

          {error && <Problem message={error} />}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              className={`${primary} w-full`}
              disabled={submitting !== null}
              onClick={() => void handleSubmit(true)}
            >
              {submitting === "write"
                ? "Đang tạo và bắt đầu viết…"
                : hasOutline
                  ? "Tạo và viết bài ngay"
                  : hasPrompt && writeMode === "single_pass"
                    ? "Chạy Prompt và viết bài ngay"
                    : "Lập dàn ý & viết bài ngay"}
            </button>
            <button
              type="button"
              className={`${button} w-full`}
              disabled={submitting !== null}
              onClick={() => void handleSubmit(false)}
            >
              {submitting === "outline"
                ? "Đang xử lý…"
                : hasOutline
                  ? "Lưu dàn ý để chỉnh thêm trước"
                  : "Chỉ lập dàn ý trước để xem"}
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
