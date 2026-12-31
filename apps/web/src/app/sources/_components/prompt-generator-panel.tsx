"use client"; // Zero-cost Prompt Generator panel for copying structured SEO prompts to ChatGPT.

import {
  buildChatGptSeoPrompt,
  SEO_PROMPT_PRESETS,
  WpSiteSchema,
  type SeoPromptPreset,
} from "@seo/shared";
import { useMemo, useState } from "react";
import { useList } from "@/lib/hooks/use-load";
import { button, field, primary } from "../../_components/ui";

const SitesSchema = WpSiteSchema.array();

type Props = {
  onOpenImportWithTitle?: (title: string) => void;
};

export function PromptGeneratorPanel({ onOpenImportWithTitle }: Props) {
  const sites = useList(SitesSchema, "wordpress/sites");
  const [preset, setPreset] = useState<SeoPromptPreset>("research");
  const [keyword, setKeyword] = useState("");
  const [secondaryText, setSecondaryText] = useState("");
  const [pageType, setPageType] = useState<"blog" | "product">("blog");
  const [siteId, setSiteId] = useState("");
  const [targetWords, setTargetWords] = useState(1400);
  const [extraNotes, setExtraNotes] = useState("");
  const [copied, setCopied] = useState(false);

  const siteItems = sites.data ?? [];
  const selectedSite = siteItems.find((s) => s.id === siteId);

  const generatedPrompt = useMemo(() => {
    const secondaryKeywords = secondaryText
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return buildChatGptSeoPrompt({
      preset,
      keyword,
      secondaryKeywords,
      pageType,
      targetSiteName: selectedSite?.name,
      targetWords,
      extraNotes,
    });
  }, [preset, keyword, secondaryText, pageType, selectedSite?.name, targetWords, extraNotes]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard may be blocked in insecure context
    }
  }

  return (
    <section className="card flex flex-col gap-5" aria-label="Tạo Prompt cho ChatGPT">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold text-text">Tạo Prompt nghiên cứu cho ChatGPT (0 đồng)</h2>
        <p className="text-xs text-muted">
          Điền chủ đề và từ khóa SEO → sao chép Prompt mở ChatGPT bằng tài khoản của bạn → đưa kết quả về kho nguồn hoặc đồng bộ 1 click bằng Extension.
        </p>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {SEO_PROMPT_PRESETS.map((item) => {
          const active = preset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPreset(item.id)}
              className={`flex flex-col gap-1 rounded-xl border p-3 text-left transition-colors ${
                active
                  ? "border-accent bg-accent/8 text-text"
                  : "border-line bg-surface text-text hover:bg-raised/50"
              }`}
            >
              <span className="text-sm font-semibold">{item.label}</span>
              <span className="text-xs text-muted">{item.description}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          <span className="font-medium text-text">Từ khóa chính / Chủ đề</span>
          <input
            type="text"
            className={field}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="VD: hộp carton nắp gài ship COD"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Loại bài</span>
          <select
            className={field}
            value={pageType}
            onChange={(e) => setPageType(e.target.value as "blog" | "product")}
          >
            <option value="blog">Bài viết Blog</option>
            <option value="product">Trang Sản phẩm / Danh mục</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Website xuất bản</span>
          <select className={field} value={siteId} onChange={(e) => setSiteId(e.target.value)}>
            <option value="">Mặc định</option>
            {siteItems.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          <span className="font-medium text-text">Từ khóa phụ (ngăn cách bằng dấu phẩy)</span>
          <input
            type="text"
            className={field}
            value={secondaryText}
            onChange={(e) => setSecondaryText(e.target.value)}
            placeholder="hộp carton gói hàng, kích thước hộp nắp gài, giá hộp carton"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Mục tiêu số từ</span>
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

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-text">Yêu cầu bổ sung (không bắt buộc)</span>
        <input
          type="text"
          className={field}
          value={extraNotes}
          onChange={(e) => setExtraNotes(e.target.value)}
          placeholder="VD: Tập trung vào shop quần áo & mỹ phẩm, có bảng đối chiếu độ dày sóng E và B"
        />
      </label>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium text-text">Prompt đã tạo sẵn</span>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={primary} onClick={() => void handleCopy()}>
              {copied ? "Đã sao chép Prompt ✓" : "Sao chép Prompt"}
            </button>
            <a
              href="https://chatgpt.com/"
              target="_blank"
              rel="noopener noreferrer"
              className={button}
            >
              Mở ChatGPT ↗
            </a>
            {onOpenImportWithTitle && (
              <button
                type="button"
                className={button}
                onClick={() => onOpenImportWithTitle(keyword.trim() ? `Nghiên cứu ChatGPT: ${keyword.trim()}` : "")}
              >
                Dán kết quả về kho
              </button>
            )}
          </div>
        </div>

        <textarea
          rows={11}
          readOnly
          className={`${field} bg-raised/40 font-mono text-xs`}
          value={generatedPrompt}
        />
      </div>
    </section>
  );
}
