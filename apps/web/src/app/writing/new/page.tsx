import { Suspense } from "react";
import { NewWritingWorkspace } from "../_components/new-writing-workspace";
import { Shell, Spinner } from "../../_components/ui";
import { BatchEntry } from "../_components/batch-access";

export default function NewWritingPage() {
  return <Shell title="Viết bài mới" description="Tạo bài tự động từ từ khóa, hoặc dán dàn ý và Prompt bạn đã chuẩn bị sẵn." actions={<BatchEntry />}><Suspense fallback={<Spinner />}><NewWritingWorkspace /></Suspense></Shell>;
}
