import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  MODULE_CONFIGS,
  MODULE_SLUGS,
} from "@/features/modules/module-configs";
import { ModuleWorkspace } from "@/features/modules/module-workspace";
import { CompetitorWorkspace } from "@/features/intelligence/competitor-workspace";
import { PerformanceWorkspace } from "@/features/intelligence/performance-workspace";
import { SiteAuditWorkspace } from "@/features/intelligence/site-audit-workspace";

interface ModuleRouteProps {
  readonly params: Promise<{ module: string }>;
}

export function generateStaticParams() {
  return MODULE_SLUGS.map((module) => ({ module }));
}

export async function generateMetadata({
  params,
}: ModuleRouteProps): Promise<Metadata> {
  const { module } = await params;
  const config = MODULE_CONFIGS[module];
  return { title: config?.title ?? "Module" };
}

export default async function ModuleRoute({ params }: ModuleRouteProps) {
  const { module } = await params;
  const config = MODULE_CONFIGS[module];
  if (!config) notFound();
  if (module === "competitors") return <CompetitorWorkspace />;
  if (module === "performance") return <PerformanceWorkspace />;
  if (module === "site-audit") return <SiteAuditWorkspace />;
  return <ModuleWorkspace config={config} />;
}
