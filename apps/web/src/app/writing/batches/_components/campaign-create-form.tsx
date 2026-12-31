"use client";

import {
  ArticleManyResultSchema,
  CheckWpKeywordsResponseSchema,
  isWholeCatalog,
  ProductGroupSchema,
  SuggestSubKeywordsResponseSchema,
  WpCampaignSchema,
  WpSiteSchema,
  type WpCampaignIntent,
  type WpCampaignPageType,
  type WpCampaignSource,
  type WpCampaignTone,
  type WpPublishRecord,
  type WpSite,
} from "@seo/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { openMyClaude } from "@/lib/domain/my-claude";
import { jsonBody, useList } from "@/lib/hooks/use-load";
import { WP_ROLE_LABEL, WP_STATUS_META } from "@/lib/domain/wp-sites";
import { button, Card, field, primary, Problem } from "../../../_components/ui";
import { ModelPicker, readStoredAiModel } from "../../_components/model-picker";

const GroupsSchema = ProductGroupSchema.array();
const SiteListSchema = z.array(WpSiteSchema);
const MAX_ITEMS = 15;

type PlanRow = {
  id: string;
  selected: boolean;
  keyword: string;
  angle: string;
  pageType: WpCampaignPageType;
  intent: WpCampaignIntent;
  source: WpCampaignSource;
  targetSiteId: string | null;
};

const SOURCE_LABEL: Record<WpCampaignSource, string> = {
  google: "Google",
  ai: "AI",
  manual: "Nhập tay",
};

const TONE_OPTIONS: { value: WpCampaignTone; label: string }[] = [
  { value: "tu_van", label: "Tư vấn" },
  { value: "chuyen_gia", label: "Chuyên gia" },
  { value: "than_thien", label: "Thân thiện" },
  { value: "thuyet_phuc", label: "Thuyết phục" },
];

