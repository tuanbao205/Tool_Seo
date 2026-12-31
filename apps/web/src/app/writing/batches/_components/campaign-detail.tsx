"use client";

import {
  ArticleDetailSchema,
  ArticleRelinkSiteResultSchema,
  ExportPackageSchema,
  WpCampaignSchema,
  WpPublishPageSchema,
  WpPublishRecordSchema,
  WpSiteSchema,
  type ArticleDetail,
  type WpCampaignItem,
  type WpPublishRecord,
  type WpSite,
} from "@seo/shared";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { jsonBody, useList, useLoad } from "@/lib/hooks/use-load";
import { findMismatchedInternalLinks, useWpSiteCreds, WP_ROLE_LABEL, WP_STATUS_META } from "@/lib/domain/wp-sites";
import { button, Card, primary, Problem, Spinner } from "../../../_components/ui";
import { checkWpPublishLogin, publishArticleToWordPress } from "../../[id]/_utils/publish/wp-publish";

const SiteListSchema = z.array(WpSiteSchema);

const ARTICLE_STATUS_META: Record<ArticleDetail["status"], { label: string; className: string }> = {
  new: { label: "Đang khởi tạo", className: "bg-raised text-muted" },
  outline_review: { label: "Chờ duyệt dàn ý", className: "bg-warn/10 text-warn" },
  writing: { label: "Đang viết", className: "bg-accent/10 text-accent" },
  draft: { label: "Bản nháp", className: "bg-raised text-text" },
  approved: { label: "Đã duyệt", className: "bg-ok/10 text-ok" },
};

