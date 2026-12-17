import type { Metadata } from "next";
import { WorkflowOperations } from "@/features/workflow/workflow-operations";

export const metadata: Metadata = { title: "Review Queue" };

export default function ReviewPage() {
  return <WorkflowOperations mode="review" />;
}
