import { z } from "zod";
import { connectorStatusSchema } from "./connectors";

export const performanceSyncInputSchema = z.object({
  siteUrl: z.string().trim().min(3).max(500),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  rowLimit: z.number().int().min(1).max(25_000).default(1_000),
});
export type PerformanceSyncInput = z.infer<typeof performanceSyncInputSchema>;

export const performanceRowSchema = z.object({
  query: z.string(),
  page: z.string(),
  clicks: z.number().nonnegative(),
  impressions: z.number().nonnegative(),
  ctr: z.number().min(0).max(1),
  position: z.number().nonnegative(),
});
export type PerformanceRow = z.infer<typeof performanceRowSchema>;

export const performanceSnapshotSchema = z.object({
  id: z.uuid(),
  provider: connectorStatusSchema,
  siteUrl: z.string(),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  totals: z.object({
    clicks: z.number().nonnegative(),
    impressions: z.number().nonnegative(),
    ctr: z.number().min(0).max(1),
    averagePosition: z.number().nonnegative().nullable(),
    nearWins: z.number().int().nonnegative(),
  }),
  rows: z.array(performanceRowSchema),
  createdAt: z.iso.datetime(),
});
export type PerformanceSnapshot = z.infer<typeof performanceSnapshotSchema>;