export function CampaignDetail({ campaignId }: { campaignId: string }) {
  const { getCred } = useWpSiteCreds();
  const campaignLoad = useLoad(WpCampaignSchema, `wordpress/campaigns/${encodeURIComponent(campaignId)}`);
  const sitesLoad = useList(SiteListSchema, "wordpress/sites");
  const publishesLoad = useLoad(WpPublishPageSchema, "wordpress/publishes?limit=100&offset=0");

  const [articles, setArticles] = useState<Record<number, ArticleDetail>>({});
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null);
  const [pushStatus, setPushStatus] = useState<"draft" | "publish">("draft");
  const [pushing, setPushing] = useState(false);
  const [pushProgress, setPushProgress] = useState("");
  const [pushSummary, setPushSummary] = useState<string | null>(null);
  const [savingSiteFor, setSavingSiteFor] = useState<string | null>(null);
  const [relinkingItemId, setRelinkingItemId] = useState<string | null>(null);
  const [relinkingAll, setRelinkingAll] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const campaign = campaignLoad.data;
  const siteList = useMemo(() => sitesLoad.data ?? [], [sitesLoad.data]);
  const siteMap = useMemo(() => new Map<string, WpSite>(siteList.map((s) => [s.id, s])), [siteList]);

  const publishByArticleAndSite = useMemo(() => {
    const map = new Map<string, WpPublishRecord>();
    for (const rec of publishesLoad.data?.items ?? []) {
      const key = `${rec.articleId}:${rec.siteId}`;
      if (!map.has(key)) map.set(key, rec);
    }
    return map;
  }, [publishesLoad.data]);

  const publishById = useMemo(() => {
    const map = new Map<string, WpPublishRecord>();
    for (const rec of publishesLoad.data?.items ?? []) {
      map.set(rec.id, rec);
    }
    return map;
  }, [publishesLoad.data]);

  const articleIdsKey = useMemo(() => {
    if (!campaign) return "";
    return campaign.items
      .map((i) => i.articleId)
      .filter((id): id is number => typeof id === "number" && id > 0)
      .join(",");
  }, [campaign]);

  const fetchArticles = useCallback(async (ids: number[]) => {
    if (ids.length === 0) return;
    const results = await Promise.allSettled(
      ids.map((id) => callBe(ArticleDetailSchema, `writing/articles/${id}`)),
    );
    setArticles((prev) => {
      const next = { ...prev };
      for (const res of results) {
        if (res.status === "fulfilled") {
          next[res.value.id] = res.value;
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const ids = articleIdsKey ? articleIdsKey.split(",").map(Number).filter(Boolean) : [];
    if (ids.length === 0) return;
    let cancelled = false;
    const run = () => {
      void Promise.allSettled(
        ids.map((id) => callBe(ArticleDetailSchema, `writing/articles/${id}`)),
      ).then((results) => {
        if (cancelled) return;
        setArticles((prev) => {
          const next = { ...prev };
          for (const res of results) {
            if (res.status === "fulfilled") {
              next[res.value.id] = res.value;
            }
          }
          return next;
        });
      });
    };
    run();
    const timer = window.setInterval(run, 6000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [articleIdsKey]);

  const getPublishForItem = useCallback(
    (item: WpCampaignItem): WpPublishRecord | null => {
      if (item.wpPublishId && publishById.has(item.wpPublishId)) {
        return publishById.get(item.wpPublishId) ?? null;
      }
      if (item.articleId && item.targetSiteId) {
        return publishByArticleAndSite.get(`${item.articleId}:${item.targetSiteId}`) ?? null;
      }
      return null;
    },
    [publishByArticleAndSite, publishById],
  );

  const canPushItem = useCallback(
    (item: WpCampaignItem): boolean => {
      if (!item.articleId || !item.targetSiteId) return false;
      const art = articles[item.articleId];
      if (!art || (art.status !== "approved" && art.status !== "draft")) return false;
      const site = siteMap.get(item.targetSiteId);
      if (!site || !getCred(site.siteUrl)) return false;
      return true;
    },
    [articles, getCred, siteMap],
  );

  // Default selection: all approved articles that haven't been pushed yet and have a connected site
  const effectiveSelectedIds = useMemo(() => {
    if (!campaign) return [] as string[];
    if (selectedIds !== null) return selectedIds;
    return campaign.items
      .filter((item) => {
        if (!item.articleId || !item.targetSiteId) return false;
        const art = articles[item.articleId];
        if (!art || art.status !== "approved") return false;
        if (getPublishForItem(item)) return false;
        const site = siteMap.get(item.targetSiteId);
        return Boolean(site && getCred(site.siteUrl));
      })
      .map((i) => i.id);
  }, [articles, campaign, getCred, getPublishForItem, selectedIds, siteMap]);

  async function handleChangeSite(itemId: string, nextSiteId: string | null) {
    if (!campaign) return;
    setSavingSiteFor(itemId);
    setActionError(null);
    try {
      const currentItem = campaign.items.find((i) => i.id === itemId);
      const nextSite = nextSiteId ? siteMap.get(nextSiteId) ?? null : null;
      const nextItems = campaign.items.map((item) =>
        item.id === itemId ? { ...item, targetSiteId: nextSiteId } : item,
      );
      await callBe(
        WpCampaignSchema,
        `wordpress/campaigns/${encodeURIComponent(campaign.id)}`,
        jsonBody("PATCH", { items: nextItems }),
      );
      // If the article hasn't been drafted yet, sync its target site immediately so writing uses the new site's links.
      if (currentItem?.articleId) {
        const art = articles[currentItem.articleId];
        if (art && !art.draft) {
          await callBe(
            ArticleRelinkSiteResultSchema,
            `writing/articles/${currentItem.articleId}/relink-site`,
            jsonBody("POST", {
              targetSiteId: nextSite?.id ?? null,
              targetSiteUrl: nextSite?.siteUrl ?? null,
            }),
          ).catch(() => undefined);
          await fetchArticles([currentItem.articleId]);
        }
      }
      campaignLoad.reload();
    } catch (cause) {
      setActionError(errorMessage(cause));
    } finally {
      setSavingSiteFor(null);
    }
  }

  const mismatchedRows = useMemo(() => {
    if (!campaign) return [] as { item: WpCampaignItem; site: WpSite }[];
    const rows: { item: WpCampaignItem; site: WpSite }[] = [];
    for (const item of campaign.items) {
      if (!item.articleId || !item.targetSiteId) continue;
      const site = siteMap.get(item.targetSiteId);
      const art = articles[item.articleId];
      if (!site || !art?.draft) continue;
      if (findMismatchedInternalLinks(art.draft.links, site.siteUrl).mismatched.length > 0) {
        rows.push({ item, site });
      }
    }
    return rows;
  }, [articles, campaign, siteMap]);

  async function handleRelinkAllMismatched() {
    if (mismatchedRows.length === 0) return;
    setRelinkingAll(true);
    setActionError(null);
    setPushSummary(null);
    let done = 0;
    let totalRemoved = 0;
    let totalAdded = 0;
    const failed: string[] = [];
    try {
      for (let i = 0; i < mismatchedRows.length; i += 1) {
        const { item, site } = mismatchedRows[i];
        if (!item.articleId) continue;
        setPushProgress(`Đang cập nhật link (${i + 1}/${mismatchedRows.length}): "${item.keyword}" → ${site.name}…`);
        try {
          const res = await callBe(
            ArticleRelinkSiteResultSchema,
            `writing/articles/${item.articleId}/relink-site`,
            jsonBody("POST", {
              targetSiteId: site.id,
              targetSiteUrl: site.siteUrl,
            }),
          );
          done += 1;
          totalRemoved += res.removedCount;
          totalAdded += res.addedCount;
        } catch {
          failed.push(item.keyword);
        }
      }
      const ids = mismatchedRows
        .map((r) => r.item.articleId)
        .filter((id): id is number => typeof id === "number" && id > 0);
      await fetchArticles(ids);
      setPushSummary(
        failed.length === 0
          ? `Đã cập nhật link cho ${done} bài: gỡ ${totalRemoved} link lệch tên miền, gắn ${totalAdded} link nội bộ đúng website đích.`
          : `Đã cập nhật ${done}/${mismatchedRows.length} bài (gỡ ${totalRemoved}, gắn ${totalAdded}). Lỗi ở: ${failed.join(", ")}.`,
      );
    } finally {
      setRelinkingAll(false);
      setPushProgress("");
    }
  }

  async function handleRelinkItem(item: WpCampaignItem, site: WpSite) {
    if (!item.articleId) return;
    setRelinkingItemId(item.id);
    setActionError(null);
    setPushSummary(null);
    try {
      const res = await callBe(
        ArticleRelinkSiteResultSchema,
        `writing/articles/${item.articleId}/relink-site`,
        jsonBody("POST", {
          targetSiteId: site.id,
          targetSiteUrl: site.siteUrl,
        }),
      );
      await fetchArticles([item.articleId]);
      const parts = [`"${item.keyword}" (${site.name}):`];
      if (res.removedCount > 0) parts.push(`đã gỡ ${res.removedCount} link khác tên miền`);
      parts.push(`gắn ${res.addedCount} link nội bộ mới`);
      if (res.note) parts.push(`(${res.note})`);
      setPushSummary(parts.join(" "));
    } catch (cause) {
      setActionError(errorMessage(cause));
    } finally {
      setRelinkingItemId(null);
    }
  }

  async function pushItems(itemsToPush: WpCampaignItem[]) {
    if (!campaign || itemsToPush.length === 0) return;
    setPushing(true);
    setActionError(null);
    setPushSummary(null);

    let okCount = 0;
    const errors: string[] = [];
    const updatedPublishIds = new Map<string, string>();
    const siteBridgeCache = new Map<string, { forceDraft: boolean; defaultCategory: number }>();

    try {
      for (const [idx, item] of itemsToPush.entries()) {
        if (!item.articleId || !item.targetSiteId) continue;
        const site = siteMap.get(item.targetSiteId);
        if (!site) {
          errors.push(`"${item.keyword}": chưa chọn website đích.`);
          continue;
        }
        const login = getCred(site.siteUrl);
        if (!login) {
          errors.push(`"${item.keyword}": website ${site.name} chưa kết nối Mật khẩu ứng dụng.`);
          continue;
        }

        setPushProgress(`Đang đẩy ${idx + 1}/${itemsToPush.length}: "${item.keyword}" lên ${site.name}…`);
        try {
          if (!siteBridgeCache.has(site.id)) {
            const st = await checkWpPublishLogin(login);
            if (st.pluginActive && !st.enabled) {
              throw new Error(`Plugin Bridge trên ${site.name} đang tạm tắt.`);
            }
            siteBridgeCache.set(site.id, {
              forceDraft: st.forceDraft,
              defaultCategory: st.defaultCategory,
            });
          }
          const bridgeInfo = siteBridgeCache.get(site.id)!;
          const finalStatus: "draft" | "publish" = bridgeInfo.forceDraft ? "draft" : pushStatus;

          const [detail, pack] = await Promise.all([
            callBe(ArticleDetailSchema, `writing/articles/${item.articleId}`),
            callBe(ExportPackageSchema, `writing/articles/${item.articleId}/export`),
          ]);
          const sections = detail.draft?.draft.sections.map((s) => ({ heading: s.heading })) ?? [];
          const existing = getPublishForItem(item);

          const pushed = await publishArticleToWordPress({
            login,
            articleId: item.articleId,
            pack,
            images: detail.images,
            sections,
            categoryId: existing?.categoryId ?? (bridgeInfo.defaultCategory || null),
            existingPostId: existing?.wpPostId ?? null,
            status: finalStatus,
            onProgress: (msg) =>
              setPushProgress(`[${idx + 1}/${itemsToPush.length}] ${site.name}: ${msg}`),
          });

          const savedRecord = await callBe(
            WpPublishRecordSchema,
            "wordpress/publishes",
            jsonBody("POST", {
              siteId: site.id,
              articleId: item.articleId,
              articleTitle: (pack.h1 ?? "").trim() || pack.title,
              focusKeyword: pack.focusKeyword,
              slug: pack.slug,
              wpPostId: pushed.postId,
              wpStatus: pushed.status ?? finalStatus,
              categoryId: existing?.categoryId ?? (bridgeInfo.defaultCategory || null),
              categoryName: existing?.categoryName ?? "",
              editUrl: pushed.editUrl,
              liveUrl: pushed.previewUrl ?? "",
            }),
          );
          updatedPublishIds.set(item.id, savedRecord.id);
          okCount += 1;
        } catch (cause) {
          errors.push(`"${item.keyword}" (${site.name}): ${errorMessage(cause)}`);
        }
      }

      if (updatedPublishIds.size > 0) {
        const nextItems = campaign.items.map((item) =>
          updatedPublishIds.has(item.id)
            ? { ...item, wpPublishId: updatedPublishIds.get(item.id) ?? item.wpPublishId }
            : item,
        );
        await callBe(
          WpCampaignSchema,
          `wordpress/campaigns/${encodeURIComponent(campaign.id)}`,
          jsonBody("PATCH", { items: nextItems }),
        ).catch(() => undefined);
      }

      setPushProgress("");
      setSelectedIds([]);
      campaignLoad.reload();
      publishesLoad.reload();

      if (okCount > 0) {
        setPushSummary(
          `Đã đẩy thành công ${okCount}/${itemsToPush.length} bài lên WordPress.${errors.length ? ` Có ${errors.length} bài chưa đẩy được.` : ""}`,
        );
      }
      if (errors.length > 0) {
        setActionError(errors.join(" | "));
      }
    } finally {
      setPushing(false);
      setPushProgress("");
    }
  }

  if (campaignLoad.error) return <Problem message={campaignLoad.error} retry={campaignLoad.reload} />;
  if (!campaign) return <Spinner />;

  const stats = campaign.items.reduce(
    (acc, item) => {
      acc.total += 1;
      const art = item.articleId ? articles[item.articleId] : null;
      if (!art || art.status === "new" || art.status === "writing") acc.writing += 1;
      if (art?.status === "approved") acc.approved += 1;
      if (art?.status === "draft") acc.draft += 1;
      if (getPublishForItem(item)) acc.pushed += 1;
      return acc;
    },
    { total: 0, writing: 0, draft: 0, approved: 0, pushed: 0 },
  );

  const unconnectedSites = [...new Set(campaign.items.map((i) => i.targetSiteId).filter((id): id is string => Boolean(id)))]
    .map((id) => siteMap.get(id))
    .filter((site): site is WpSite => Boolean(site && !getCred(site.siteUrl)));

  const itemsSelectedForPush = campaign.items.filter(
    (item) => effectiveSelectedIds.includes(item.id) && canPushItem(item),
  );

  return (
    <div className="flex flex-col gap-5">
      <Card title={campaign.name}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span>
            Từ khóa chính: <strong className="font-medium text-text">{campaign.mainKeyword}</strong>
          </span>
          <span>Độ dài mục tiêu: {campaign.targetWords} từ</span>
          <span>Tạo lúc: {new Date(campaign.createdAt).toLocaleString("vi-VN")}</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-line bg-surface px-3.5 py-2.5">
            <div className="text-xs text-muted">Tổng số bài</div>
            <div className="mt-0.5 text-xl font-semibold text-text">{stats.total}</div>
          </div>
          <div className="rounded-lg border border-line bg-surface px-3.5 py-2.5">
            <div className="text-xs text-muted">Đang viết</div>
            <div className="mt-0.5 text-xl font-semibold text-accent">{stats.writing}</div>
          </div>
          <div className="rounded-lg border border-line bg-surface px-3.5 py-2.5">
            <div className="text-xs text-muted">Bản nháp / Đã duyệt</div>
            <div className="mt-0.5 text-xl font-semibold text-text">
              {stats.draft} / <span className="text-ok">{stats.approved}</span>
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface px-3.5 py-2.5">
            <div className="text-xs text-muted">Đã đẩy WordPress</div>
            <div className="mt-0.5 text-xl font-semibold text-ok">
              {stats.pushed}/{stats.total}
            </div>
          </div>
        </div>

        {unconnectedSites.length > 0 && (
          <div role="status" className="rounded-lg bg-warn/8 px-3 py-2 text-xs text-warn">
            Các website chưa kết nối Mật khẩu ứng dụng trên trình duyệt này:{" "}
            {unconnectedSites.map((s) => s.name).join(", ")}. Hãy vào{" "}
            <Link href="/wordpress" className="underline">
              Quản lý Website
            </Link>{" "}
            để kết nối trước khi đẩy hàng loạt.
          </div>
        )}
      </Card>

      <Card title="Danh sách bài viết & Đẩy lên WordPress">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={`${button} btn-sm`}
              disabled={pushing}
              onClick={() => {
                const approvedUnpushed = campaign.items
                  .filter((item) => {
                    if (!canPushItem(item) || getPublishForItem(item)) return false;
                    return item.articleId ? articles[item.articleId]?.status === "approved" : false;
                  })
                  .map((i) => i.id);
                setSelectedIds(approvedUnpushed);
              }}
            >
              Chọn bài đã duyệt chưa đẩy
            </button>
            <button
              type="button"
              className={`${button} btn-sm`}
              disabled={pushing}
              onClick={() => {
                const readyUnpushed = campaign.items
                  .filter((item) => canPushItem(item) && !getPublishForItem(item))
                  .map((i) => i.id);
                setSelectedIds(readyUnpushed);
              }}
            >
              Chọn cả bản nháp chưa đẩy
            </button>
            <button
              type="button"
              className={`${button} btn-sm`}
              disabled={pushing || relinkingAll}
              onClick={() => {
                const ids = campaign.items
                  .map((i) => i.articleId)
                  .filter((id): id is number => typeof id === "number" && id > 0);
                void fetchArticles(ids);
                publishesLoad.reload();
              }}
            >
              Làm mới trạng thái
            </button>
            {mismatchedRows.length > 0 && (
              <button
                type="button"
                className={`${button} btn-sm text-warn`}
                disabled={pushing || relinkingAll}
                onClick={() => void handleRelinkAllMismatched()}
              >
                {relinkingAll
                  ? "Đang cập nhật link…"
                  : `Cập nhật tất cả link lệch (${mismatchedRows.length})`}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Trạng thái khi đẩy lên WordPress"
              className="field !w-40 !py-1.5 text-xs"
              value={pushStatus}
              disabled={pushing}
              onChange={(e) => setPushStatus(e.target.value as "draft" | "publish")}
            >
              <option value="draft">Đẩy dạng Bản nháp</option>
              <option value="publish">Đăng công khai</option>
            </select>
            <button
              type="button"
              className={primary}
              disabled={pushing || itemsSelectedForPush.length === 0}
              onClick={() => void pushItems(itemsSelectedForPush)}
            >
              {pushing && <span className="spinner" aria-hidden="true" />}
              {pushing
                ? "Đang đẩy hàng loạt…"
                : `Đẩy ${itemsSelectedForPush.length} bài đã chọn lên WP`}
            </button>
          </div>
        </div>

        {pushProgress && (
          <p role="status" className="text-xs text-accent">
            {pushProgress}
          </p>
        )}
        {pushSummary && !pushing && (
          <p role="status" className="text-xs text-ok">
            {pushSummary}
          </p>
        )}
        {actionError && <Problem message={actionError} />}

        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <thead className="bg-raised/60 text-xs text-muted">
              <tr className="border-b border-line">
                <th className="w-10 px-3 py-2.5">Chọn</th>
                <th className="px-3 py-2.5 font-medium">Từ khóa phụ & Góc viết</th>
                <th className="w-36 px-3 py-2.5 font-medium">Trạng thái bài</th>
                <th className="w-56 px-3 py-2.5 font-medium">Website đích</th>
                <th className="w-44 px-3 py-2.5 font-medium">WordPress</th>
                <th className="w-40 px-3 py-2.5 text-right font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {campaign.items.map((item) => {
                const art = item.articleId ? articles[item.articleId] : null;
                const artMeta = art ? ARTICLE_STATUS_META[art.status] : null;
                const site = item.targetSiteId ? siteMap.get(item.targetSiteId) ?? null : null;
                const hasCred = site ? Boolean(getCred(site.siteUrl)) : false;
                const publishRec = getPublishForItem(item);
                const pushable = canPushItem(item);
                const checked = effectiveSelectedIds.includes(item.id);
                const linkMismatch = site
                  ? findMismatchedInternalLinks(art?.draft?.links, site.siteUrl)
                  : { mismatched: [], foreignHosts: [] };
                const isRelinking = relinkingItemId === item.id;

                return (
                  <tr key={item.id} className="bg-surface">
                    <td className="px-3 py-3 align-top">
                      <input
                        type="checkbox"
                        aria-label={`Chọn đẩy bài ${item.keyword}`}
                        disabled={!pushable || pushing}
                        checked={checked && pushable}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...new Set([...effectiveSelectedIds, item.id])]
                            : effectiveSelectedIds.filter((id) => id !== item.id);
                          setSelectedIds(next);
                        }}
                      />
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {item.articleId ? (
                            <Link
                              href={`/writing/batches/campaigns/${encodeURIComponent(campaign.id)}/articles/${item.articleId}`}
                              className="font-semibold text-text hover:text-accent hover:underline"
                            >
                              {item.keyword}
                            </Link>
                          ) : (
                            <span className="font-semibold text-text">{item.keyword}</span>
                          )}
                          <span className="rounded bg-raised px-1.5 py-0.5 text-xs text-muted">
                            {item.pageType === "product" ? "Sản phẩm" : "Blog"}
                          </span>
                        </div>
                        {item.angle && <p className="text-xs text-muted">{item.angle}</p>}
                        {art?.draft?.draft.h1 && (
                          <p className="text-xs text-muted">Tiêu đề: {art.draft.draft.h1}</p>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      {artMeta ? (
                        <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${artMeta.className}`}>
                          {artMeta.label}
                        </span>
                      ) : item.articleId ? (
                        <span className="text-xs text-muted">Đang tải…</span>
                      ) : (
                        <span className="text-xs text-muted">Chưa tạo bài</span>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="flex flex-col gap-1">
                        <select
                          aria-label={`Website đích cho ${item.keyword}`}
                          className="field !py-1.5 text-xs"
                          disabled={pushing || savingSiteFor === item.id}
                          value={item.targetSiteId ?? ""}
                          onChange={(e) => void handleChangeSite(item.id, e.target.value || null)}
                        >
                          <option value="">Chưa chọn website</option>
                          {siteList.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({WP_ROLE_LABEL[s.role]})
                            </option>
                          ))}
                        </select>
                        {site && (
                          <span className={`text-xs ${hasCred ? "text-ok" : "text-warn"}`}>
                            {hasCred ? "Đã kết nối trình duyệt" : "Chưa kết nối Mật khẩu ứng dụng"}
                          </span>
                        )}
                        {site && linkMismatch.mismatched.length > 0 && item.articleId && (
                          <div className="mt-1 flex flex-col gap-1.5 rounded-lg border border-warn/30 bg-warn/8 p-2 text-xs text-warn">
                            <span>
                              Lệch tên miền: {linkMismatch.mismatched.length} link nội bộ đang trỏ sang{" "}
                              {linkMismatch.foreignHosts.join(", ")}.
                            </span>
                            <button
                              type="button"
                              className={`${button} btn-sm w-fit`}
                              disabled={isRelinking || pushing}
                              onClick={() => void handleRelinkItem(item, site)}
                            >
                              {isRelinking ? "Đang cập nhật link…" : "Cập nhật lại link theo web mới"}
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top text-xs">
                      {publishRec ? (
                        <div className="flex flex-col gap-1">
                          <span
                            className={`w-fit rounded px-2 py-0.5 font-medium ${WP_STATUS_META[publishRec.wpStatus].className}`}
                          >
                            {WP_STATUS_META[publishRec.wpStatus].label} · #{publishRec.wpPostId}
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <a
                              href={publishRec.editUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-accent hover:underline"
                            >
                              Mở sửa WP
                            </a>
                            {publishRec.wpStatus === "publish" && publishRec.liveUrl && (
                              <a
                                href={publishRec.liveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-accent hover:underline"
                              >
                                Xem live
                              </a>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted">Chưa đẩy</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right align-top">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {item.articleId && (
                          <Link
                            href={`/writing/batches/campaigns/${encodeURIComponent(campaign.id)}/articles/${item.articleId}`}
                            className={`${button} btn-sm`}
                          >
                            Xem bài
                          </Link>
                        )}
                        <button
                          type="button"
                          className={`${primary} btn-sm`}
                          disabled={!pushable || pushing}
                          onClick={() => void pushItems([item])}
                        >
                          {publishRec ? "Cập nhật WP" : "Đẩy WP"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
