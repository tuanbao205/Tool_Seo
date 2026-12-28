import Link from "next/link";
import { button, primary, Shell } from "../../_components/ui";
import { BatchesHub } from "./_components/batches-hub";

export default function WritingBatchesPage() {
  return (
    <Shell
      title="Viết theo lô & Chiến dịch"
      description="Phủ từ khóa phụ độc lập cho nhiều website WordPress hoặc chạy lô viết hàng loạt."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/writing/batches/new" className={button}>
            Viết nhiều từ khóa
          </Link>
          <Link href="/writing/batches/campaigns/new" className={primary}>
            Tạo chiến dịch đa site
          </Link>
        </div>
      }
    >
      <BatchesHub />
    </Shell>
  );
}
