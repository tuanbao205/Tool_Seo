import { z } from "zod";

export const siteAuditInputSchema = z.object({
  url: z.url(),
  maxPages: z.number().int().min(1).max(25).default(10),
});
export type SiteAuditInput = z.infer<typeof siteAuditInputSchema>;

export const auditSeveritySchema = z.enum(["critical", "high", "medium", "low"]);
export type AuditSeverity = z.infer<typeof auditSeveritySchema>;

export const auditIssueSchema = z.object({
  code: z.string(),
  severity: auditSeveritySchema,
  message: z.string(),
  url: z.string(),
});
export type AuditIssue = z.infer<typeof auditIssueSchema>;

export const auditPageSchema = z.object({
  url: z.string(),
  statusCode: z.number().int(),
  title: z.string().nullable(),
  description: z.string().nullable(),
  canonical: z.string().nullable(),
  h1Count: z.number().int().nonnegative(),
  wordCount: z.number().int().nonnegative(),
  images: z.number().int().nonnegative(),
  imagesMissingAlt: z.number().int().nonnegative(),
  indexable: z.boolean(),
  responseMs: z.number().int().nonnegative(),
});
export type AuditPage = z.infer<typeof auditPageSchema>;

export const siteAuditRunSchema = z.object({
  id: z.uuid(),
  seedUrl: z.string(),
  healthScore: z.number().int().min(0).max(100),
  pages: z.array(auditPageSchema),
  issues: z.array(auditIssueSchema),
  createdAt: z.iso.datetime(),
});
export type SiteAuditRun = z.infer<typeof siteAuditRunSchema>;
