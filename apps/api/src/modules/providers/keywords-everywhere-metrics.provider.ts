import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { CreateResearchRunInput } from "@hupuna/contracts";
import { env } from "../../config/env";
import type {
  KeywordMetric,
  KeywordMetricProvider,
  MetricProviderResult,
} from "./keyword-intelligence.port";
import { normalizeKeyword } from "./provider-utils";

const numericSchema = z.union([z.number(), z.string()]).transform(Number);
const rowSchema = z.object({
  keyword: z.string(),
  vol: z.number().int().nonnegative().nullable(),
  cpc: z.object({ value: numericSchema }).nullable(),
  competition: z.number().min(0).max(1).nullable(),
  trend: z
    .array(z.object({ value: z.number().int().nonnegative() }))
    .optional(),
});
const responseSchema = z.object({ data: z.array(rowSchema) });

function trendFromRows(
  rows: readonly { readonly value: number }[] | undefined,
): number | null {
  if (!rows || rows.length < 2) return null;
  const latest = rows.at(-1)?.value ?? 0;
  const previous = rows.slice(0, -1);
  const baseline =
    previous.reduce((sum, row) => sum + row.value, 0) / previous.length;
  if (baseline === 0) return null;
  return Math.max(
    -100,
    Math.min(100, Math.round(((latest - baseline) / baseline) * 100)),
  );
}

@Injectable()
export class KeywordsEverywhereMetricsProvider implements KeywordMetricProvider {
  async fetchMetrics(
    keywords: readonly string[],
    input: CreateResearchRunInput,
  ): Promise<MetricProviderResult> {
    const fetchedAt = new Date().toISOString();
    if (!env.keywordsEverywhereApiKey)
      return this.result(
        "not_configured",
        fetchedAt,
        new Map(),
        "Thiếu KEYWORDS_EVERYWHERE_API_KEY; metric giữ null.",
      );
    try {
      const body = new URLSearchParams({
        dataSource: "gkp",
        country: input.country.toLowerCase(),
        currency: "usd",
      });
      for (const keyword of keywords.slice(0, 100))
        body.append("kw[]", keyword);
      const response = await fetch(
        `${env.keywordsEverywhereApiBaseUrl}/get_keyword_data`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${env.keywordsEverywhereApiKey}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body,
          signal: AbortSignal.timeout(env.providerHttpTimeoutMs),
        },
      );
      if (!response.ok)
        throw new Error(`Keywords Everywhere HTTP ${response.status}`);
      const payload = responseSchema.parse(await response.json());
      const metrics = new Map<string, KeywordMetric>();
      for (const row of payload.data) {
        metrics.set(normalizeKeyword(row.keyword), {
          volume: row.vol,
          cpcUsd: row.cpc?.value ?? null,
          competitionIndex:
            row.competition === null ? null : Math.round(row.competition * 100),
          difficulty: null,
          trend: trendFromRows(row.trend),
          serpFeatures: [],
          source: "Keywords Everywhere · GKP",
          collectedAt: fetchedAt,
        });
      }
      return this.result(
        "succeeded",
        fetchedAt,
        metrics,
        "Volume/CPC GKP; tối đa 100 keyword/request và có dùng credit.",
      );
    } catch (cause) {
      const detail =
        cause instanceof Error ? cause.message : "Provider request failed";
      return this.result("failed", fetchedAt, new Map(), detail);
    }
  }

  private result(
    status: MetricProviderResult["summary"]["status"],
    fetchedAt: string,
    metrics: ReadonlyMap<string, KeywordMetric>,
    detail: string,
  ): MetricProviderResult {
    return {
      metrics,
      summary: {
        id: "keywords-everywhere",
        label: "Keywords Everywhere",
        status,
        dataKind: "metrics",
        itemCount: metrics.size,
        fetchedAt,
        detail,
      },
    };
  }
}
