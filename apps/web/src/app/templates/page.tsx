import { Suspense } from "react";
import { Shell } from "../_components/ui";
import { TemplatesView } from "./_components/templates-view";

export default function TemplatesPage() {
  return (
    <Shell title="Khung bài & Phiếu sản phẩm" description="Khung quyết định bài có những phần nào, Phiếu khóa thông số từng loại hàng và Prompt mẫu lưu bộ chỉ dẫn viết dùng chung.">
      <Suspense>
        <TemplatesView />
      </Suspense>
    </Shell>
  );
}
