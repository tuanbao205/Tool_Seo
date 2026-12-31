import { Editor } from "../../../../../[id]/_components/shared/editor";
import { CampaignArticleBar } from "../../../../_components/campaign-article-bar";

export default async function CampaignArticlePage({
  params,
}: {
  params: Promise<{ id: string; articleId: string }>;
}) {
  const { id, articleId } = await params;
  const numericId = Number(articleId);
  const backHref = `/writing/batches/campaigns/${encodeURIComponent(id)}`;

  return (
    <main className="editor-page flex w-full min-w-0 flex-1 flex-col gap-3 px-3 py-3 sm:px-5 lg:px-8 lg:py-5">
      <CampaignArticleBar campaignId={id} currentArticleId={numericId} />
      <Editor
        key={articleId}
        articleId={numericId}
        backHref={backHref}
        backLabel="Quay lại chiến dịch"
      />
    </main>
  );
}
