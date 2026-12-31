"use client"; // Tab 2: Post-publish tracker across all company WordPress sites with live WP status sync.

import type { WpPostStatus, WpPublishPage, WpPublishRecord, WpSite } from "@seo/shared";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { z } from "zod";
import { callBe, errorMessage } from "@/lib/api/be-client";
import {
  fetchWpPostLiveStatus,
  WP_ROLE_LABEL,
  WP_STATUS_META,
} from "@/lib/domain/wp-sites";
import type { WebsiteLogin } from "@/app/writing/[id]/_utils/publish/website-login";
import { Modal } from "../../_components/modal";
import { button, EmptyState, field, Pagination, primary, Problem, Spinner } from "../../_components/ui";
import { SeoScoreBadge } from "../[siteId]/_components/seo-score-badge";

const AnySchema = z.unknown();

type Props = {
  sites: WpSite[];
  data: WpPublishPage | null;
  loading: boolean;
  error: string | null;
  filterSiteId: string;
  filterStatus: "" | WpPostStatus;
  searchInput: string;
  page: number;
  pageSize: number;
  getCred: (siteUrl: string | null | undefined) => WebsiteLogin | null;
  onFilterSiteId: (siteId: string) => void;
  onFilterStatus: (status: "" | WpPostStatus) => void;
  onSearchInput: (value: string) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onRefresh: () => void;
};

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

type PublishActionMenuProps = {
  item: WpPublishRecord;
  isLive: boolean;
  hasCred: boolean;
  syncing: boolean;
  onCopy: () => void;
  onSync: () => void;
  onDelete: () => void;
};

