"use client";

import { WpCampaignPageSchema, WpSiteSchema, type WpCampaign, type WpSite } from "@seo/shared";
import Link from "next/link";
import { useEffect, useState } from "react";
import { z } from "zod";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { useList, useLoad } from "@/lib/hooks/use-load";
import { button, Card, Pagination, primary, Problem, Spinner } from "../../../_components/ui";

const SiteListSchema = z.array(WpSiteSchema);
const DeleteResultSchema = z.object({ deleted: z.literal(true), id: z.string() });

function campaignListPath(limit: number, offset: number, q: string): string {
  const qs = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (q.trim()) qs.set("q", q.trim());
  return `wordpress/campaigns?${qs.toString()}`;
}

export function CampaignList() {
  const [pageSize, setPageSize] = useState(10);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const sites = useList(SiteListSchema, "wordpress/sites");
  const { data, error, reload } = useLoad(
    WpCampaignPageSchema,
    campaignListPath(pageSize, offset, debouncedQuery),
  );

  const siteMap = new Map<string, WpSite>((sites.data ?? []).map((s) => [s.id, s]));

  async function handleDelete(campaign: WpCampaign) {
    if (!window.confirm(`Xóa chiến dịch "${campaign.name}"? Các bài viết đã tạo trong mục Bài viết vẫn được giữ nguyên.`)) {
      return;
    }
    setDeletingId(campaign.id);
    setActionError(null);
    try {
      await callBe(DeleteResultSchema, `wordpress/campaigns/${encodeURIComponent(campaign.id)}`, {
        method: "DELETE",
      });
      reload();
    } catch (cause) {
      setActionError(errorMessage(cause));
    } finally {
      setDeletingId(null);
    }
  }

  if (error) return <Problem message={error} retry={reload} />;
  if (!data) return <Spinner />;

  if (data.total === 0 && !debouncedQuery) {
    return (
      <Card title="Chiến dịch phủ từ khóa đa site">
        <p className="text-sm text-muted">
          Tạo chiến dịch từ một từ khóa chính: hệ thống tự gợi ý từ khóa phụ từ Google Việt Nam + AI (hoặc dán danh sách có sẵn), chia mỗi bài một góc độc lập vào từng website chính/vệ tinh rồi đẩy lên WordPress.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link className={primary} href="/writing/batches/campaigns/new">
            Tạo chiến dịch mới
          </Link>
          <Link className={button} href="/wordpress">
            Quản lý Website
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <Card title="Chiến dịch đa site gần đây">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOffset(0);
          }}
          placeholder="Tìm theo tên chiến dịch hoặc từ khóa…"
          aria-label="Tìm chiến dịch"
          className="field field-auto"
        />
        <span className="text-xs text-muted">{data.total} chiến dịch</span>
      </div>

      {actionError && <Problem message={actionError} />}
      {data.total === 0 && <p className="text-sm text-muted">Không tìm thấy chiến dịch phù hợp.</p>}

      {data.items.length > 0 && (
        <ul className="divide-y divide-line">
          {data.items.map((campaign) => {
            const totalItems = campaign.items.length;
            const createdCount = campaign.items.filter((i) => i.articleId !== null).length;
            const pushedCount = campaign.items.filter((i) => Boolean(i.wpPublishId)).length;
            const distinctSiteIds = [...new Set(campaign.items.map((i) => i.targetSiteId).filter((v): v is string => Boolean(v)))];
            const siteNames = distinctSiteIds
              .map((id) => siteMap.get(id)?.name)
              .filter((name): name is string => Boolean(name));

            return (
              <li key={campaign.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <Link
                  href={`/writing/batches/campaigns/${encodeURIComponent(campaign.id)}`}
                  className="flex min-w-0 flex-1 flex-col gap-1 rounded px-2 py-1 hover:bg-raised"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-text">{campaign.name}</span>
                    <span className="rounded bg-raised px-2 py-0.5 text-xs text-muted">
                      Khóa chính: {campaign.mainKeyword}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <span>
                      {createdCount}/{totalItems} bài đã tạo
                    </span>
                    <span>{pushedCount}/{totalItems} bài đã đẩy WP</span>
                    <span>
                      {distinctSiteIds.length > 0
                        ? `Phân bổ ${distinctSiteIds.length} site${siteNames.length ? `: ${siteNames.slice(0, 3).join(", ")}${siteNames.length > 3 ? "…" : ""}` : ""}`
                        : "Chưa gán website"}
                    </span>
                    <span>{new Date(campaign.updatedAt).toLocaleString("vi-VN")}</span>
                  </div>
                </Link>

                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/writing/batches/campaigns/${encodeURIComponent(campaign.id)}`}
                    className={`${button} btn-sm`}
                  >
                    Chi tiết
                  </Link>
                  <button
                    type="button"
                    className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted hover:border-danger/50 hover:text-danger disabled:opacity-50"
                    disabled={deletingId === campaign.id}
                    onClick={() => void handleDelete(campaign)}
                  >
                    {deletingId === campaign.id ? "Đang xóa…" : "Xóa"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Pagination
        total={data.total}
        page={Math.floor(offset / pageSize)}
        pageSize={pageSize}
        onPageChange={(page) => setOffset(page * pageSize)}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setOffset(0);
        }}
      />
    </Card>
  );
}
