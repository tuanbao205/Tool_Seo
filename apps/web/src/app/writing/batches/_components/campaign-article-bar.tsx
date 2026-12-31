"use client";

import { WpCampaignSchema } from "@seo/shared";
import Link from "next/link";
import { useLoad } from "@/lib/hooks/use-load";

export function CampaignArticleBar({
  campaignId,
  currentArticleId,
}: {
  campaignId: string;
  currentArticleId: number;
}) {
  const { data: campaign } = useLoad(
    WpCampaignSchema,
    `wordpress/campaigns/${encodeURIComponent(campaignId)}`,
  );

  if (!campaign) return null;

  const articles = campaign.items.filter(
    (item): item is typeof item & { articleId: number } =>
      typeof item.articleId === "number" && item.articleId > 0,
  );
  if (articles.length <= 1) return null;

  return (
    <nav
      aria-label="Chuyển nhanh giữa các bài trong chiến dịch"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs"
    >
      <Link
        href={`/writing/batches/campaigns/${encodeURIComponent(campaign.id)}`}
        className="font-semibold text-accent hover:underline"
      >
        {campaign.name}
      </Link>
      <span className="text-line" aria-hidden="true">|</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {articles.map((item, idx) => {
          const active = item.articleId === currentArticleId;
          return (
            <Link
              key={item.id}
              href={`/writing/batches/campaigns/${encodeURIComponent(campaign.id)}/articles/${item.articleId}`}
              aria-current={active ? "page" : undefined}
              className={`rounded-full border px-2.5 py-1 transition-colors ${
                active
                  ? "border-accent bg-accent/10 font-semibold text-accent"
                  : "border-line bg-raised/40 text-muted hover:text-text"
              }`}
            >
              {idx + 1}. {item.keyword}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
