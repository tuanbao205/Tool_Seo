"use client"; // Top summary cards and Bridge upgrade banner for the per-website detail page.

import type { WpPublishPage, WpSite } from "@seo/shared";
import type { WebsiteLogin } from "@/app/writing/[id]/_utils/publish/website-login";
import { button } from "../../../_components/ui";

type Props = {
  site: WpSite;
  toolData: WpPublishPage | null;
  cred: WebsiteLogin | null;
  needsBridgeUpgrade: boolean;
};

export function SiteDetailSummary({ site, toolData, cred, needsBridgeUpgrade }: Props) {
  const scoredItems = (toolData?.items ?? []).filter((item) => typeof item.rankMathScore === "number");
  const avgScore =
    scoredItems.length > 0
      ? Math.round(scoredItems.reduce((sum, item) => sum + (item.rankMathScore ?? 0), 0) / scoredItems.length)
      : null;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card flex flex-col gap-1">
          <span className="text-xs text-muted">Bài đẩy từ Tool SEO</span>
          <span className="text-2xl font-semibold tabular-nums text-text">
            {toolData?.counts.total ?? site.publishedCount}
          </span>
          <span className="text-xs text-muted">
            {toolData?.counts.publish ?? 0} đã đăng · {toolData?.counts.draft ?? 0} bản nháp
          </span>
        </div>

        <div className="card flex flex-col gap-1">
          <span className="text-xs text-muted">Điểm Rank Math TB (WP)</span>
          <span className="text-2xl font-semibold tabular-nums text-text">
            {avgScore !== null ? `${avgScore}/100` : "—"}
          </span>
          <span className="text-xs text-muted">
            {scoredItems.length > 0
              ? `Tính trên ${scoredItems.length} bài đã chấm`
              : "Bấm Đồng bộ sau khi nâng Bridge 1.2"}
          </span>
        </div>

        <div className="card flex flex-col gap-1">
          <span className="text-xs text-muted">Plugin Bridge</span>
          <span className="text-lg font-semibold text-text">
            {site.pluginVersion ? `v${site.pluginVersion}` : "Chưa kiểm tra"}
          </span>
          <span className="text-xs text-muted">
            {site.rankMath ? "Có Rank Math" : "Chưa rõ Rank Math"} · {site.forceDraft ? "Ép nháp" : "Cho xuất bản"}
          </span>
        </div>

        <div className="card flex flex-col gap-1">
          <span className="text-xs text-muted">Kết nối tài khoản</span>
          <span className={`text-lg font-semibold ${cred ? "text-ok" : "text-warn"}`}>
            {cred ? cred.user : "Chưa kết nối"}
          </span>
          <span className="text-xs text-muted">{site.linkCount} link nội bộ đã đồng bộ</span>
        </div>
      </div>

      {needsBridgeUpgrade && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-raised/50 px-4 py-3 text-xs text-muted">
          <span>
            Website đang dùng Bridge {site.pluginVersion ? `v${site.pluginVersion}` : "chưa xác định"}. Để đọc{" "}
            <strong className="text-text">điểm Rank Math SEO</strong> trực tiếp từ WordPress và chuyển bài vào thùng rác, hãy tải và cập nhật{" "}
            <strong className="text-text">Hupuna SEO Bridge v1.2.0</strong>.
          </span>
          <a href="/downloads/hupuna-seo-bridge.zip" download="hupuna-seo-bridge.zip" className={`${button} btn-sm`}>
            Tải Bridge v1.2.0 (.zip)
          </a>
        </div>
      )}
    </>
  );
}
