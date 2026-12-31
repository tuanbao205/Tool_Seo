"use client"; // Data-fetching and action hook for the per-website WordPress detail workspace.

import {
  WpPublishPageSchema,
  WpSiteSchema,
  type WpPostStatus,
  type WpPublishPage,
  type WpPublishRecord,
  type WpSite,
} from "@seo/shared";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { callBe, errorMessage } from "@/lib/api/be-client";
import {
  listWpSitePosts,
  trashWpPost,
  type WpLivePost,
  type WpSitePostsPage,
} from "@/lib/domain/wp-posts";
import { fetchWpPostLiveStatus, useWpSiteCreds } from "@/lib/domain/wp-sites";

const AnySchema = z.unknown();
export type SiteDetailTab = "tool" | "wp";

export function isBridgeBelow12(version: string | null | undefined): boolean {
  if (!version) return true;
  const parts = version.split(".").map((n) => Number(n));
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n))) return false;
  return parts[0] < 1 || (parts[0] === 1 && parts[1] < 2);
}

export function useSiteDetail(siteId: string) {
  const [site, setSite] = useState<WpSite | null>(null);
  const [siteLoading, setSiteLoading] = useState(true);
  const [siteError, setSiteError] = useState<string | null>(null);

  const [tab, setTab] = useState<SiteDetailTab>("tool");
  const [refreshTick, setRefreshTick] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const [toolData, setToolData] = useState<WpPublishPage | null>(null);
  const [toolLoading, setToolLoading] = useState(true);
  const [toolError, setToolError] = useState<string | null>(null);
  const [toolStatus, setToolStatus] = useState<"" | WpPostStatus>("");
  const [toolSearchInput, setToolSearchInput] = useState("");
  const [toolSearch, setToolSearch] = useState("");
  const [toolPage, setToolPage] = useState(0);
  const [toolPageSize, setToolPageSize] = useState(20);
  const [syncingIds, setSyncingIds] = useState<Record<string, boolean>>({});
  const [syncingAll, setSyncingAll] = useState(false);

  const [wpData, setWpData] = useState<WpSitePostsPage | null>(null);
  const [wpLoading, setWpLoading] = useState(false);
  const [wpError, setWpError] = useState<string | null>(null);
  const [wpStatus, setWpStatus] = useState("");
  const [wpSearchInput, setWpSearchInput] = useState("");
  const [wpSearch, setWpSearch] = useState("");
  const [wpPage, setWpPage] = useState(0);
  const [wpPageSize, setWpPageSize] = useState(20);
  const [trashingId, setTrashingId] = useState<number | null>(null);

  const { getCred } = useWpSiteCreds();
  const cred = site ? getCred(site.siteUrl) : null;
  const credSiteUrl = cred?.siteUrl ?? "";
  const credUser = cred?.user ?? "";
  const credPassword = cred?.password ?? "";
  const needsBridgeUpgrade = isBridgeBelow12(site?.pluginVersion);
  const triggerRefresh = useCallback(() => setRefreshTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setSiteLoading(true);
    callBe(WpSiteSchema, `wordpress/sites/${encodeURIComponent(siteId)}`)
      .then((res) => {
        if (!cancelled) {
          setSite(res);
          setSiteError(null);
        }
      })
      .catch((cause) => {
        if (!cancelled) setSiteError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setSiteLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [siteId, refreshTick]);

  useEffect(() => {
    const t = setTimeout(() => {
      setToolSearch(toolSearchInput);
      setToolPage(0);
    }, 280);
    return () => clearTimeout(t);
  }, [toolSearchInput]);

  useEffect(() => {
    const t = setTimeout(() => {
      setWpSearch(wpSearchInput);
      setWpPage(0);
    }, 320);
    return () => clearTimeout(t);
  }, [wpSearchInput]);

  useEffect(() => {
    let cancelled = false;
    setToolLoading(true);
    const qs = new URLSearchParams({
      siteId,
      limit: String(toolPageSize),
      offset: String(toolPage * toolPageSize),
    });
    if (toolStatus) qs.set("status", toolStatus);
    if (toolSearch.trim()) qs.set("q", toolSearch.trim());

    callBe(WpPublishPageSchema, `wordpress/publishes?${qs.toString()}`)
      .then((res) => {
        if (!cancelled) {
          setToolData(res);
          setToolError(null);
        }
      })
      .catch((cause) => {
        if (!cancelled) setToolError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setToolLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [siteId, toolStatus, toolSearch, toolPage, toolPageSize, refreshTick]);

  useEffect(() => {
    if (tab !== "wp" || !credSiteUrl || !credUser || !credPassword) return;
    let cancelled = false;
    setWpLoading(true);
    listWpSitePosts(
      { siteUrl: credSiteUrl, user: credUser, password: credPassword },
      {
        page: wpPage + 1,
        perPage: wpPageSize,
        status: wpStatus || undefined,
        search: wpSearch || undefined,
      },
    )
      .then((res) => {
        if (!cancelled) {
          setWpData(res);
          setWpError(null);
        }
      })
      .catch((cause) => {
        if (!cancelled) setWpError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setWpLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, credSiteUrl, credUser, credPassword, wpPage, wpPageSize, wpStatus, wpSearch, refreshTick]);

  async function syncOne(item: WpPublishRecord) {
    if (!cred) return;
    setSyncingIds((prev) => ({ ...prev, [item.id]: true }));
    setNotice(null);
    try {
      const live = await fetchWpPostLiveStatus(cred, item.wpPostId);
      await callBe(AnySchema, "wordpress/publishes/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          updates: [
            {
              id: item.id,
              wpStatus: live.wpStatus,
              liveUrl: live.liveUrl,
              wpPublishedAt: live.wpPublishedAt,
              articleTitle: live.articleTitle,
              slug: live.slug,
              focusKeyword: live.focusKeyword,
              rankMathScore: live.rankMathScore,
            },
          ],
        }),
      });
      setNotice(`Đã đồng bộ trạng thái và điểm WP cho bài #${item.wpPostId}.`);
      triggerRefresh();
    } catch (cause) {
      setToolError(errorMessage(cause));
    } finally {
      setSyncingIds((prev) => ({ ...prev, [item.id]: false }));
    }
  }

  async function syncAllToolPosts() {
    if (!cred || !toolData?.items.length) return;
    setSyncingAll(true);
    setNotice(null);
    setToolError(null);
    try {
      const updates = [];
      for (const item of toolData.items) {
        const live = await fetchWpPostLiveStatus(cred, item.wpPostId);
        updates.push({
          id: item.id,
          wpStatus: live.wpStatus,
          liveUrl: live.liveUrl,
          wpPublishedAt: live.wpPublishedAt,
          articleTitle: live.articleTitle,
          slug: live.slug,
          focusKeyword: live.focusKeyword,
          rankMathScore: live.rankMathScore,
        });
      }
      await callBe(AnySchema, "wordpress/publishes/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ updates }),
      });
      setNotice(`Đã đồng bộ trạng thái & điểm Rank Math cho ${updates.length} bài trên trang này.`);
      triggerRefresh();
    } catch (cause) {
      setToolError(errorMessage(cause));
    } finally {
      setSyncingAll(false);
    }
  }

  async function syncAfterQuickEdit(updated: WpLivePost, publishRecordId: string | null) {
    setNotice(`Đã cập nhật bài #${updated.id} lên WordPress.`);
    const matchRecordId =
      publishRecordId ??
      toolData?.items.find((row) => row.wpPostId === updated.id)?.id ??
      null;
    if (matchRecordId) {
      await callBe(AnySchema, "wordpress/publishes/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          updates: [
            {
              id: matchRecordId,
              wpStatus: updated.status,
              liveUrl: updated.link,
              wpPublishedAt: updated.publishedAt,
              articleTitle: updated.title,
              slug: updated.slug,
              focusKeyword: updated.rankMathFocusKeyword,
              rankMathScore: updated.rankMathScore,
            },
          ],
        }),
      }).catch(() => undefined);
    }
    triggerRefresh();
  }

  async function trashPost(post: WpLivePost) {
    if (!cred) return;
    if (!window.confirm(`Chuyển bài "${post.title}" (#${post.id}) vào thùng rác trên WordPress?`)) {
      return;
    }
    setTrashingId(post.id);
    setWpError(null);
    try {
      await trashWpPost(cred, post.id);
      setNotice(`Đã chuyển bài #${post.id} vào thùng rác trên WordPress.`);
      triggerRefresh();
    } catch (cause) {
      setWpError(errorMessage(cause));
    } finally {
      setTrashingId(null);
    }
  }

  return {
    site, siteLoading, siteError, cred, needsBridgeUpgrade,
    tab, setTab, notice, triggerRefresh,
    toolData, toolLoading, toolError, toolStatus, setToolStatus,
    toolSearchInput, setToolSearchInput, toolPage, setToolPage,
    toolPageSize, setToolPageSize, syncingIds, syncingAll,
    wpData, wpLoading, wpError, wpStatus, setWpStatus,
    wpSearchInput, setWpSearchInput, wpPage, setWpPage,
    wpPageSize, setWpPageSize, trashingId,
    syncOne, syncAllToolPosts, syncAfterQuickEdit, trashPost,
  };
}
