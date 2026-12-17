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

const rowSchema = z.object({
  string: z.string(),
  volume: z.number().int().nonnegative().nullable(),
  cpc: z.number().nonnegative().nullable(),
  cmp: z.number().min(0).max(1).nullable(),
  trend: z.number().nullable().optional(),
});

const responseSchema = z.object({
  results: z.record(z.string(), rowSchema),
});

function toTrend(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  return Math.max(-100, Math.min(100, Math.round(value * 100)));
}

@Injectable()
export class KeywordToolMetricsProvider implements KeywordMetricProvider {
  async fetchMetrics(
    keywords: readonly string[],
    _input: CreateResearchRunInput,
  ): Promise<MetricProviderResult> {
    const fetchedAt = new Date().toISOString();
    if (!env.keywordToolApiKey)
      return this.summary(
        "not_configured",
        fetchedAt,
        new Map(),
        "Thiếu KEYWORD_TOOL_API_KEY; metric giữ null.",
      );

    try {
      const response = await fetch(
        `${env.keywordToolApiBaseUrl}/search/volume/google`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            apikey: env.keywordToolApiKey,
            keyword: keywords.slice(0, 1_000),
            metrics_location: [env.keywordToolLocationId],
            metrics_language: [env.keywordToolLanguageCode],
            metrics_network: "googlesearch",
            metrics_currency: "USD",
            output: "json",
          }),
          signal: AbortSignal.timeout(env.providerHttpTimeoutMs),
        },
      );
      if (!response.ok) throw new Error(`Keyword Tool HTTP ${response.status}`);
      const payload = responseSchema.parse(await response.json());
      const metrics = new Map<string, KeywordMetric>();
      for (const row of Object.values(payload.results)) {
        if (row.volume === null && row.cpc === null && row.cmp === null)
          continue;
        metrics.set(normalizeKeyword(row.string), {
          volume: row.volume,
          cpcUsd: row.cpc,
          competitionIndex: row.cmp === null ? null : Math.round(row.cmp * 100),
          difficulty: null,
          trend: toTrend(row.trend),
          serpFeatures: [],
          source: "Keyword Tool · Google Ads",
          collectedAt: fetchedAt,
        });
      }
      return this.summary(
        "succeeded",
        fetchedAt,
        metrics,
        "Google search volume chính xác; tối đa 1.000 keyword/request.",
      );
    } catch (cause) {
      const detail =
        cause instanceof Error ? cause.message : "Provider request failed";
      return this.summary("failed", fetchedAt, new Map(), detail);
    }
  }

  private summary(
    status: MetricProviderResult["summary"]["status"],
    fetchedAt: string,
    metrics: ReadonlyMap<string, KeywordMetric>,
    detail: string,
  ): MetricProviderResult {
    return {
      metrics,
      summary: {
        id: "keywordtool-google",
        label: "Keyword Tool · Google",
        status,
        dataKind: "metrics",
        itemCount: metrics.size,
        fetchedAt,
        detail,
      },
    };
  }
}
