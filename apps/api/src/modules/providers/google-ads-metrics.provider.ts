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

const int64Schema = z.union([
  z.string().regex(/^\d+$/),
  z.number().nonnegative(),
]);
const monthlyVolumeSchema = z.object({
  year: int64Schema,
  month: z.string(),
  monthlySearches: int64Schema.optional(),
});
const historicalMetricsSchema = z.object({
  avgMonthlySearches: int64Schema.optional(),
  competitionIndex: int64Schema.optional(),
  averageCpcMicros: int64Schema.optional(),
  monthlySearchVolumes: z.array(monthlyVolumeSchema).optional(),
});
const metricsResultSchema = z.object({
  text: z.string(),
  closeVariants: z.array(z.string()).optional(),
  keywordMetrics: historicalMetricsSchema.optional(),
});
const metricsResponseSchema = z.object({
  results: z.array(metricsResultSchema).optional(),
});
const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive().optional(),
});

const monthOrder = new Map(
  [
    "JANUARY",
    "FEBRUARY",
    "MARCH",
    "APRIL",
    "MAY",
    "JUNE",
    "JULY",
    "AUGUST",
    "SEPTEMBER",
    "OCTOBER",
    "NOVEMBER",
    "DECEMBER",
  ].map((month, index) => [month, index + 1]),
);

interface CachedToken {
  readonly value: string;
  readonly expiresAt: number;
}

function toNumber(value: string | number | undefined): number | null {
  if (value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function trendFromMonthly(
  rows: readonly z.infer<typeof monthlyVolumeSchema>[] | undefined,
): number | null {
  const sorted = [...(rows ?? [])]
    .filter((row) => row.monthlySearches !== undefined)
    .sort((left, right) => {
      const yearDelta = Number(right.year) - Number(left.year);
      if (yearDelta !== 0) return yearDelta;
      return (
        (monthOrder.get(right.month) ?? 0) - (monthOrder.get(left.month) ?? 0)
      );
    })
    .slice(0, 12)
    .flatMap((row) => {
      const value = toNumber(row.monthlySearches);
      return value === null ? [] : [value];
    });
  if (sorted.length < 2) return null;
  const latest = sorted[0] ?? 0;
  const previous = sorted.slice(1);
  const baseline =
    previous.reduce((sum, value) => sum + value, 0) / previous.length;
  if (baseline === 0) return null;
  return Math.max(
    -100,
    Math.min(100, Math.round(((latest - baseline) / baseline) * 100)),
  );
}

function isConfigured(): boolean {
  return Boolean(
    env.googleAdsDeveloperToken &&
    env.googleAdsClientId &&
    env.googleAdsClientSecret &&
    env.googleAdsRefreshToken &&
    env.googleAdsCustomerId,
  );
}

@Injectable()
export class GoogleAdsMetricsProvider implements KeywordMetricProvider {
  private cachedToken: CachedToken | null = null;

  async fetchMetrics(
    keywords: readonly string[],
    _input: CreateResearchRunInput,
  ): Promise<MetricProviderResult> {
    const fetchedAt = new Date().toISOString();
    if (!isConfigured()) return this.notConfigured(fetchedAt);
    try {
      const accessToken = await this.getAccessToken();
      const headers: Record<string, string> = {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "developer-token": env.googleAdsDeveloperToken ?? "",
      };
      if (env.googleAdsLoginCustomerId)
        headers["login-customer-id"] = env.googleAdsLoginCustomerId;
      const response = await fetch(
        `https://googleads.googleapis.com/${env.googleAdsApiVersion}/customers/${env.googleAdsCustomerId}:generateKeywordHistoricalMetrics`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            keywords: keywords.slice(0, 10_000),
            language: env.googleAdsLanguageConstant,
            geoTargetConstants: [env.googleAdsGeoTargetConstant],
            keywordPlanNetwork: "GOOGLE_SEARCH",
            historicalMetricsOptions: { includeAverageCpc: true },
          }),
          signal: AbortSignal.timeout(env.providerHttpTimeoutMs),
        },
      );
      if (!response.ok) throw new Error(`Google Ads HTTP ${response.status}`);
      const payload = metricsResponseSchema.parse(await response.json());
      const metrics = this.mapMetrics(payload.results ?? [], fetchedAt);
      return {
        metrics,
        summary: {
          id: "google-ads-keyword-planner",
          label: "Google Ads Keyword Planner",
          status: "succeeded",
          dataKind: "metrics",
          itemCount: metrics.size,
          fetchedAt,
          detail: `Volume lịch sử Google Search · ${env.googleAdsGeoTargetConstant} · ${env.googleAdsLanguageConstant}`,
        },
      };
    } catch (cause) {
      return {
        metrics: new Map(),
        summary: {
          id: "google-ads-keyword-planner",
          label: "Google Ads Keyword Planner",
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

  private async getAccessToken(): Promise<string> {
    if (this.cachedToken && this.cachedToken.expiresAt > Date.now() + 60_000)
      return this.cachedToken.value;
    const body = new URLSearchParams({
      client_id: env.googleAdsClientId ?? "",
      client_secret: env.googleAdsClientSecret ?? "",
      refresh_token: env.googleAdsRefreshToken ?? "",
      grant_type: "refresh_token",
    });
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(env.providerHttpTimeoutMs),
    });
    if (!response.ok) throw new Error(`Google OAuth HTTP ${response.status}`);
    const token = tokenResponseSchema.parse(await response.json());
    this.cachedToken = {
      value: token.access_token,
      expiresAt: Date.now() + (token.expires_in ?? 3_600) * 1_000,
    };
    return token.access_token;
  }

  private mapMetrics(
    rows: readonly z.infer<typeof metricsResultSchema>[],
    fetchedAt: string,
  ): ReadonlyMap<string, KeywordMetric> {
    const metrics = new Map<string, KeywordMetric>();
    for (const row of rows) {
      if (!row.keywordMetrics) continue;
      const averageCpcMicros = toNumber(row.keywordMetrics.averageCpcMicros);
      const metric: KeywordMetric = {
        volume: toNumber(row.keywordMetrics.avgMonthlySearches),
        cpcUsd:
          env.googleAdsCurrencyCode === "USD" && averageCpcMicros !== null
            ? averageCpcMicros / 1_000_000
            : null,
        competitionIndex: toNumber(row.keywordMetrics.competitionIndex),
        difficulty: null,
        trend: trendFromMonthly(row.keywordMetrics.monthlySearchVolumes),
        serpFeatures: [],
        source: "Google Ads Keyword Planner",
        collectedAt: fetchedAt,
      };
      for (const keyword of [row.text, ...(row.closeVariants ?? [])])
        metrics.set(normalizeKeyword(keyword), metric);
    }
    return metrics;
  }

  private notConfigured(fetchedAt: string): MetricProviderResult {
    return {
      metrics: new Map(),
      summary: {
        id: "google-ads-keyword-planner",
        label: "Google Ads Keyword Planner",
        status: "not_configured",
        dataKind: "metrics",
        itemCount: 0,
        fetchedAt,
        detail:
          "Thiếu Google Ads developer token, customer ID hoặc OAuth refresh credential.",
      },
    };
  }
}
