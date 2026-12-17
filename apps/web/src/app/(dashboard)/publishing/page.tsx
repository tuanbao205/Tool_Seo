import type { Metadata } from "next";
import { WorkflowOperations } from "@/features/workflow/workflow-operations";

export const metadata: Metadata = { title: "Publishing Operations" };

export default function PublishingPage() {
  return <WorkflowOperations mode="publishing" />;
}
