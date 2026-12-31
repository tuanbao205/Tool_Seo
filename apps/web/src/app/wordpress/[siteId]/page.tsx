import { SiteDetailWorkspace } from "./_components/site-detail-workspace";

type PageProps = {
  params: Promise<{ siteId: string }>;
};

export default async function WordpressSiteDetailPage({ params }: PageProps) {
  const { siteId } = await params;
  return <SiteDetailWorkspace siteId={siteId} />;
}
