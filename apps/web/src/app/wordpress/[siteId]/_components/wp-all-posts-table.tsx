"use client"; // Compact live table of all WordPress posts fetched directly from the connected website.

import type { WpPostStatus } from "@seo/shared";
import { WP_STATUS_META } from "@/lib/domain/wp-sites";
import type { WpLivePost, WpSitePostsPage } from "@/lib/domain/wp-posts";
import { button, EmptyState, field, Pagination, Problem, Spinner } from "../../../_components/ui";
import { RowActionMenu, type RowMenuAction } from "./row-action-menu";
import { SeoScoreBadge } from "./seo-score-badge";

type Props = {
  data: WpSitePostsPage | null;
  loading: boolean;
  error: string | null;
  hasCred: boolean;
  filterStatus: string;
  searchInput: string;
  page: number;
  pageSize: number;
  trashingId: number | null;
  onFilterStatus: (next: string) => void;
  onSearchInput: (next: string) => void;
  onPageChange: (next: number) => void;
  onPageSizeChange: (next: number) => void;
  onQuickEdit: (post: WpLivePost) => void;
  onTrash: (post: WpLivePost) => void;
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

export function WpAllPostsTable({
  data,
  loading,
  error,
  hasCred,
  filterStatus,
  searchInput,
  page,
  pageSize,
  trashingId,
  onFilterStatus,
  onSearchInput,
  onPageChange,
  onPageSizeChange,
  onQuickEdit,
  onTrash,
  onRefresh,
}: Props) {
  if (!hasCred) {
    return (
      <section className="card">
        <EmptyState
          title="Website chưa kết nối Mật khẩu ứng dụng"
          description="Hãy quay lại Danh sách Website và bấm Kết nối để xem và sửa toàn bộ bài viết đang có trên WordPress."
        />
      </section>
    );
  }

  const items = data?.items ?? [];

  return (
    <section className="card flex flex-col gap-4" aria-label="Tất cả bài trên WordPress">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="search"
            className={`${field} max-w-xs`}
            placeholder="Tìm bài trực tiếp trên WP…"
            value={searchInput}
            onChange={(e) => onSearchInput(e.target.value)}
          />
          <select
            className={`${field} field-auto`}
            aria-label="Lọc trạng thái bài trên WP"
            value={filterStatus}
            onChange={(e) => onFilterStatus(e.target.value)}
          >
            <option value="">Tất cả (trừ thùng rác)</option>
            <option value="publish">Đã xuất bản</option>
            <option value="draft">Bản nháp</option>
            <option value="pending">Chờ duyệt</option>
            <option value="future">Hẹn giờ đăng</option>
            <option value="private">Riêng tư</option>
          </select>
        </div>
        <button type="button" className={`${button} btn-sm`} onClick={onRefresh} disabled={loading}>
          {loading ? "Đang tải…" : "Tải lại từ WP"}
        </button>
      </div>

      {error && <Problem message={error} retry={onRefresh} />}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted">
          <Spinner /> Đang tải danh sách bài viết từ WordPress…
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Không tìm thấy bài viết nào trên WordPress"
          description="Thử bỏ bộ lọc hoặc tìm bằng từ khóa khác."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr>
                <th className="whitespace-nowrap">Bài viết</th>
                <th className="whitespace-nowrap">Trạng thái</th>
                <th className="whitespace-nowrap">Điểm SEO</th>
                <th className="whitespace-nowrap">Cập nhật</th>
                <th className="whitespace-nowrap text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {items.map((post) => {
                const statusKey: WpPostStatus = post.status;
                const statusMeta = WP_STATUS_META[statusKey];
                const isLive = post.status === "publish" && Boolean(post.link);
                const trashing = trashingId === post.id;

                const menuActions: RowMenuAction[] = [
                  { kind: "link", label: "Mở sửa trên WP Admin", href: post.editUrl, external: true },
                  ...(isLive
                    ? [{ kind: "link" as const, label: "Xem bài đã đăng", href: post.link, external: true }]
                    : []),
                  ...(post.link
                    ? [
                        {
                          kind: "button" as const,
                          label: "Sao chép link bài",
                          onClick: () => void navigator.clipboard?.writeText(post.link),
                        },
                      ]
                    : []),
                  {
                    kind: "button",
                    label: trashing ? "Đang chuyển…" : "Chuyển vào thùng rác",
                    disabled: trashing,
                    danger: true,
                    dividerBefore: true,
                    onClick: () => onTrash(post),
                  },
                ];

                return (
                  <tr key={post.id}>
                    <td className="min-w-[280px] max-w-[440px] align-middle">
                      <div className="flex flex-col gap-0.5">
                        <button
                          type="button"
                          onClick={() => onQuickEdit(post)}
                          className="line-clamp-1 w-fit max-w-full text-left font-semibold text-text hover:text-accent hover:underline"
                          title={post.title}
                        >
                          {post.title}
                        </button>
                        <div className="flex items-center gap-1.5 text-xs text-muted">
                          <span className="shrink-0 tabular-nums">#{post.id}</span>
                          {post.rankMathFocusKeyword ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-[260px]" title={post.rankMathFocusKeyword}>
                                {post.rankMathFocusKeyword}
                              </span>
                            </>
                          ) : post.slug ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-[260px]" title={`/${post.slug}`}>
                                /{post.slug}
                              </span>
                            </>
                          ) : null}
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
                        score={post.rankMathScore}
                        needsBridgeUpgrade={!post.hasScoreMetaField}
                      />
                    </td>

                    <td className="whitespace-nowrap align-middle text-xs tabular-nums text-muted">
                      {formatTime(post.modifiedAt ?? post.publishedAt)}
                    </td>

                    <td className="whitespace-nowrap align-middle text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          className={`${button} btn-sm whitespace-nowrap`}
                          onClick={() => onQuickEdit(post)}
                        >
                          Sửa nhanh
                        </button>
                        <RowActionMenu
                          ariaLabel={`Thao tác khác cho bài #${post.id}`}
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
