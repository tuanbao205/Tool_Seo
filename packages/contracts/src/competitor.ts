import { z } from "zod";
import { connectorStatusSchema } from "./connectors";

export const competitorAnalysisInputSchema = z.object({
  keywords: z.array(z.string().trim().min(2).max(200)).min(1).max(20),
  ownDomain: z.string().trim().min(3).max(253).optional(),
  competitorDomains: z.array(z.string().trim().min(3).max(253)).max(10).default([]),
  country: z.string().length(2).default("VN"),
  language: z.string().min(2).max(10).default("vi"),
});
export type CompetitorAnalysisInput = z.infer<typeof competitorAnalysisInputSchema>;

export const serpResultSchema = z.object({
  keyword: z.string(),
  rank: z.number().int().positive(),
  domain: z.string(),
  title: z.string(),
  url: z.url(),
  description: z.string(),
});
export type SerpResult = z.infer<typeof serpResultSchema>;

export const keywordGapSchema = z.object({
  keyword: z.string(),
  ownRank: z.number().int().positive().nullable(),
  bestCompetitorRank: z.number().int().positive().nullable(),
  bestCompetitorDomain: z.string().nullable(),
  gap: z.enum(["strong", "weak", "missing", "untapped"]),
  action: z.enum(["defend", "refresh", "create", "research"]),
});
export type KeywordGap = z.infer<typeof keywordGapSchema>;

export const competitorAnalysisSchema = z.object({
  id: z.uuid(),
  provider: connectorStatusSchema,
  keywords: z.array(z.string()),
  ownDomain: z.string().nullable(),
  competitorDomains: z.array(z.string()),
  results: z.array(serpResultSchema),
  gaps: z.array(keywordGapSchema),
  createdAt: z.iso.datetime(),
});
export type CompetitorAnalysis = z.infer<typeof competitorAnalysisSchema>;
