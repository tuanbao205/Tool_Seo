"use client"; // Compact table of articles pushed from Tool SEO to this WordPress site.

import type { WpPostStatus, WpPublishPage, WpPublishRecord } from "@seo/shared";
import Link from "next/link";
import { WP_STATUS_META } from "@/lib/domain/wp-sites";
import { button, EmptyState, field, Pagination, Problem, Spinner } from "../../../_components/ui";
import { RowActionMenu, type RowMenuAction } from "./row-action-menu";
import { SeoScoreBadge } from "./seo-score-badge";

type Props = {
  data: WpPublishPage | null;
  loading: boolean;
  error: string | null;
  hasCred: boolean;
  needsBridgeUpgrade: boolean;
  filterStatus: "" | WpPostStatus;
  searchInput: string;
  page: number;
  pageSize: number;
  syncingIds: Record<string, boolean>;
  onFilterStatus: (next: "" | WpPostStatus) => void;
  onSearchInput: (next: string) => void;
  onPageChange: (next: number) => void;
  onPageSizeChange: (next: number) => void;
  onQuickEdit: (item: WpPublishRecord) => void;
  onSyncOne: (item: WpPublishRecord) => void;
  onRefresh: () => void;
};

function formatTime(iso: string | null): string {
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

export function ToolPostsTable({
  data,
  loading,
  error,
  hasCred,
  needsBridgeUpgrade,
  filterStatus,
  searchInput,
  page,
  pageSize,
  syncingIds,
  onFilterStatus,
  onSearchInput,
  onPageChange,
  onPageSizeChange,
  onQuickEdit,
  onSyncOne,
  onRefresh,
}: Props) {
  const items = data?.items ?? [];

  return (
    <section className="card flex flex-col gap-4" aria-label="Bài đẩy từ Tool SEO">
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="search"
          className={`${field} max-w-xs`}
          placeholder="Tìm tiêu đề, từ khóa, slug…"
          value={searchInput}
          onChange={(e) => onSearchInput(e.target.value)}
        />
        <select
          className={`${field} field-auto`}
          aria-label="Lọc trạng thái bài"
          value={filterStatus}
          onChange={(e) => onFilterStatus(e.target.value as "" | WpPostStatus)}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="publish">Đã xuất bản</option>
          <option value="draft">Bản nháp</option>
          <option value="pending">Chờ duyệt</option>
          <option value="future">Hẹn giờ đăng</option>
          <option value="trash">Trong thùng rác</option>
        </select>
      </div>

      {error && <Problem message={error} retry={onRefresh} />}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted">
          <Spinner /> Đang tải bài đã đẩy…
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Chưa có bài nào đẩy từ Tool SEO lên website này"
          description="Khi bạn đẩy bài từ trang Viết bài hoặc Chiến dịch vệ tinh lên website này, danh sách sẽ hiện tại đây."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr>
                <th className="whitespace-nowrap">Bài viết</th>
                <th className="whitespace-nowrap">Trạng thái</th>
                <th className="whitespace-nowrap">Điểm SEO</th>
                <th className="whitespace-nowrap">Đồng bộ</th>
                <th className="whitespace-nowrap text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const statusMeta = WP_STATUS_META[item.wpStatus];
                const syncing = Boolean(syncingIds[item.id]);
                const isLive = item.wpStatus === "publish" && Boolean(item.liveUrl);

                const menuActions: RowMenuAction[] = [
                  { kind: "link", label: "Sửa bài trong Tool", href: `/writing/${item.articleId}` },
                  { kind: "link", label: "Mở sửa trên WP Admin", href: item.editUrl, external: true },
                  ...(isLive
                    ? [{ kind: "link" as const, label: "Xem bài đã đăng", href: item.liveUrl, external: true }]
                    : []),
                  {
                    kind: "button",
                    label: syncing ? "Đang đồng bộ…" : "Đồng bộ trạng thái & điểm",
                    disabled: !hasCred || syncing,
                    dividerBefore: true,
                    onClick: () => onSyncOne(item),
                  },
                ];

                return (
                  <tr key={item.id}>
                    <td className="min-w-[280px] max-w-[420px] align-middle">
                      <div className="flex flex-col gap-0.5">
                        <Link
                          href={`/writing/${item.articleId}`}
                          className="line-clamp-1 font-semibold text-text hover:text-accent hover:underline"
                          title={item.articleTitle}
                        >
                          {item.articleTitle}
                        </Link>
                        <div className="flex items-center gap-1.5 text-xs text-muted">
                          <span className="shrink-0 tabular-nums">#{item.wpPostId}</span>
                          {item.focusKeyword && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-[240px]" title={item.focusKeyword}>
                                {item.focusKeyword}
                              </span>
                            </>
                          )}
                          {!item.focusKeyword && item.slug && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-[240px]" title={`/${item.slug}`}>
                                /{item.slug}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="whitespace-nowrap align-middle">
                      <span className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${statusMeta.className}`}>
                        {statusMeta.label}
                      </span>
                    </td>

                    <td className="whitespace-nowrap align-middle">
                      <SeoScoreBadge
                        score={item.rankMathScore}
                        needsBridgeUpgrade={needsBridgeUpgrade && item.rankMathScore === null}
                      />
                    </td>

                    <td className="whitespace-nowrap align-middle text-xs text-muted">
                      <div className="flex flex-col gap-0.5 tabular-nums">
                        <span className="text-text">{formatTime(item.lastSyncedAt ?? item.updatedAt)}</span>
                        {item.pushedBy && (
                          <span className="truncate max-w-[140px]" title={item.pushedBy}>
                            {item.pushedBy}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="whitespace-nowrap align-middle text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          className={`${button} btn-sm whitespace-nowrap`}
                          disabled={!hasCred || item.wpStatus === "deleted"}
                          title={hasCred ? "Sửa tiêu đề, trạng thái, Rank Math SEO" : "Cần kết nối website trước"}
                          onClick={() => onQuickEdit(item)}
                        >
                          Sửa nhanh
                        </button>
                        <RowActionMenu
                          ariaLabel={`Thao tác khác cho bài #${item.wpPostId}`}
                          actions={menuActions}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {data && data.total > 0 && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={data.total}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      )}
    </section>
  );
}
