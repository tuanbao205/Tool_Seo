import { Buffer } from "node:buffer";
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

const metricSchema = z.object({
  keyword: z.string(),
  search_volume: z.number().int().nonnegative().nullable(),
  competition_index: z.number().min(0).max(100).nullable(),
  cpc: z.number().nonnegative().nullable(),
  monthly_searches: z
    .array(
      z.object({ search_volume: z.number().int().nonnegative().nullable() }),
    )
    .nullable(),
});

const responseSchema = z.object({
  status_code: z.number(),
  status_message: z.string(),
  tasks: z.array(
    z.object({
      status_code: z.number(),
      status_message: z.string(),
      result: z.array(metricSchema).nullable(),
    }),
  ),
});

function trendFromMonthly(
  values: readonly { readonly search_volume: number | null }[] | null,
): number | null {
  const available =
    values?.flatMap((entry) =>
      entry.search_volume === null ? [] : [entry.search_volume],
    ) ?? [];
  if (available.length < 2) return null;
  const latest = available[0] ?? 0;
  const baseline =
    available.slice(1).reduce((sum, value) => sum + value, 0) /
    (available.length - 1);
  if (baseline === 0) return null;
  return Math.max(
    -100,
    Math.min(100, Math.round(((latest - baseline) / baseline) * 100)),
  );
}

@Injectable()
export class DataForSeoMetricsProvider implements KeywordMetricProvider {
  async fetchMetrics(
    keywords: readonly string[],
    input: CreateResearchRunInput,
  ): Promise<MetricProviderResult> {
    const fetchedAt = new Date().toISOString();
    if (!env.dataForSeoLogin || !env.dataForSeoPassword) {
      return {
        metrics: new Map(),
        summary: {
          id: "dataforseo-google-ads",
          label: "DataForSEO · Google Ads",
          status: "not_configured",
          dataKind: "metrics",
          itemCount: 0,
          fetchedAt,
          detail: "Thiếu DATAFORSEO_LOGIN/PASSWORD; metric giữ null.",
        },
      };
    }
    try {
      const response = await fetch(
        "https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live",
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Basic ${Buffer.from(`${env.dataForSeoLogin}:${env.dataForSeoPassword}`).toString("base64")}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify([
            {
              keywords: keywords.slice(0, 1_000),
              location_name: env.dataForSeoLocationName,
              language_code: input.language,
              search_partners: false,
            },
          ]),
          signal: AbortSignal.timeout(env.providerHttpTimeoutMs),
        },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = responseSchema.parse(await response.json());
      if (payload.status_code !== 20_000)
        throw new Error(payload.status_message);
      const rows = payload.tasks.flatMap((task) => task.result ?? []);
      const metrics = new Map<string, KeywordMetric>(
        rows.map((row) => [
          normalizeKeyword(row.keyword),
          {
            volume: row.search_volume,
            cpcUsd: row.cpc,
            competitionIndex: row.competition_index,
            difficulty: null,
            trend: trendFromMonthly(row.monthly_searches),
            serpFeatures: [],
            source: "DataForSEO · Google Ads",
            collectedAt: fetchedAt,
          },
        ]),
      );
      return {
        metrics,
        summary: {
          id: "dataforseo-google-ads",
          label: "DataForSEO · Google Ads",
          status: "succeeded",
          dataKind: "metrics",
          itemCount: metrics.size,
          fetchedAt,
          detail: "Volume/CPC ước lượng từ Google Ads; request có tính phí.",
        },
      };
    } catch (cause) {
      return {
        metrics: new Map(),
        summary: {
          id: "dataforseo-google-ads",
          label: "DataForSEO · Google Ads",
          status: "failed",
          dataKind: "metrics",
          itemCount: 0,
          fetchedAt,
          detail:
            cause instanceof Error ? cause.message : "Provider request failed",
        },
      };
    }
  }
}
