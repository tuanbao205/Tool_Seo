import Link from "next/link";
import { button, Shell } from "../../../../_components/ui";
import { CampaignCreateForm } from "../../_components/campaign-create-form";

export default function NewCampaignPage() {
  return (
    <Shell
      title="Tạo chiến dịch phủ từ khóa đa site"
      description="Từ một từ khóa chính, gợi ý hoặc nhập danh sách từ khóa phụ độc lập rồi phân bổ viết bài cho từng website."
      actions={
        <Link href="/writing/batches" className={button}>
          Quay lại danh sách
        </Link>
      }
    >
      <CampaignCreateForm />
    </Shell>
  );
}
