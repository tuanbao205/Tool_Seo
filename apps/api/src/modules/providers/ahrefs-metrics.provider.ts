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

const intentSchema = z
  .object({
    informational: z.boolean().optional(),
    navigational: z.boolean().optional(),
    commercial: z.boolean().optional(),
    transactional: z.boolean().optional(),
    local: z.boolean().optional(),
  })
  .nullable()
  .optional();
const rowSchema = z.object({
  keyword: z.string(),
  volume: z.number().int().nonnegative().nullable(),
  cpc: z.number().nonnegative().nullable(),
  difficulty: z.number().min(0).max(100).nullable(),
  intents: intentSchema,
  serp_features: z.array(z.string()).optional(),
  serp_last_update: z.iso.datetime().nullable().optional(),
});
const responseSchema = z.object({ keywords: z.array(rowSchema) });

function toIntent(
  value: z.infer<typeof intentSchema>,
): SearchIntent | undefined {
  if (value?.transactional) return "transactional";
  if (value?.commercial) return "commercial";
  if (value?.local) return "local";
  if (value?.navigational) return "navigational";
  if (value?.informational) return "informational";
  return undefined;
}

@Injectable()
export class AhrefsMetricsProvider implements KeywordMetricProvider {
  async fetchMetrics(
    keywords: readonly string[],
    input: CreateResearchRunInput,
  ): Promise<MetricProviderResult> {
    const fetchedAt = new Date().toISOString();
    if (!env.ahrefsApiKey)
      return this.result(
        "not_configured",
        fetchedAt,
        new Map(),
        "Thiếu AHREFS_API_KEY; metric giữ null.",
      );
    const selected = keywords.slice(0, env.ahrefsMaxKeywordsPerRun);
    try {
      const url = new URL(`${env.ahrefsApiBaseUrl}/overview`);
      url.search = new URLSearchParams({
        select:
          "keyword,volume,cpc,difficulty,intents,serp_features,serp_last_update",
        keywords: selected.join(","),
        country: input.country.toUpperCase(),
        limit: String(selected.length),
        output: "json",
      }).toString();
      const response = await fetch(url, {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${env.ahrefsApiKey}`,
        },
        signal: AbortSignal.timeout(env.providerHttpTimeoutMs),
      });
      if (!response.ok) throw new Error(`Ahrefs HTTP ${response.status}`);
      const payload = responseSchema.parse(await response.json());
      const metrics = new Map<string, KeywordMetric>();
      for (const row of payload.keywords) {
        if (row.volume === null) continue;
        const intent = toIntent(row.intents);
        metrics.set(normalizeKeyword(row.keyword), {
          volume: row.volume,
          cpcUsd: row.cpc === null ? null : row.cpc / 100,
          competitionIndex: null,
          difficulty: row.difficulty,
          trend: null,
          serpFeatures: row.serp_features ?? [],
          ...(intent ? { intent } : {}),
          source: "Ahrefs Keywords Explorer",
          collectedAt: row.serp_last_update ?? fetchedAt,
        });
      }
      return this.result(
        "succeeded",
        fetchedAt,
        metrics,
        `${metrics.size}/${selected.length} keyword có metric; cost guard ${env.ahrefsMaxKeywordsPerRun}/run.`,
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
        id: "ahrefs-keywords",
        label: "Ahrefs Keywords Explorer",
        status,
        dataKind: "metrics",
        itemCount: metrics.size,
        fetchedAt,
        detail,
      },
    };
  }
}
