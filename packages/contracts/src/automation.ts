import { z } from "zod";
import { connectorStatusSchema } from "./connectors";

export const generateBriefInputSchema = z.object({
  scenarioCount: z.number().int().min(1).max(5).default(3),
  tone: z.string().trim().min(2).max(100).default("chuyên nghiệp, rõ ràng"),
});
export type GenerateBriefInput = z.infer<typeof generateBriefInputSchema>;

export const contentScenarioSchema = z.object({
  name: z.string(),
  angle: z.string(),
  title: z.string(),
  outline: z.array(z.object({ heading: z.string(), guidance: z.string() })),
});
export type ContentScenario = z.infer<typeof contentScenarioSchema>;

export const generatedBriefSchema = z.object({
  id: z.uuid(),
  contentItemId: z.uuid(),
  connector: connectorStatusSchema,
  generationMode: z.enum(["llm", "template"]),
  scenarios: z.array(contentScenarioSchema),
  createdAt: z.iso.datetime(),
});
export type GeneratedBrief = z.infer<typeof generatedBriefSchema>;

export const feedbackInputSchema = z.object({
  rating: z.number().int().min(1).max(5),
  categories: z.array(z.enum(["intent", "factual", "structure", "tone", "seo", "brand"])).min(1),
  comment: z.string().trim().min(3).max(2_000),
});
export type FeedbackInput = z.infer<typeof feedbackInputSchema>;

export const feedbackRecordSchema = feedbackInputSchema.extend({
  id: z.uuid(),
  contentItemId: z.uuid(),
  ruleCandidate: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type FeedbackRecord = z.infer<typeof feedbackRecordSchema>;

export const publishContentInputSchema = z.object({
  title: z.string().trim().min(3).max(200),
  content: z.string().trim().min(20),
  excerpt: z.string().trim().max(500).default(""),
  mode: z.enum(["draft", "publish"]).default("draft"),
});
export type PublishContentInput = z.infer<typeof publishContentInputSchema>;

export const publicationResultSchema = z.object({
  id: z.uuid(),
  contentItemId: z.uuid(),
  connector: connectorStatusSchema,
  remoteId: z.string().nullable(),
  remoteUrl: z.string().nullable(),
  mode: z.enum(["draft", "publish"]),
  status: z.enum(["not_configured", "failed", "published"]),
  createdAt: z.iso.datetime(),
});
export type PublicationResult = z.infer<typeof publicationResultSchema>;
