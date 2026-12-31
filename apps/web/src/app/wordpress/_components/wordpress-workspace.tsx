"use client"; // Multi-site WordPress management & post-publish tracker

import {
  WpPublishPageSchema,
  WpSiteSchema,
  type WpPostStatus,
  type WpPublishPage,
  type WpSite,
} from "@seo/shared";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { syncLocalCredsToServer, useWpSiteCreds } from "@/lib/domain/wp-sites";
import { SlidingTabs } from "../../_components/sliding-tabs";
import { button, primary, Problem, Shell } from "../../_components/ui";
import { SitesTab } from "./sites-tab";
import { PublishesTab } from "./publishes-tab";

const SiteListSchema = z.array(WpSiteSchema);
type TabId = "sites" | "publishes";

export function WordpressWorkspace() {
  const [tab, setTab] = useState<TabId>("sites");
  const [sites, setSites] = useState<WpSite[]>([]);
  const [sitesLoading, setSitesLoading] = useState(true);
  const [sitesError, setSitesError] = useState<string | null>(null);

  const [publishes, setPublishes] = useState<WpPublishPage | null>(null);
  const [pubLoading, setPubLoading] = useState(true);
  const [pubError, setPubError] = useState<string | null>(null);

  // Filters for Tab 2
  const [filterSiteId, setFilterSiteId] = useState("");
  const [filterStatus, setFilterStatus] = useState<"" | WpPostStatus>("");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);

  const [createSiteOpen, setCreateSiteOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [syncingShared, setSyncingShared] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const { creds, getCred, saveCred, removeCred } = useWpSiteCreds();

  const triggerRefresh = useCallback(() => {
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    callBe(SiteListSchema, "wordpress/sites")
      .then((data) => {
        if (!cancelled) {
          setSites(data);
          setSitesError(null);
        }
      })
      .catch((cause) => {
        if (!cancelled) setSitesError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setSitesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  useEffect(() => {
    let cancelled = false;
    const qs = new URLSearchParams({
      limit: String(pageSize),
      offset: String(page * pageSize),
    });
    if (filterSiteId) qs.set("siteId", filterSiteId);
    if (filterStatus) qs.set("status", filterStatus);
    if (searchQuery.trim()) qs.set("q", searchQuery.trim());

    callBe(WpPublishPageSchema, `wordpress/publishes?${qs.toString()}`)
      .then((data) => {
        if (!cancelled) {
          setPublishes(data);
          setPubError(null);
        }
      })
      .catch((cause) => {
        if (!cancelled) setPubError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setPubLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filterSiteId, filterStatus, searchQuery, page, pageSize, refreshTick]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput);
      setPage(0);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const connectedCount = sites.filter((s) => Boolean(getCred(s.siteUrl))).length;
  const sharedCount = sites.filter((s) => s.hasSharedCred).length;
  const unsyncedLocalCreds = sites
    .filter((s) => !s.hasSharedCred)
    .map((s) => getCred(s.siteUrl))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const totalPublished = publishes?.counts.total ?? sites.reduce((sum, s) => sum + s.publishedCount, 0);

  async function handleSyncLocalToShared() {
    if (unsyncedLocalCreds.length === 0) return;
    setSyncingShared(true);
    setSyncNotice(null);
    setSitesError(null);
    try {
      const saved = await syncLocalCredsToServer(unsyncedLocalCreds);
      setSyncNotice(`Đã mã hóa và đồng bộ ${saved} kết nối website lên hệ thống chung. Người khác mở vào sẽ tự kết nối sẵn.`);
      triggerRefresh();
    } catch (cause) {
      setSitesError(errorMessage(cause));
    } finally {
      setSyncingShared(false);
    }
  }

  return (
    <Shell
      title="Quản lý Website"
      description="Quản lý danh sách website chính, website vệ tinh và theo dõi toàn bộ bài viết sau khi đẩy lên WordPress."
      actions={
        <>
          <a
            href="/downloads/hupuna-seo-bridge.zip"
            download="hupuna-seo-bridge.zip"
            className={button}
          >
            Tải plugin Bridge (.zip)
          </a>
          <button
            type="button"
            className={primary}
            onClick={() => {
              setTab("sites");
              setCreateSiteOpen(true);
            }}
          >
            Thêm website
          </button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card flex flex-col gap-1">
          <span className="text-xs text-muted">Tổng website đang quản lý</span>
          <span className="text-2xl font-semibold tabular-nums text-text">{sites.length}</span>
          <span className="text-xs text-muted">
            {sites.filter((s) => s.role === "main").length} web chính · {sites.filter((s) => s.role === "satellite").length} vệ tinh
          </span>
        </div>
        <div className="card flex flex-col gap-1">
          <span className="text-xs text-muted">Đã kết nối sẵn sàng</span>
          <span className="text-2xl font-semibold tabular-nums text-text">
            {connectedCount}/{sites.length}
          </span>
          <span className="text-xs text-muted">
            {sharedCount}/{sites.length} đã lưu mã hóa dùng chung cho cả team
          </span>
        </div>
        <div className="card flex flex-col gap-1">
          <span className="text-xs text-muted">Tổng bài đã đẩy</span>
          <span className="text-2xl font-semibold tabular-nums text-text">{totalPublished}</span>
          <span className="text-xs text-muted">Lưu chung cho toàn đội ngũ</span>
        </div>
        <div className="card flex flex-col gap-1">
          <span className="text-xs text-muted">Trạng thái bài trên WP</span>
          <span className="text-2xl font-semibold tabular-nums text-ok">
            {publishes?.counts.publish ?? 0} đã đăng
          </span>
          <span className="text-xs text-muted">{publishes?.counts.draft ?? 0} bản nháp đang chờ duyệt</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SlidingTabs
          label="Chuyển mục quản lý Website"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "sites", label: "Danh sách Website", badge: sites.length, badgeLabel: `${sites.length} website` },
            { id: "publishes", label: "Bài đã đẩy", badge: totalPublished, badgeLabel: `${totalPublished} bài đã đẩy` },
          ]}
        />
      </div>

      {sitesError && <Problem message={sitesError} retry={triggerRefresh} />}

      {unsyncedLocalCreds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-raised/50 px-4 py-3 text-sm">
          <p className="text-muted">
            Có <strong className="font-semibold text-text">{unsyncedLocalCreds.length} website</strong> đã kết nối trên trình duyệt này nhưng chưa lưu lên hệ thống chung cho cả team.
          </p>
          <button
            type="button"
            className={`${primary} btn-sm`}
            disabled={syncingShared}
            onClick={() => void handleSyncLocalToShared()}
          >
            {syncingShared
              ? "Đang đồng bộ…"
              : `Đồng bộ ${unsyncedLocalCreds.length} kết nối lên hệ thống chung`}
          </button>
        </div>
      )}

      {syncNotice && (
        <p role="status" className="rounded-lg bg-ok/10 px-3 py-2 text-xs text-ok">
          {syncNotice}
        </p>
      )}

      {tab === "sites" ? (
        <SitesTab
          sites={sites}
          loading={sitesLoading}
          creds={creds}
          createOpen={createSiteOpen}
          onCloseCreate={() => setCreateSiteOpen(false)}
          onSaveCred={saveCred}
          onRemoveCred={removeCred}
          onChanged={triggerRefresh}
          onViewSitePublishes={(siteId) => {
            setFilterSiteId(siteId);
            setFilterStatus("");
            setPage(0);
            setTab("publishes");
          }}
        />
      ) : (
        <PublishesTab
          sites={sites}
          data={publishes}
          loading={pubLoading}
          error={pubError}
          filterSiteId={filterSiteId}
          filterStatus={filterStatus}
          searchInput={searchInput}
          page={page}
          pageSize={pageSize}
          getCred={getCred}
          onFilterSiteId={(next) => {
            setFilterSiteId(next);
            setPage(0);
          }}
          onFilterStatus={(next) => {
            setFilterStatus(next);
            setPage(0);
          }}
          onSearchInput={setSearchInput}
          onPageChange={setPage}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPage(0);
          }}
          onRefresh={triggerRefresh}
        />
      )}
    </Shell>
  );
}
