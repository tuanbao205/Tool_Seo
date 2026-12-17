import type { Metadata } from "next";
import { OverviewPage } from "@/features/overview/overview-page";
import { getDashboardSnapshot } from "@/lib/data/dashboard";

export const metadata: Metadata = { title: "Tổng quan" };
export const dynamic = "force-dynamic";

export default async function OverviewRoute() {
  const data = await getDashboardSnapshot();
  return <OverviewPage data={data} />;
}
