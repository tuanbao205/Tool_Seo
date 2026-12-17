import { z } from "zod";

export const connectorIdSchema = z.enum([
  "google-autocomplete",
  "duckduckgo",
  "youtube-suggest",
  "google-news-suggest",
  "google-shopping-suggest",
  "bing-suggest",
  "wikipedia-opensearch",
  "google-ads-keyword-planner",
  "keywordtool-guest",
  "keywordtool-google",
  "keywords-everywhere",
  "dataforseo-keywords",
  "dataforseo-serp",
  "semrush-keywords",
  "seranking-keywords",
  "ahrefs-keywords",
  "google-search-console",
  "google-trends",
  "llm",
  "wordpress",
]);
export type ConnectorId = z.infer<typeof connectorIdSchema>;

export const connectorStateSchema = z.enum([
  "active",
  "degraded",
  "not_configured",
  "unavailable",
]);
export type ConnectorState = z.infer<typeof connectorStateSchema>;

export const connectorStatusSchema = z.object({
  id: connectorIdSchema,
  label: z.string().min(1),
  state: connectorStateSchema,
  detail: z.string().min(1),
  checkedAt: z.iso.datetime(),
});
export type ConnectorStatus = z.infer<typeof connectorStatusSchema>;

export const operationStatusSchema = z.enum([
  "queued",
  "running",
  "succeeded",
  "failed",
]);
export type OperationStatus = z.infer<typeof operationStatusSchema>;

export const operationJobSchema = z.object({
  id: z.uuid(),
  type: z.string().min(1),
  status: operationStatusSchema,
  progress: z.number().int().min(0).max(100),
  provider: z.string().nullable(),
  costUnits: z.number().nonnegative(),
  error: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type OperationJob = z.infer<typeof operationJobSchema>;

export interface OperationsSnapshot {
  readonly connectors: readonly ConnectorStatus[];
  readonly recentJobs: readonly OperationJob[];
  readonly quota: {
    readonly usedUnits: number;
    readonly limitUnits: number;
    readonly period: string;
  };
}
