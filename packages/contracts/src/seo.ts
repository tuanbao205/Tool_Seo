import { z } from "zod";
import { workflowStatusSchema } from "./workflow";

export const searchIntentSchema = z.enum([
  "informational",
  "commercial",
  "transactional",
  "navigational",
  "local",
]);

export type SearchIntent = z.infer<typeof searchIntentSchema>;

export const metricEnvelopeSchema = z
  .object({
    name: z.string().min(1),
    value: z.number().nullable(),
    metricType: z.enum(["observed", "estimated", "derived", "unavailable"]),
    source: z.string().min(1),
    country: z.string().length(2),
    language: z.string().min(2),
    fetchedAt: z.iso.datetime(),
    confidence: z.number().min(0).max(1),
    method: z.string().min(1),
  })
  .strict();

export type MetricEnvelope = z.infer<typeof metricEnvelopeSchema>;

export const contentItemSchema = z
  .object({
    id: z.uuid(),
    projectId: z.uuid(),
    title: z.string().min(3).max(180),
    primaryKeyword: z.string().min(2).max(200),
    intent: searchIntentSchema,
    status: workflowStatusSchema,
    score: z.number().min(0).max(100),
    owner: z.string().min(1),
    reviewer: z.string().nullable(),
    dueDate: z.iso.date().nullable(),
    updatedAt: z.iso.datetime(),
    version: z.number().int().positive(),
  })
  .strict();

export type ContentItem = z.infer<typeof contentItemSchema>;

export const createContentItemSchema = contentItemSchema
  .pick({ title: true, primaryKeyword: true, intent: true })
  .strict();

export type CreateContentItemInput = z.infer<typeof createContentItemSchema>;

export interface DashboardStat {
  readonly label: string;
  readonly value: string;
  readonly delta: string;
  readonly tone: "positive" | "neutral" | "warning";
}

export interface PipelineStage {
  readonly label: string;
  readonly count: number;
  readonly percent: number;
}

export interface CompetitorInsight {
  readonly domain: string;
  readonly overlap: number;
  readonly missingKeywords: number;
  readonly visibility: number;
  readonly movement: number;
}

export interface OpportunityInsight {
  readonly id: string;
  readonly cluster: string;
  readonly keyword: string;
  readonly intent: SearchIntent;
  readonly priority: number;
  readonly action: "create" | "refresh" | "merge";
  readonly evidence: string;
}

export interface DataSourceHealth {
  readonly name: string;
  readonly status: "healthy" | "degraded" | "unavailable";
  readonly detail: string;
  readonly lastSync: string;
}

export interface DashboardSnapshot {
  readonly project: {
    readonly id: string;
    readonly name: string;
    readonly domain: string;
    readonly market: string;
  };
  readonly stats: readonly DashboardStat[];
  readonly pipeline: readonly PipelineStage[];
  readonly competitors: readonly CompetitorInsight[];
  readonly opportunities: readonly OpportunityInsight[];
  readonly contentItems: readonly ContentItem[];
  readonly sourceHealth: readonly DataSourceHealth[];
}

