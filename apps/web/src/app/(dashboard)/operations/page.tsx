import type { Metadata } from "next";
import { OperationsWorkspace } from "@/features/intelligence/operations-workspace";

export const metadata: Metadata = { title: "Tích hợp & Operations" };

export default function OperationsPage() {
  return <OperationsWorkspace />;
}
