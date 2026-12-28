import Link from "next/link";
import { button, Shell } from "../../../../_components/ui";
import { CampaignDetail } from "../../_components/campaign-detail";

export default async function CampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Shell
      title="Chi tiết chiến dịch đa site"
      description="Theo dõi tiến độ viết từng bài độc lập, rà soát nội dung và đẩy hàng loạt lên từng website WordPress."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/writing/batches" className={button}>
            Danh sách chiến dịch
          </Link>
          <Link href="/wordpress" className={button}>
            Quản lý WordPress
          </Link>
        </div>
      }
    >
      <CampaignDetail campaignId={id} />
    </Shell>
  );
}
