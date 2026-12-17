import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { CreateResearchRunInput, SearchIntent } from "@hupuna/contracts";
import { env } from "../../config/env";
import type {
  KeywordMetric,
  KeywordMetricProvider,
  MetricProviderResult,
} from "./keyword-intelligence.port";
import { normalizeKeyword } from "./provider-utils";

const rowSchema = z.object({
  is_data_found: z.boolean(),
  keyword: z.string(),
  volume: z.number().int().nonnegative().nullable().optional(),
  cpc: z.number().nonnegative().nullable().optional(),
  competition: z.number().min(0).max(1).nullable().optional(),
  difficulty: z.number().min(0).max(100).nullable().optional(),
  intents: z.array(z.enum(["I", "C", "T", "L", "N"])).optional(),
  history_trend: z
    .record(z.string(), z.number().int().nonnegative())
    .optional(),
});
const responseSchema = z.array(rowSchema);

const intentMap: Readonly<Record<string, SearchIntent>> = {
  I: "informational",
  C: "commercial",
  T: "transactional",
  L: "local",
  N: "navigational",
};

function toIntent(values: readonly string[] | undefined) {
  return values?.map((value) => intentMap[value]).find(Boolean);
}

function toTrend(history: Readonly<Record<string, number>> | undefined) {
  const values = Object.entries(history ?? {})
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, value]) => value);
  if (values.length < 2) return null;
  const latest = values.at(-1) ?? 0;
  const prior = values.slice(0, -1);
  const baseline = prior.reduce((sum, value) => sum + value, 0) / prior.length;
  if (baseline === 0) return null;
  return Math.max(
    -100,
    Math.min(100, Math.round(((latest - baseline) / baseline) * 100)),
  );
}

@Injectable()
export class SeRankingMetricsProvider implements KeywordMetricProvider {
  async fetchMetrics(
    keywords: readonly string[],
    input: CreateResearchRunInput,
  ): Promise<MetricProviderResult> {
    const fetchedAt = new Date().toISOString();
    if (!env.seRankingApiKey)
      return this.result(
        "not_configured",
        fetchedAt,
        new Map(),
        "Thiếu SERANKING_API_KEY; metric giữ null.",
      );
    const selected = keywords.slice(0, env.seRankingMaxKeywordsPerRun);
    try {
      const url = new URL(`${env.seRankingApiBaseUrl}/keywords/export`);
      url.searchParams.set("source", input.country.toLowerCase());
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Token ${env.seRankingApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          keywords: selected,
          sort: "volume",
          sort_order: "desc",
        }),
        signal: AbortSignal.timeout(env.providerHttpTimeoutMs),
      });
      if (!response.ok) throw new Error(`SE Ranking HTTP ${response.status}`);
      const payload = responseSchema.parse(await response.json());
      const metrics = new Map<string, KeywordMetric>();
      for (const row of payload) {
        if (
          !row.is_data_found ||
          row.volume === null ||
          row.volume === undefined
        )
          continue;
        const intent = toIntent(row.intents);
        metrics.set(normalizeKeyword(row.keyword), {
          volume: row.volume,
          cpcUsd: row.cpc ?? null,
          competitionIndex:
            row.competition === null || row.competition === undefined
              ? null
              : Math.round(row.competition * 100),
          difficulty: row.difficulty ?? null,
          trend: toTrend(row.history_trend),
          serpFeatures: [],
          ...(intent ? { intent } : {}),
          source: "SE Ranking Keyword Research",
          collectedAt: fetchedAt,
        });
      }
      return this.result(
        "succeeded",
        fetchedAt,
        metrics,
        `${metrics.size}/${selected.length} keyword có metric; bulk tối đa ${env.seRankingMaxKeywordsPerRun}/run.`,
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
        id: "seranking-keywords",
        label: "SE Ranking Keyword Research",
        status,
        dataKind: "metrics",
        itemCount: metrics.size,
        fetchedAt,
        detail,
      },
    };
  }
}
