import type { Metadata } from "next";
import { WorkflowOperations } from "@/features/workflow/workflow-operations";

export const metadata: Metadata = { title: "Keyword Strategy" };

export default function StrategyPage() {
  return <WorkflowOperations mode="strategy" />;
}
