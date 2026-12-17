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
  volume: z.number().int().nonnegative().optional(),
  trend: z.number().optional(),
  cpc: z.number().nonnegative().optional(),
  cmp: z.number().min(0).max(1).optional(),
});
const contentSchema = z.object({
  success: z.boolean(),
  notice: z.string().optional(),
  data: z.array(rowSchema),
});
const callResponseSchema = z.object({
  result: z.object({
    isError: z.boolean().optional(),
    structuredContent: contentSchema.optional(),
    content: z
      .array(z.object({ type: z.string(), text: z.string().optional() }))
      .optional(),
  }),
});

const countryNames: Readonly<Record<string, string>> = {
  VN: "Vietnam",
  US: "United States",
  GB: "United Kingdom",
};
const languageNames: Readonly<Record<string, string>> = {
  vi: "Vietnamese",
  en: "English",
};

function clampTrend(value: number | undefined): number | null {
  if (value === undefined) return null;
  return Math.max(-100, Math.min(100, Math.round(value)));
}

@Injectable()
export class KeywordToolGuestMetricsProvider implements KeywordMetricProvider {
  async fetchMetrics(
    _keywords: readonly string[],
    input: CreateResearchRunInput,
  ): Promise<MetricProviderResult> {
    const fetchedAt = new Date().toISOString();
    if (!env.keywordToolGuestEnabled)
      return this.result(
        "not_configured",
        fetchedAt,
        new Map(),
        "Keyword Tool Guest MCP đã bị tắt qua environment.",
      );
    try {
      const payload = await this.callGuest(input);
      const metrics = new Map<string, KeywordMetric>();
      for (const row of payload.data) {
        if (
          row.volume === undefined &&
          row.cpc === undefined &&
          row.cmp === undefined
        )
          continue;
        metrics.set(normalizeKeyword(row.string), {
          volume: row.volume ?? null,
          cpcUsd: row.cpc ?? null,
          competitionIndex:
            row.cmp === undefined ? null : Math.round(row.cmp * 100),
          difficulty: null,
          trend: clampTrend(row.trend),
          serpFeatures: [],
          source: "Keyword Tool Guest MCP · Google",
          collectedAt: fetchedAt,
        });
      }
      return this.result(
        "succeeded",
        fetchedAt,
        metrics,
        `${metrics.size} keyword có metric cached · miễn phí 60 request/giờ, 120/ngày.`,
      );
    } catch (cause) {
      const detail =
        cause instanceof Error ? cause.message : "Provider request failed";
      return this.result("failed", fetchedAt, new Map(), detail);
    }
  }

  private async callGuest(
    input: CreateResearchRunInput,
  ): Promise<z.infer<typeof contentSchema>> {
    const headers = new Headers({
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
    });
    const initialize = await this.send(headers, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "hupuna-seo", version: "0.1.0" },
      },
    });
    const sessionId = initialize.headers.get("mcp-session-id");
    if (!sessionId) throw new Error("Keyword Tool MCP thiếu session id");
    await initialize.json();
    headers.set("mcp-session-id", sessionId);
    const initialized = await this.send(headers, {
      jsonrpc: "2.0",
      method: "notifications/initialized",
    });
    if (initialized.body) await initialized.text();
    const response = await this.send(headers, {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "keywordtool-suggestions-guest",
        arguments: {
          keyword: input.seed,
          platform: "google",
          category: "web",
          country: countryNames[input.country.toUpperCase()] ?? input.country,
          language:
            languageNames[input.language.toLowerCase()] ?? input.language,
          type: "suggestions",
          limit: 20,
          next_page: 0,
        },
      },
    });
    const envelope = callResponseSchema.parse(await response.json());
    if (envelope.result.isError) throw new Error("Keyword Tool MCP tool error");
    if (envelope.result.structuredContent)
      return envelope.result.structuredContent;
    const text = envelope.result.content?.find(
      (item) => item.type === "text",
    )?.text;
    if (!text) throw new Error("Keyword Tool MCP response rỗng");
    return contentSchema.parse(JSON.parse(text));
  }

  private async send(headers: Headers, payload: unknown): Promise<Response> {
    const response = await fetch(env.keywordToolGuestMcpUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(env.providerHttpTimeoutMs),
    });
    if (!response.ok)
      throw new Error(`Keyword Tool MCP HTTP ${response.status}`);
    return response;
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
        id: "keywordtool-guest",
        label: "Keyword Tool Guest MCP",
        status,
        dataKind: "metrics",
        itemCount: metrics.size,
        fetchedAt,
        detail,
      },
    };
  }
}