function PublishActionMenu({
  item,
  isLive,
  hasCred,
  syncing,
  onCopy,
  onSync,
  onDelete,
}: PublishActionMenuProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function updatePosition() {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuWidth = 208;
      const menuHeight = isLive ? 204 : 168;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < menuHeight + 12 && rect.top > menuHeight + 12
          ? rect.top - menuHeight - 6
          : rect.bottom + 6;
      const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12));
      setPos({ top, left });
    }

    updatePosition();

    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handleCloseOnScroll() {
      setOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleCloseOnScroll, true);
    window.addEventListener("resize", handleCloseOnScroll);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleCloseOnScroll, true);
      window.removeEventListener("resize", handleCloseOnScroll);
    };
  }, [open, isLive]);

  const itemClass =
    "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-text transition-colors hover:bg-raised disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${button} btn-sm px-2`}
        aria-label={`Thao tác khác cho bài #${item.wpPostId}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true">
          <circle cx="3.25" cy="8" r="1.25" />
          <circle cx="8" cy="8" r="1.25" />
          <circle cx="12.75" cy="8" r="1.25" />
        </svg>
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Menu thao tác bài #${item.wpPostId}`}
            style={{ top: pos.top, left: pos.left }}
            className="fixed z-50 w-52 rounded-xl border border-line bg-surface p-1.5 shadow-lg"
          >
            {isLive && (
              <a
                role="menuitem"
                href={item.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={itemClass}
                onClick={() => setOpen(false)}
              >
                <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M6.5 3.5H3.5v9h9v-3" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Xem bài live
              </a>
            )}
            {(item.liveUrl || item.editUrl) && (
              <button
                type="button"
                role="menuitem"
                className={itemClass}
                onClick={() => {
                  setOpen(false);
                  onCopy();
                }}
              >
                <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1.5" />
                  <path d="M3.5 10.5H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h6.5a1 1 0 0 1 1 1v.5" strokeLinecap="round" />
                </svg>
                {isLive ? "Copy link live" : "Copy link"}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className={itemClass}
              disabled={!hasCred || syncing}
              title={
                hasCred
                  ? "Kiểm tra trạng thái mới nhất từ WordPress"
                  : "Cần kết nối tài khoản site này ở tab Danh sách Website"
              }
              onClick={() => {
                setOpen(false);
                onSync();
              }}
            >
              <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M13 8a5 5 0 0 1-8.5 3.5M3 8a5 5 0 0 1 8.5-3.5" strokeLinecap="round" />
                <path d="M11.5 2.5v2.3H9.2M4.5 13.5v-2.3h2.3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {syncing ? "Đang đồng bộ…" : "Đồng bộ trạng thái"}
            </button>

            <div className="my-1 border-t border-line" />

            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger transition-colors hover:bg-raised"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Gỡ khỏi lịch sử
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}

export function PublishesTab({
  sites,
  data,
  loading,
  error,
  filterSiteId,
  filterStatus,
  searchInput,
  page,
  pageSize,
  getCred,
  onFilterSiteId,
  onFilterStatus,
  onSearchInput,
  onPageChange,
  onPageSizeChange,
  onRefresh,
}: Props) {
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingRowId, setSyncingRowId] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<WpPublishRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const items = data?.items ?? [];

  async function syncRecords(records: WpPublishRecord[], singleId?: string) {
    if (records.length === 0) return;
    if (singleId) setSyncingRowId(singleId);
    else setSyncingAll(true);
    setSyncNotice(null);
    setSyncError(null);

    const updates: {
      id: string;
      wpStatus: WpPostStatus;
      liveUrl?: string;
      wpPublishedAt?: string | null;
      articleTitle?: string;
      slug?: string;
      focusKeyword?: string;
      rankMathScore?: number | null;
    }[] = [];
    let skippedNoCred = 0;
    let failedCount = 0;
    let firstError = "";

    for (const rec of records) {
      const cred = getCred(rec.siteUrl);
      if (!cred) {
        skippedNoCred += 1;
        continue;
      }
      try {
        const fresh = await fetchWpPostLiveStatus(cred, rec.wpPostId);
        updates.push({
          id: rec.id,
          wpStatus: fresh.wpStatus,
          liveUrl: fresh.liveUrl,
          wpPublishedAt: fresh.wpPublishedAt,
          articleTitle: fresh.articleTitle,
          slug: fresh.slug,
          focusKeyword: fresh.focusKeyword,
          rankMathScore: fresh.rankMathScore,
        });
      } catch (cause) {
        failedCount += 1;
        if (!firstError) firstError = errorMessage(cause);
      }
    }

    try {
      if (updates.length > 0) {
        await callBe(AnySchema, "wordpress/publishes/sync", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ updates }),
        });
        onRefresh();
      }
      if (updates.length > 0) {
        const parts = [`Đã đồng bộ trạng thái ${updates.length} bài từ WordPress.`];
        if (skippedNoCred > 0) parts.push(`Bỏ qua ${skippedNoCred} bài do chưa kết nối tài khoản site trên máy này.`);
        if (failedCount > 0) parts.push(`${failedCount} bài gặp lỗi khi kiểm tra.`);
        setSyncNotice(parts.join(" "));
      } else if (skippedNoCred > 0 && failedCount === 0) {
        setSyncError("Chưa có tài khoản WordPress nào được kết nối trên máy này cho các bài đang hiển thị. Hãy sang tab Danh sách Website để kết nối.");
      } else if (firstError) {
        setSyncError(firstError);
      }
    } catch (cause) {
      setSyncError(errorMessage(cause));
    } finally {
      setSyncingAll(false);
      setSyncingRowId(null);
    }
  }

  async function handleCopyUrl(rec: WpPublishRecord) {
    const target = rec.liveUrl || rec.editUrl;
    try {
      await navigator.clipboard.writeText(target);
      setSyncError(null);
      setSyncNotice(`Đã copy link bài #${rec.wpPostId} (${rec.siteName}).`);
    } catch {
      setSyncError("Trình duyệt không cho phép copy tự động.");
    }
  }

  async function handleDeleteRecord() {
    if (!deletingRecord) return;
    setDeleting(true);
    setSyncError(null);
    try {
      await callBe(AnySchema, `wordpress/publishes/${deletingRecord.id}`, { method: "DELETE" });
      setDeletingRecord(null);
      onRefresh();
    } catch (cause) {
      setSyncError(errorMessage(cause));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="card flex flex-col gap-4" aria-label="Danh sách bài đã đẩy lên WordPress">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <input
            type="search"
            className={`${field} min-w-[220px] max-w-xs flex-1`}
            value={searchInput}
            onChange={(e) => onSearchInput(e.target.value)}
            placeholder="Tìm tiêu đề, từ khóa, slug, website…"
            aria-label="Tìm bài đã đẩy"
          />
          <select
            className={`${field} field-auto`}
            value={filterSiteId}
            onChange={(e) => onFilterSiteId(e.target.value)}
            aria-label="Lọc theo website"
          >
            <option value="">Tất cả website</option>
            {sites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name} ({WP_ROLE_LABEL[site.role]})
              </option>
            ))}
          </select>
          <select
            className={`${field} field-auto`}
            value={filterStatus}
            onChange={(e) => onFilterStatus(e.target.value as "" | WpPostStatus)}
            aria-label="Lọc theo trạng thái trên WordPress"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="draft">Bản nháp</option>
            <option value="publish">Đã xuất bản</option>
            <option value="pending">Chờ duyệt</option>
            <option value="future">Hẹn giờ đăng</option>
            <option value="trash">Trong thùng rác</option>
            <option value="deleted">Đã xóa trên WP</option>
          </select>
        </div>

        <button
          type="button"
          className={primary}
          disabled={syncingAll || items.length === 0}
          onClick={() => void syncRecords(items)}
        >
          {syncingAll ? "Đang đồng bộ…" : "Đồng bộ trạng thái từ WP"}
        </button>
      </div>

      {syncNotice && (
        <p role="status" className="rounded-lg bg-ok/8 px-3 py-2 text-sm text-ok">
          {syncNotice}
        </p>
      )}
      {syncError && <Problem message={syncError} />}
      {error && <Problem message={error} retry={onRefresh} />}

      {loading && !data ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted">
          <Spinner label="Đang tải danh sách bài đã đẩy" />
          <span>Đang tải danh sách bài đã đẩy…</span>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Chưa có bài viết nào trong danh sách"
          description={
            filterSiteId || filterStatus || searchInput
              ? "Không có bài phù hợp bộ lọc hiện tại. Thử xóa bớt điều kiện lọc."
              : "Mở một bài đã duyệt trong mục Bài viết và đẩy lên WordPress, lịch sử sẽ tự động ghi nhận ở đây."
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="table w-full">
              <thead>
                <tr>
                  <th className="whitespace-nowrap">Bài viết</th>
                  <th className="whitespace-nowrap">Website đích</th>
                  <th className="whitespace-nowrap">Trạng thái WP</th>
                  <th className="whitespace-nowrap">Điểm WP</th>
                  <th className="whitespace-nowrap">Cập nhật</th>
                  <th className="whitespace-nowrap text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const statusMeta = WP_STATUS_META[item.wpStatus];
                  const isLive = item.wpStatus === "publish" && Boolean(item.liveUrl);
                  const hasCred = Boolean(getCred(item.siteUrl));
                  const isRowSyncing = syncingRowId === item.id || syncingAll;

                  return (
                    <tr key={item.id}>
                      <td className="min-w-[260px] max-w-[360px] align-middle">
                        <div className="flex flex-col gap-0.5">
                          <Link
                            href={`/writing/${item.articleId}`}
                            className="line-clamp-2 font-semibold text-text hover:text-accent hover:underline"
                            title={item.articleTitle}
                          >
                            {item.articleTitle}
                          </Link>
                          <div className="flex items-center gap-1.5 text-xs text-muted">
                            {item.focusKeyword && (
                              <span className="truncate max-w-[220px]" title={item.focusKeyword}>
                                {item.focusKeyword}
                              </span>
                            )}
                            {item.focusKeyword && <span aria-hidden="true">·</span>}
                            <span className="shrink-0 tabular-nums">#{item.wpPostId}</span>
                          </div>
                        </div>
                      </td>

                      <td className="min-w-[200px] align-middle">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <Link
                              href={`/wordpress/${item.siteId}`}
                              className="text-sm font-medium text-text hover:text-accent hover:underline"
                            >
                              {item.siteName}
                            </Link>
                            <span className="shrink-0 rounded bg-raised px-1.5 py-0.5 text-xs text-muted">
                              {WP_ROLE_LABEL[item.siteRole]}
                            </span>
                          </div>
                          <span className="truncate max-w-[220px] text-xs text-muted">
                            {item.categoryName || getHostname(item.siteUrl)}
                          </span>
                        </div>
                      </td>

                      <td className="whitespace-nowrap align-middle">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${statusMeta.className}`}>
                            {statusMeta.label}
                          </span>
                          <span className="text-xs text-muted tabular-nums">
                            {item.lastSyncedAt ? formatDateTime(item.lastSyncedAt) : "Chưa đồng bộ"}
                          </span>
                        </div>
                      </td>

                      <td className="whitespace-nowrap align-middle">
                        <SeoScoreBadge score={item.rankMathScore} />
                      </td>

                      <td className="whitespace-nowrap align-middle text-xs text-muted">
                        <div className="flex flex-col gap-0.5 tabular-nums">
                          <span className="text-text">{formatDateTime(item.updatedAt)}</span>
                          {item.pushedBy && (
                            <span className="truncate max-w-[150px]" title={item.pushedBy}>
                              {item.pushedBy}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="whitespace-nowrap align-middle text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <a
                            href={item.editUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`${button} btn-sm whitespace-nowrap`}
                          >
                            Mở sửa WP
                          </a>
                          <PublishActionMenu
                            item={item}
                            isLive={isLive}
                            hasCred={hasCred}
                            syncing={isRowSyncing}
                            onCopy={() => void handleCopyUrl(item)}
                            onSync={() => void syncRecords([item], item.id)}
                            onDelete={() => setDeletingRecord(item)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Pagination
            total={data?.total ?? 0}
            page={page}
            pageSize={pageSize}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
          />
        </>
      )}

      {deletingRecord && (
        <Modal
          title="Gỡ bản ghi khỏi lịch sử?"
          description={`Chỉ xóa dòng theo dõi bài #${deletingRecord.wpPostId} trong Tool SEO, không xóa bài viết đang có trên ${deletingRecord.siteName}.`}
          onClose={() => !deleting && setDeletingRecord(null)}
        >
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={button} disabled={deleting} onClick={() => setDeletingRecord(null)}>
              Hủy
            </button>
            <button
              type="button"
              className={`${button} text-danger`}
              disabled={deleting}
              onClick={() => void handleDeleteRecord()}
            >
              {deleting ? "Đang gỡ…" : "Gỡ khỏi danh sách"}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
