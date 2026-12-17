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

const responseSchema = z.object({
  meta: z.object({ keyword: z.string(), success: z.boolean() }),
  data: z.object({
    search_volume: z.number().int().nonnegative().optional(),
    cpc: z.number().nonnegative().optional(),
    keyword_difficulty: z.number().min(0).max(100).optional(),
    competitive_density: z.number().min(0).max(100).optional(),
    trends: z.array(z.number().min(0).max(100)).optional(),
    serp_features: z.array(z.string()).optional(),
  }),
});

function trendFromIndex(values: readonly number[] | undefined): number | null {
  if (!values || values.length < 2) return null;
  const latest = values.at(-1) ?? 0;
  const previous = values.slice(0, -1);
  const baseline =
    previous.reduce((sum, value) => sum + value, 0) / previous.length;
  if (baseline === 0) return null;
  return Math.max(
    -100,
    Math.min(100, Math.round(((latest - baseline) / baseline) * 100)),
  );
}

@Injectable()
export class SemrushMetricsProvider implements KeywordMetricProvider {
  async fetchMetrics(
    keywords: readonly string[],
    input: CreateResearchRunInput,
  ): Promise<MetricProviderResult> {
    const fetchedAt = new Date().toISOString();
    if (!env.semrushApiKey)
      return this.result(
        "not_configured",
        fetchedAt,
        new Map(),
        "Thiếu SEMRUSH_API_KEY; metric giữ null.",
      );
    const selected = keywords.slice(0, env.semrushMaxKeywordsPerRun);
    const responses = await Promise.allSettled(
      selected.map((keyword) => this.fetchKeyword(keyword, input.country)),
    );
    const metrics = new Map<string, KeywordMetric>();
    let failures = 0;
    for (const response of responses) {
      if (response.status === "rejected") {
        failures += 1;
        continue;
      }
      const row = response.value;
      if (!row.meta.success || row.data.search_volume === undefined) continue;
      metrics.set(normalizeKeyword(row.meta.keyword), {
        volume: row.data.search_volume,
        cpcUsd: row.data.cpc === undefined ? null : row.data.cpc / 100,
        competitionIndex: row.data.competitive_density ?? null,
        difficulty: row.data.keyword_difficulty ?? null,
        trend: trendFromIndex(row.data.trends),
        serpFeatures: row.data.serp_features ?? [],
        source: "Semrush Keyword Metrics v4",
        collectedAt: fetchedAt,
      });
    }
    const status = metrics.size > 0 || failures === 0 ? "succeeded" : "failed";
    return this.result(
      status,
      fetchedAt,
      metrics,
      `${metrics.size}/${selected.length} keyword có metric; ${failures} request lỗi; giới hạn cost ${env.semrushMaxKeywordsPerRun}/run.`,
    );
  }

  private async fetchKeyword(keyword: string, country: string) {
    const url = new URL(`${env.semrushApiBaseUrl}/keywords/v1/metrics`);
    url.search = new URLSearchParams({
      keyword,
      country: country.toUpperCase(),
      format: "json",
    }).toString();
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        Authorization: `Apikey ${env.semrushApiKey}`,
      },
      signal: AbortSignal.timeout(env.providerHttpTimeoutMs),
    });
    if (!response.ok) throw new Error(`Semrush HTTP ${response.status}`);
    return responseSchema.parse(await response.json());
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
        id: "semrush-keywords",
        label: "Semrush Keyword Metrics",
        status,
        dataKind: "metrics",
        itemCount: metrics.size,
        fetchedAt,
        detail,
      },
    };
  }
}
