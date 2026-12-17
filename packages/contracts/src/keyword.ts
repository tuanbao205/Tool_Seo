import { z } from "zod";
import { searchIntentSchema, type ContentItem } from "./seo";

export const keywordMatchTypeSchema = z.enum([
  "broad",
  "phrase",
  "exact",
  "related",
]);
export type KeywordMatchType = z.infer<typeof keywordMatchTypeSchema>;

export const keywordMetricTypeSchema = z.enum([
  "observed",
  "estimated",
  "unavailable",
]);
export type KeywordMetricType = z.infer<typeof keywordMetricTypeSchema>;

export const keywordRecordSchema = z
  .object({
    id: z.string().min(1),
    keyword: z.string().min(2),
    intent: searchIntentSchema,
    volume: z.number().int().nonnegative().nullable(),
    difficulty: z.number().min(0).max(100).nullable(),
    cpcUsd: z.number().nonnegative().nullable(),
    competitionIndex: z.number().min(0).max(100).nullable().optional(),
    trend: z.number().min(-100).max(100).nullable(),
    source: z.string().min(1),
    metricType: keywordMetricTypeSchema,
    confidence: z.number().min(0).max(1),
    updatedAt: z.iso.datetime(),
    isQuestion: z.boolean(),
    groups: z.array(z.string().min(1)),
    matchTypes: z.array(keywordMatchTypeSchema).min(1),
    serpFeatures: z.array(z.string().min(1)),
  })
  .strict();

export type KeywordRecord = z.infer<typeof keywordRecordSchema>;

export interface KeywordFilters {
  readonly query: string;
  readonly matchType: KeywordMatchType;
  readonly questionsOnly: boolean;
  readonly intent: "all" | KeywordRecord["intent"];
  readonly minVolume: number | null;
  readonly maxVolume: number | null;
  readonly minDifficulty: number | null;
  readonly maxDifficulty: number | null;
  readonly minCpc: number | null;
  readonly maxCpc: number | null;
  readonly minCompetition: number | null;
  readonly maxCompetition: number | null;
  readonly includeTerms: string;
  readonly excludeTerms: string;
  readonly minWords: number | null;
  readonly maxWords: number | null;
  readonly trend: "all" | "growing" | "stable" | "declining";
  readonly minConfidence: number | null;
  readonly freshnessDays: number | null;
  readonly serpFeature: string;
  readonly group: string | null;
  readonly source: string;
  readonly metrics: "all" | "available" | "unavailable";
  readonly sortBy:
    | "relevance"
    | "volume"
    | "difficulty"
    | "cpc"
    | "trend"
    | "confidence"
    | "updatedAt";
  readonly sortDirection: "asc" | "desc";
}

export interface KeywordGroup {
  readonly name: string;
  readonly count: number;
  readonly totalVolume: number;
}

export function buildKeywordGroups(
  records: readonly KeywordRecord[],
): readonly KeywordGroup[] {
  const groups = new Map<string, { count: number; totalVolume: number }>();
  for (const record of records) {
    for (const group of record.groups) {
      const current = groups.get(group) ?? { count: 0, totalVolume: 0 };
      groups.set(group, {
        count: current.count + 1,
        totalVolume: current.totalVolume + (record.volume ?? 0),
      });
    }
  }
  return [...groups.entries()]
    .map(([name, value]) => ({ name, ...value }))
    .sort(
      (left, right) =>
        right.count - left.count || right.totalVolume - left.totalVolume,
    );
}

export const createResearchRunSchema = z
  .object({
    seed: z.string().trim().min(2).max(200),
    country: z.string().length(2).default("VN"),
    language: z.string().min(2).max(10).default("vi"),
  })
  .strict();

export type CreateResearchRunInput = z.infer<typeof createResearchRunSchema>;

export const researchProviderSummarySchema = z
  .object({
    id: z.string().min(1),
    label: z.string().min(1),
    status: z.enum(["succeeded", "failed", "not_configured", "fixture"]),
    dataKind: z.enum(["suggestions", "metrics"]),
    itemCount: z.number().int().nonnegative(),
    fetchedAt: z.iso.datetime(),
    detail: z.string().min(1),
  })
  .strict();

export type ResearchProviderSummary = z.infer<
  typeof researchProviderSummarySchema
>;

export const researchRunSchema = z
  .object({
    id: z.uuid(),
    seed: z.string(),
    country: z.string().length(2),
    language: z.string(),
    status: z.literal("completed"),
    totalKeywords: z.number().int().nonnegative(),
    providers: z.array(researchProviderSummarySchema),
    createdAt: z.iso.datetime(),
  })
  .strict();

export type ResearchRun = z.infer<typeof researchRunSchema>;

export interface ResearchSnapshot {
  readonly run: ResearchRun;
  readonly keywords: readonly KeywordRecord[];
  readonly groups: readonly KeywordGroup[];
}

export const sendKeywordsToStrategySchema = z
  .object({
    runId: z.uuid(),
    keywordIds: z.array(z.string().min(1)).min(1).max(100),
  })
  .strict();

export type SendKeywordsToStrategyInput = z.infer<
  typeof sendKeywordsToStrategySchema
>;

export interface StrategyDispatchResult {
  readonly createdItems: readonly ContentItem[];
  readonly skippedKeywordIds: readonly string[];
}
