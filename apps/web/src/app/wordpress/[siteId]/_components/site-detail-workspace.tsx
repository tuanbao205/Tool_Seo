"use client"; // Per-website detail workspace showing pushed Tool SEO posts, live WP posts, Rank Math scores, and quick edit.

import Link from "next/link";
import { useState } from "react";
import type { WpLivePost } from "@/lib/domain/wp-posts";
import { WP_ROLE_LABEL } from "@/lib/domain/wp-sites";
import { SlidingTabs } from "../../../_components/sliding-tabs";
import { button, primary, Problem, Shell, Spinner } from "../../../_components/ui";
import { SiteDetailSummary } from "./site-detail-summary";
import { ToolPostsTable } from "./tool-posts-table";
import { useSiteDetail } from "./use-site-detail";
import { WpAllPostsTable } from "./wp-all-posts-table";
import { WpPostQuickEditModal } from "./wp-post-quick-edit-modal";

export function SiteDetailWorkspace({ siteId }: { siteId: string }) {
  const state = useSiteDetail(siteId);
  const [editPostId, setEditPostId] = useState<number | null>(null);
  const [editInitial, setEditInitial] = useState<WpLivePost | null>(null);
  const [editPublishRecordId, setEditPublishRecordId] = useState<string | null>(null);

  if (state.siteLoading && !state.site) {
    return (
      <Shell title="Đang tải website…">
        <div className="flex items-center gap-2 py-8 text-sm text-muted">
          <Spinner /> Đang tải thông tin website…
        </div>
      </Shell>
    );
  }

  if (state.siteError || !state.site) {
    return (
      <Shell
        title="Không tìm thấy website"
        actions={
          <Link href="/wordpress" className={button}>
            ← Quay lại Quản lý Website
          </Link>
        }
      >
        <Problem message={state.siteError ?? "Website không tồn tại."} retry={state.triggerRefresh} />
      </Shell>
    );
  }

  const { site } = state;
  const wpAdminUrl = new URL("/wp-admin/edit.php", site.siteUrl).toString();

  return (
    <Shell
      title={site.name}
      description={`${new URL(site.siteUrl).hostname} · ${WP_ROLE_LABEL[site.role]}${site.topic ? ` · ${site.topic}` : ""}`}
      actions={
        <>
          <Link href="/wordpress" className={button}>
            ← Danh sách Website
          </Link>
          <a href={wpAdminUrl} target="_blank" rel="noopener noreferrer" className={button}>
            Mở WP Admin ↗
          </a>
          {state.tab === "tool" && (
            <button
              type="button"
              className={primary}
              disabled={!state.cred || state.syncingAll || !state.toolData?.items.length}
              onClick={() => void state.syncAllToolPosts()}
            >
              {state.syncingAll ? "Đang đồng bộ WP…" : "Đồng bộ điểm & trạng thái"}
            </button>
          )}
        </>
      }
    >
      <SiteDetailSummary
        site={site}
        toolData={state.toolData}
        cred={state.cred}
        needsBridgeUpgrade={state.needsBridgeUpgrade}
      />

      {state.notice && (
        <p role="status" className="rounded-lg bg-ok/10 px-3 py-2 text-xs text-ok">
          {state.notice}
        </p>
      )}

      <SlidingTabs
        label="Chế độ xem bài viết của website"
        value={state.tab}
        onChange={state.setTab}
        tabs={[
          {
            id: "tool",
            label: "Bài đẩy từ Tool",
            badge: state.toolData?.counts.total ?? site.publishedCount,
            badgeLabel: `${state.toolData?.counts.total ?? site.publishedCount} bài đẩy từ Tool`,
          },
          {
            id: "wp",
            label: "Tất cả bài trên WordPress",
            badge: state.wpData?.total,
            badgeLabel: state.wpData ? `${state.wpData.total} bài trên WordPress` : undefined,
          },
        ]}
      />

      {state.tab === "tool" ? (
        <ToolPostsTable
          data={state.toolData}
          loading={state.toolLoading}
          error={state.toolError}
          hasCred={Boolean(state.cred)}
          needsBridgeUpgrade={state.needsBridgeUpgrade}
          filterStatus={state.toolStatus}
          searchInput={state.toolSearchInput}
          page={state.toolPage}
          pageSize={state.toolPageSize}
          syncingIds={state.syncingIds}
          onFilterStatus={(next) => {
            state.setToolStatus(next);
            state.setToolPage(0);
          }}
          onSearchInput={state.setToolSearchInput}
          onPageChange={state.setToolPage}
          onPageSizeChange={(next) => {
            state.setToolPageSize(next);
            state.setToolPage(0);
          }}
          onQuickEdit={(item) => {
            setEditPublishRecordId(item.id);
            setEditInitial(null);
            setEditPostId(item.wpPostId);
          }}
          onSyncOne={(item) => void state.syncOne(item)}
          onRefresh={state.triggerRefresh}
        />
      ) : (
        <WpAllPostsTable
          data={state.wpData}
          loading={state.wpLoading}
          error={state.wpError}
          hasCred={Boolean(state.cred)}
          filterStatus={state.wpStatus}
          searchInput={state.wpSearchInput}
          page={state.wpPage}
          pageSize={state.wpPageSize}
          trashingId={state.trashingId}
          onFilterStatus={(next) => {
            state.setWpStatus(next);
            state.setWpPage(0);
          }}
          onSearchInput={state.setWpSearchInput}
          onPageChange={state.setWpPage}
          onPageSizeChange={(next) => {
            state.setWpPageSize(next);
            state.setWpPage(0);
          }}
          onQuickEdit={(post) => {
            setEditPublishRecordId(null);
            setEditInitial(post);
            setEditPostId(post.id);
          }}
          onTrash={(post) => void state.trashPost(post)}
          onRefresh={state.triggerRefresh}
        />
      )}

      <WpPostQuickEditModal
        open={editPostId !== null}
        login={state.cred}
        wpPostId={editPostId}
        initialPost={editInitial}
        forceDraft={site.forceDraft}
        onClose={() => {
          setEditPostId(null);
          setEditInitial(null);
          setEditPublishRecordId(null);
        }}
        onSaved={(updated) => void state.syncAfterQuickEdit(updated, editPublishRecordId)}
      />
    </Shell>
  );
}