function makeRowId(): string {
  return `row_${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeKw(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function buildIndependentNote(row: PlanRow, site: WpSite | null): string {
  const parts: string[] = [];
  if (site?.role === "satellite") {
    parts.push(
      "Bài viết độc lập hoàn toàn cho website riêng; không nhắc đến tên miền hay chèn liên kết trỏ sang website khác trong hệ thống.",
    );
  } else {
    parts.push(
      "Bài viết độc lập hoàn toàn, không nhắc đến hay liên kết chéo sang các website vệ tinh khác.",
    );
  }
  if (row.angle.trim()) {
    parts.push(`Góc tiếp cận riêng của bài này: ${row.angle.trim()}`);
  }
  return parts.join("\n");
}

export function CampaignCreateForm() {
  const router = useRouter();
  const groups = useList(GroupsSchema, "catalog/groups");
  const sites = useList(SiteListSchema, "wordpress/sites");

  const [mainKeyword, setMainKeyword] = useState("");
  const [campaignName, setCampaignName] = useState("");
  const [groupId, setGroupId] = useState<number | null>(null);
  const [targetWords, setTargetWords] = useState(1200);
  const [tone, setTone] = useState<WpCampaignTone>("tu_van");
  const [facts, setFacts] = useState("");

  // Sub-keyword discovery & manual add state
  const [suggestCount, setSuggestCount] = useState<5 | 8 | 12>(8);
  const [suggestType, setSuggestType] = useState<"mixed" | "blog" | "product">("mixed");
  const [suggesting, setSuggesting] = useState(false);
  const [suggestSummary, setSuggestSummary] = useState<string | null>(null);
  const [suggestWarning, setSuggestWarning] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualText, setManualText] = useState("");

  // Matrix rows & site pool for even distribution
  const [rows, setRows] = useState<PlanRow[]>([]);
  const [poolSiteIds, setPoolSiteIds] = useState<string[] | null>(null);
  const [sitePickerOpen, setSitePickerOpen] = useState(false);
  const [siteSearch, setSiteSearch] = useState("");
  const [dupMatches, setDupMatches] = useState<Record<string, WpPublishRecord[]>>({});
  const [checkingDup, setCheckingDup] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submitLock = useRef(false);

  const siteList = useMemo(() => sites.data ?? [], [sites.data]);
  const siteMap = useMemo(() => new Map(siteList.map((s) => [s.id, s])), [siteList]);
  const activePoolIds = useMemo(() => {
    if (poolSiteIds !== null) return poolSiteIds.filter((id) => siteMap.has(id));
    return siteList.map((s) => s.id);
  }, [poolSiteIds, siteList, siteMap]);

  const wholeCatalog = groups.data?.find((g) => isWholeCatalog(g.name)) ?? groups.data?.[0];
  const resolvedGroupId = groupId ?? wholeCatalog?.id ?? 0;

  const selectedRows = useMemo(
    () => rows.filter((r) => r.selected && r.keyword.trim().length > 0),
    [rows],
  );

  // Debounced duplicate check against wp_publishes whenever keywords change
  const keywordSignature = useMemo(
    () =>
      [...new Set(rows.map((r) => r.keyword.trim()).filter(Boolean))]
        .sort()
        .join("\n"),
    [rows],
  );

  useEffect(() => {
    const keywords = keywordSignature ? keywordSignature.split("\n") : [];
    if (keywords.length === 0) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setCheckingDup(true);
      callBe(
        CheckWpKeywordsResponseSchema,
        "wordpress/publishes/check-keywords",
        jsonBody("POST", { keywords: keywords.slice(0, 30) }),
      )
        .then((res) => {
          if (!cancelled) setDupMatches(res.matches);
        })
        .catch(() => undefined)
        .finally(() => {
          if (!cancelled) setCheckingDup(false);
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [keywordSignature]);

  function nextSiteForIndex(index: number): string | null {
    if (activePoolIds.length === 0) return null;
    return activePoolIds[index % activePoolIds.length] ?? null;
  }

  async function handleSuggest() {
    const kw = mainKeyword.trim();
    if (!kw) {
      setError("Hãy nhập từ khóa chính trước khi tìm từ khóa phụ.");
      return;
    }
    if (rows.length >= MAX_ITEMS) {
      setError(`Mỗi chiến dịch tối đa ${MAX_ITEMS} bài viết. Hãy xóa bớt dòng nếu muốn gợi ý thêm.`);
      return;
    }
    setError(null);
    setSuggestSummary(null);
    setSuggestWarning(null);
    if (!(await openMyClaude("writing"))) return;

    setSuggesting(true);
    try {
      const remaining = Math.max(3, Math.min(suggestCount, MAX_ITEMS - rows.length));
      const res = await callBe(
        SuggestSubKeywordsResponseSchema,
        "writing/articles/suggest-subkeywords",
        jsonBody("POST", {
          mainKeyword: kw,
          existingKeywords: rows.map((r) => r.keyword.trim()).filter(Boolean),
          count: remaining,
          pageType: suggestType,
          aiModel: readStoredAiModel(),
        }),
      );
      setRows((prev) => {
        const seen = new Set(prev.map((r) => normalizeKw(r.keyword)));
        const added: PlanRow[] = [];
        for (const item of res.items) {
          const norm = normalizeKw(item.keyword);
          if (!norm || seen.has(norm)) continue;
          seen.add(norm);
          const idx = prev.length + added.length;
          added.push({
            id: makeRowId(),
            selected: true,
            keyword: item.keyword,
            angle: item.angle,
            pageType: item.pageType,
            intent: item.intent,
            source: item.source,
            targetSiteId: nextSiteForIndex(idx),
          });
          if (prev.length + added.length >= MAX_ITEMS) break;
        }
        return [...prev, ...added];
      });
      if (res.aiUsed) {
        setSuggestSummary(
          `Đã thêm ${res.items.length} từ khóa phụ có dấu chuẩn (lọc từ ${res.googleCount} gợi ý Google Việt Nam + AI chia góc độc lập).`,
        );
      } else {
        setSuggestWarning(
          res.aiWarning ||
            `AI chưa lọc được nên đang hiển thị tạm ${res.items.length} gợi ý từ Google Việt Nam.`,
        );
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSuggesting(false);
    }
  }

  function handleAddManual() {
    const lines = manualText
      .split("\n")
      .map((l) => l.trim().replace(/\s+/g, " "))
      .filter(Boolean);
    if (lines.length === 0) return;

    setError(null);
    let skippedLimit = 0;
    setRows((prev) => {
      const seen = new Set(prev.map((r) => normalizeKw(r.keyword)));
      const added: PlanRow[] = [];
      for (const kw of lines) {
        const norm = normalizeKw(kw);
        if (!norm || seen.has(norm)) continue;
        if (prev.length + added.length >= MAX_ITEMS) {
          skippedLimit += 1;
          continue;
        }
        seen.add(norm);
        const idx = prev.length + added.length;
        added.push({
          id: makeRowId(),
          selected: true,
          keyword: kw,
          angle: "",
          pageType: suggestType === "product" ? "product" : "blog",
          intent: suggestType === "product" ? "transactional" : "informational",
          source: "manual",
          targetSiteId: nextSiteForIndex(idx),
        });
      }
      return [...prev, ...added];
    });
    if (skippedLimit > 0) {
      setError(`Chỉ giữ tối đa ${MAX_ITEMS} bài trong một chiến dịch (đã bỏ qua ${skippedLimit} từ khóa vượt giới hạn).`);
    }
    setManualText("");
    setManualOpen(false);
  }

  function togglePoolSite(siteId: string) {
    setPoolSiteIds((prev) => {
      const current = prev ?? siteList.map((s) => s.id);
      return current.includes(siteId)
        ? current.filter((id) => id !== siteId)
        : [...current, siteId];
    });
  }

  function handleDistributeEvenly() {
    if (activePoolIds.length === 0) {
      setError("Hãy chọn ít nhất 1 website ở danh sách phía trên để chia đều.");
      return;
    }
    setError(null);
    let cursor = 0;
    setRows((prev) =>
      prev.map((row) => {
        if (!row.selected) return row;
        const assigned = activePoolIds[cursor % activePoolIds.length] ?? null;
        cursor += 1;
        return { ...row, targetSiteId: assigned };
      }),
    );
  }

  function updateRow(id: string, patch: Partial<PlanRow>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function removeRow(id: string) {
    setRows((prev) => prev.filter((r) => r.id !== id));
  }

  async function handleStartCampaign() {
    if (submitLock.current) return;
    const kwMain = mainKeyword.trim();
    if (!kwMain) {
      setError("Hãy nhập từ khóa chính của chiến dịch.");
      return;
    }
    if (selectedRows.length === 0) {
      setError("Hãy thêm và chọn ít nhất 1 từ khóa phụ để bắt đầu viết.");
      return;
    }
    if (selectedRows.length > MAX_ITEMS) {
      setError(`Mỗi chiến dịch chạy tối đa ${MAX_ITEMS} bài viết một lượt.`);
      return;
    }
    const seen = new Set<string>();
    for (const row of selectedRows) {
      const norm = normalizeKw(row.keyword);
      if (seen.has(norm)) {
        setError(`Từ khóa "${row.keyword}" đang bị trùng lặp trong bảng. Hãy gộp hoặc xóa bớt một dòng.`);
        return;
      }
      seen.add(norm);
    }

    if (!(await openMyClaude("writing"))) return;

    submitLock.current = true;
    setSubmitting(true);
    setError(null);
    setStatusText(`Đang khởi tạo ${selectedRows.length} bài viết độc lập…`);

    try {
      const articlesPayload = selectedRows.map((row) => {
        const site = row.targetSiteId ? siteMap.get(row.targetSiteId) ?? null : null;
        return {
          focusKeyword: row.keyword.trim(),
          secondaryKeywords: [],
          questions: [],
          groupId: resolvedGroupId,
          intent: row.intent,
          intents: [row.intent],
          intentLayout: "blocks" as const,
          pageType: row.pageType,
          researchMode: false,
          campaignOnly: true,
          notes: buildIndependentNote(row, site),
          facts: facts.trim(),
          targetSiteId: site?.id ?? null,
          targetSiteUrl: site?.siteUrl ?? null,
          style: {
            tone,
            toneNote: "",
            h2Count: null,
            allowH3: true,
            targetWords,
            frame: "auto",
            // Every article receives internal links strictly from its own target website
            addLinks: true,
          },
        };
      });

      const createdMany = await callBe(
        ArticleManyResultSchema,
        "writing/articles/many",
        jsonBody("POST", {
          articles: articlesPayload,
          aiModel: readStoredAiModel(),
        }),
      );

      const idByNorm = new Map<string, number>();
      for (const created of createdMany.articles) {
        idByNorm.set(normalizeKw(created.keyword), created.id);
      }

      setStatusText("Đang lưu chiến dịch đa site…");
      const savedCampaign = await callBe(
        WpCampaignSchema,
        "wordpress/campaigns",
        jsonBody("POST", {
          name: campaignName.trim() || `Phủ từ khóa: ${kwMain}`,
          mainKeyword: kwMain,
          groupId: resolvedGroupId,
          targetWords,
          tone,
          facts: facts.trim(),
          items: selectedRows.map((row) => ({
            id: row.id,
            keyword: row.keyword.trim(),
            angle: row.angle.trim(),
            pageType: row.pageType,
            intent: row.intent,
            source: row.source,
            targetSiteId: row.targetSiteId,
            articleId: idByNorm.get(normalizeKw(row.keyword)) ?? null,
            wpPublishId: null,
          })),
        }),
      );

      router.push(`/writing/batches/campaigns/${encodeURIComponent(savedCampaign.id)}`);
    } catch (cause) {
      setError(errorMessage(cause));
      setStatusText("");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Card title="1. Thiết lập chiến dịch">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1 text-sm lg:col-span-2">
            <span className="font-medium">Từ khóa chính</span>
            <input
              className={field}
              value={mainKeyword}
              disabled={suggesting || submitting}
              onChange={(e) => setMainKeyword(e.target.value)}
              placeholder="VD: hộp carton 3 lớp, xốp nổ bọc hàng…"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm lg:col-span-2">
            <span className="font-medium">Tên chiến dịch (tùy chọn)</span>
            <input
              className={field}
              value={campaignName}
              disabled={submitting}
              onChange={(e) => setCampaignName(e.target.value)}
              placeholder={mainKeyword.trim() ? `Phủ từ khóa: ${mainKeyword.trim()}` : "Tự đặt theo từ khóa chính"}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Nhóm sản phẩm</span>
            <select
              className={field}
              value={resolvedGroupId}
              disabled={submitting}
              onChange={(e) => setGroupId(Number(e.target.value))}
            >
              {groups.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {isWholeCatalog(item.name) ? "Toàn bộ catalog" : item.name}
                </option>
              ))}
              {(!groups.data || groups.data.length === 0) && <option value={0}>Mặc định</option>}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Độ dài mặc định (từ)</span>
            <input
              type="number"
              min={500}
              max={4000}
              step={100}
              className={field}
              value={targetWords}
              disabled={submitting}
              onChange={(e) => setTargetWords(Math.max(500, Math.min(4000, Number(e.target.value) || 1200)))}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Giọng văn</span>
            <select
              className={field}
              value={tone}
              disabled={submitting}
              onChange={(e) => setTone(e.target.value as WpCampaignTone)}
            >
              {TONE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <ModelPicker label="Model AI (tìm khóa & viết bài)" disabled={suggesting || submitting} />
        </div>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Thông tin riêng của Hupuna áp dụng cho các bài (tùy chọn)</span>
          <textarea
            rows={2}
            maxLength={2000}
            className={field}
            disabled={submitting}
            value={facts}
            onChange={(e) => setFacts(e.target.value)}
            placeholder="Số liệu xưởng sản xuất, quy cách, giao hàng, chiết khấu… để AI đưa thông tin chính xác vào bài."
          />
        </label>

        <p className="rounded-lg border border-line bg-raised/50 px-3 py-2 text-xs text-muted">
          Chế độ bài độc lập theo từng website: mỗi bài sẽ tự lấy <strong className="font-medium text-text">link nội bộ của đúng website đích</strong> (không chèn link chéo sang web khác) và giữ nguyên link tham khảo ngoài nếu có.
        </p>
      </Card>

      <Card title={`2. Từ khóa phụ & Phân bổ website (${selectedRows.length}/${MAX_ITEMS} bài)`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Số gợi ý
              <select
                className="field !w-32 !py-1.5 text-xs"
                value={suggestCount}
                disabled={suggesting || submitting}
                onChange={(e) => setSuggestCount(Number(e.target.value) as 5 | 8 | 12)}
              >
                <option value={5}>5 từ khóa</option>
                <option value={8}>8 từ khóa</option>
                <option value={12}>12 từ khóa</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs text-muted">
              Loại bài gợi ý
              <select
                className="field !w-44 !py-1.5 text-xs"
                value={suggestType}
                disabled={suggesting || submitting}
                onChange={(e) => setSuggestType(e.target.value as "mixed" | "blog" | "product")}
              >
                <option value="mixed">Hỗn hợp (tự chọn)</option>
                <option value="blog">Chủ yếu bài blog</option>
                <option value="product">Chủ yếu sản phẩm</option>
              </select>
            </label>

            <button
              type="button"
              className={primary}
              disabled={suggesting || submitting || !mainKeyword.trim()}
              onClick={() => void handleSuggest()}
            >
              {suggesting && <span className="spinner" aria-hidden="true" />}
              {suggesting ? "Đang tìm từ khóa phụ…" : "Tự tìm từ khóa phụ (Google + AI)"}
            </button>

            <button
              type="button"
              className={button}
              disabled={submitting}
              onClick={() => setManualOpen((v) => !v)}
            >
              {manualOpen ? "Đóng ô nhập tay" : "Thêm từ khóa thủ công"}
            </button>
          </div>

          {checkingDup && <span className="text-xs text-muted">Đang kiểm tra trùng trên WordPress…</span>}
        </div>

        {suggestSummary && (
          <p role="status" className="text-xs text-ok">
            {suggestSummary}
          </p>
        )}
        {suggestWarning && (
          <p role="status" className="rounded-lg bg-warn/8 px-3 py-2 text-xs text-warn">
            {suggestWarning}
          </p>
        )}

        {manualOpen && (
          <div className="flex flex-col gap-2 rounded-lg border border-line bg-raised/40 p-3">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Dán danh sách từ khóa phụ (mỗi dòng 1 từ khóa, tự lọc trùng)
              <textarea
                rows={4}
                className={field}
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder={"hộp carton 3 lớp đóng hàng shopee\ncách chọn hộp carton 3 lớp cho mỹ phẩm\ngiá hộp carton 3 lớp theo kích thước"}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`${primary} btn-sm`} onClick={handleAddManual}>
                Thêm vào bảng
              </button>
              <button type="button" className={`${button} btn-sm`} onClick={() => setManualOpen(false)}>
                Hủy
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-surface px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
              <span className="font-medium text-muted">Website tham gia phân bổ:</span>
              {siteList.length === 0 ? (
                <span className="text-muted">
                  Chưa có website nào.{" "}
                  <Link href="/wordpress" className="text-link">
                    Thêm trong Quản lý Website
                  </Link>
                </span>
              ) : (
                <>
                  <span className="rounded-full bg-accent/10 px-2.5 py-0.5 font-semibold text-accent">
                    {activePoolIds.length}/{siteList.length} website
                  </span>
                  {activePoolIds.length > 0 && (
                    <span className="truncate text-muted">
                      {activePoolIds
                        .slice(0, 3)
                        .map((id) => siteMap.get(id)?.name)
                        .filter(Boolean)
                        .join(", ")}
                      {activePoolIds.length > 3 ? ` và ${activePoolIds.length - 3} site khác` : ""}
                    </span>
                  )}
                </>
              )}
            </div>

            {siteList.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  className={`${button} btn-sm`}
                  disabled={submitting}
                  onClick={() =>
                    setPoolSiteIds(siteList.filter((s) => s.role === "satellite").map((s) => s.id))
                  }
                >
                  Chỉ vệ tinh ({siteList.filter((s) => s.role === "satellite").length})
                </button>
                <button
                  type="button"
                  className={`${button} btn-sm`}
                  disabled={submitting}
                  onClick={() => setSitePickerOpen((v) => !v)}
                >
                  {sitePickerOpen ? "Thu gọn" : "Chọn website"}
                </button>
                {rows.length > 0 && (
                  <button
                    type="button"
                    className={`${primary} btn-sm`}
                    disabled={submitting || activePoolIds.length === 0}
                    onClick={handleDistributeEvenly}
                  >
                    Chia đều website
                  </button>
                )}
              </div>
            )}
          </div>

          {sitePickerOpen && siteList.length > 0 && (
            <div className="flex flex-col gap-2.5 border-t border-line pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="search"
                  className="field !w-64 !py-1 text-xs"
                  value={siteSearch}
                  onChange={(e) => setSiteSearch(e.target.value)}
                  placeholder="Tìm tên hoặc tên miền website…"
                  aria-label="Tìm website tham gia phân bổ"
                />
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    className="text-accent hover:underline"
                    disabled={submitting}
                    onClick={() => setPoolSiteIds(siteList.map((s) => s.id))}
                  >
                    Chọn tất cả
                  </button>
                  <span className="text-line" aria-hidden="true">|</span>
                  <button
                    type="button"
                    className="text-accent hover:underline"
                    disabled={submitting}
                    onClick={() =>
                      setPoolSiteIds(siteList.filter((s) => s.role === "satellite").map((s) => s.id))
                    }
                  >
                    Chỉ vệ tinh
                  </button>
                  <span className="text-line" aria-hidden="true">|</span>
                  <button
                    type="button"
                    className="text-muted hover:text-danger"
                    disabled={submitting}
                    onClick={() => setPoolSiteIds([])}
                  >
                    Bỏ chọn hết
                  </button>
                </div>
              </div>

              <div className="grid max-h-56 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-4">
                {siteList
                  .filter((site) => {
                    const q = siteSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      site.name.toLowerCase().includes(q) ||
                      site.siteUrl.toLowerCase().includes(q)
                    );
                  })
                  .map((site) => {
                    const active = activePoolIds.includes(site.id);
                    const host = site.siteUrl.replace(/^https?:\/\//, "");
                    return (
                      <label
                        key={site.id}
                        className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                          active
                            ? "border-accent/60 bg-accent/8 text-text"
                            : "border-line bg-surface text-muted hover:bg-raised/40 hover:text-text"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 shrink-0"
                          checked={active}
                          disabled={submitting}
                          onChange={() => togglePoolSite(site.id)}
                        />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="flex items-center justify-between gap-1">
                            <span className="truncate font-medium text-text">{site.name}</span>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-xs ${
                                site.role === "main"
                                  ? "bg-accent/15 font-medium text-accent"
                                  : "bg-raised text-muted"
                              }`}
                            >
                              {WP_ROLE_LABEL[site.role]}
                            </span>
                          </span>
                          <span className="truncate text-muted">{host}</span>
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>
          )}
        </div>

        {rows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
            Nhập <strong className="font-medium text-text">Từ khóa chính</strong> rồi bấm{" "}
            <strong className="font-medium text-text">Tự tìm từ khóa phụ (Google + AI)</strong> hoặc{" "}
            <strong className="font-medium text-text">Thêm từ khóa thủ công</strong> để lên bảng phân bổ bài viết.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead className="bg-raised/60 text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="w-10 px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả từ khóa"
                      checked={rows.length > 0 && rows.every((r) => r.selected)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRows((prev) => prev.map((r) => ({ ...r, selected: checked })));
                      }}
                    />
                  </th>
                  <th className="px-3 py-2.5 font-medium">Từ khóa phụ</th>
                  <th className="px-3 py-2.5 font-medium">Góc viết riêng (độc lập)</th>
                  <th className="w-32 px-3 py-2.5 font-medium">Loại bài</th>
                  <th className="w-52 px-3 py-2.5 font-medium">Website đích</th>
                  <th className="w-40 px-3 py-2.5 font-medium">Kiểm tra trùng</th>
                  <th className="w-16 px-3 py-2.5 text-right font-medium">Xóa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => {
                  const dups = dupMatches[row.keyword.trim()] ?? [];
                  const assignedSite = row.targetSiteId ? siteMap.get(row.targetSiteId) ?? null : null;
                  return (
                    <tr key={row.id} className={row.selected ? "bg-surface" : "bg-raised/30 opacity-65"}>
                      <td className="px-3 py-2.5 align-top">
                        <input
                          type="checkbox"
                          aria-label={`Chọn ${row.keyword}`}
                          checked={row.selected}
                          disabled={submitting}
                          onChange={(e) => updateRow(row.id, { selected: e.target.checked })}
                        />
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <div className="flex flex-col gap-1">
                          <input
                            className="field !py-1.5 text-sm"
                            value={row.keyword}
                            disabled={submitting}
                            onChange={(e) => updateRow(row.id, { keyword: e.target.value })}
                          />
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                            <span className="rounded bg-raised px-1.5 py-0.5">{SOURCE_LABEL[row.source]}</span>
                            {assignedSite && (
                              <span className="rounded bg-accent/10 px-1.5 py-0.5 text-accent">
                                {assignedSite.linkCount > 0
                                  ? `Link nội bộ ${assignedSite.name} (${assignedSite.linkCount})`
                                  : `Link nội bộ ${assignedSite.name}`}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <input
                          className="field !py-1.5 text-xs"
                          value={row.angle}
                          disabled={submitting}
                          placeholder="Góc tiếp cận riêng để không trùng các bài khác…"
                          onChange={(e) => updateRow(row.id, { angle: e.target.value })}
                        />
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <select
                          className="field !py-1.5 text-xs"
                          value={row.pageType}
                          disabled={submitting}
                          onChange={(e) => {
                            const nextType = e.target.value as WpCampaignPageType;
                            updateRow(row.id, {
                              pageType: nextType,
                              intent: nextType === "product" ? "transactional" : row.intent,
                            });
                          }}
                        >
                          <option value="blog">Bài blog</option>
                          <option value="product">Sản phẩm</option>
                        </select>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <select
                          className="field !py-1.5 text-xs"
                          value={row.targetSiteId ?? ""}
                          disabled={submitting}
                          onChange={(e) => updateRow(row.id, { targetSiteId: e.target.value || null })}
                        >
                          <option value="">Chọn sau</option>
                          {siteList.map((site) => (
                            <option key={site.id} value={site.id}>
                              {site.name} ({WP_ROLE_LABEL[site.role]})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5 align-top text-xs">
                        {dups.length === 0 ? (
                          <span className="rounded bg-ok/10 px-2 py-0.5 text-ok">Chưa trùng</span>
                        ) : (
                          <div className="flex flex-col gap-1">
                            <span className="w-fit rounded bg-warn/10 px-2 py-0.5 font-medium text-warn">
                              Đã có {dups.length} bài
                            </span>
                            <span className="text-muted">
                              {dups
                                .slice(0, 2)
                                .map((d) => `${d.siteName} (${WP_STATUS_META[d.wpStatus].label})`)
                                .join(", ")}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right align-top">
                        <button
                          type="button"
                          disabled={submitting}
                          className="text-xs text-muted hover:text-danger"
                          onClick={() => removeRow(row.id)}
                        >
                          Xóa
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {groups.error && <Problem message={groups.error} retry={groups.reload} />}
        {sites.error && <Problem message={sites.error} retry={sites.reload} />}
        {error && <Problem message={error} />}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <div className="text-xs text-muted">
            {statusText || "Các bài được AI viết tuần tự ở nền. Sau khi viết xong, bạn duyệt từng bài rồi đẩy hàng loạt lên đúng website đã phân bổ."}
          </div>
          <button
            type="button"
            className={primary}
            disabled={submitting || suggesting || selectedRows.length === 0 || !mainKeyword.trim()}
            onClick={() => void handleStartCampaign()}
          >
            {submitting && <span className="spinner" aria-hidden="true" />}
            {submitting
              ? "Đang khởi tạo chiến dịch…"
              : `Tạo chiến dịch & bắt đầu viết ${selectedRows.length} bài`}
          </button>
        </div>
      </Card>
    </div>
  );
}
