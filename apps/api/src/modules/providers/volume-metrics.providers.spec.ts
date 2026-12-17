import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../../config/env";
import { KeywordsEverywhereMetricsProvider } from "./keywords-everywhere-metrics.provider";
import { KeywordToolGuestMetricsProvider } from "./keywordtool-guest-metrics.provider";
import { KeywordToolMetricsProvider } from "./keywordtool-metrics.provider";
import { SemrushMetricsProvider } from "./semrush-metrics.provider";

const input = { seed: "hộp carton", country: "VN", language: "vi" } as const;
const mutableEnv = env as unknown as Record<string, unknown>;
const original = {
  keywordToolApiKey: env.keywordToolApiKey,
  keywordsEverywhereApiKey: env.keywordsEverywhereApiKey,
  semrushApiKey: env.semrushApiKey,
  semrushMaxKeywordsPerRun: env.semrushMaxKeywordsPerRun,
  keywordToolGuestEnabled: env.keywordToolGuestEnabled,
};

describe("volume metric providers", () => {
  afterEach(() => {
    Object.assign(mutableEnv, original);
    vi.unstubAllGlobals();
  });

  it("does not call paid APIs when credentials are missing", async () => {
    Object.assign(mutableEnv, {
      keywordToolApiKey: undefined,
      keywordsEverywhereApiKey: undefined,
      semrushApiKey: undefined,
    });
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    const results = await Promise.all([
      new KeywordToolMetricsProvider().fetchMetrics([input.seed], input),
      new KeywordsEverywhereMetricsProvider().fetchMetrics([input.seed], input),
      new SemrushMetricsProvider().fetchMetrics([input.seed], input),
    ]);

    expect(results.map((result) => result.summary.status)).toEqual([
      "not_configured",
      "not_configured",
      "not_configured",
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps Keyword Tool exact Google volume and competition", async () => {
    mutableEnv.keywordToolApiKey = "keyword-tool-key";
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          results: {
            "hộp carton": {
              string: "hộp carton",
              volume: 3600,
              cpc: 0.45,
              cmp: 0.37,
              trend: 0.18,
            },
          },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await new KeywordToolMetricsProvider().fetchMetrics(
      [input.seed],
      input,
    );

    expect(result.summary).toMatchObject({ status: "succeeded", itemCount: 1 });
    expect(result.metrics.get(input.seed)).toMatchObject({
      volume: 3600,
      cpcUsd: 0.45,
      competitionIndex: 37,
      trend: 18,
      source: "Keyword Tool · Google Ads",
    });
    const request = fetchMock.mock.calls[0]?.[1];
    expect(String(request?.body)).toContain('"metrics_location":[2704]');
  });

  it("uses the free Keyword Tool Guest MCP session and cached volume", async () => {
    mutableEnv.keywordToolGuestEnabled = true;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ result: {} }), {
          headers: { "mcp-session-id": "guest-session" },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 202 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            result: {
              isError: false,
              structuredContent: {
                success: true,
                data: [
                  {
                    string: "hộp carton",
                    volume: 3600,
                    trend: 133,
                    cpc: 0.65,
                    cmp: 1,
                  },
                  { string: "hộp carton nắp gài" },
                ],
              },
            },
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await new KeywordToolGuestMetricsProvider().fetchMetrics(
      [input.seed],
      input,
    );

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.summary).toMatchObject({ status: "succeeded", itemCount: 1 });
    expect(result.metrics.get(input.seed)).toMatchObject({
      volume: 3600,
      cpcUsd: 0.65,
      competitionIndex: 100,
      trend: 100,
      source: "Keyword Tool Guest MCP · Google",
    });
    const callHeaders = new Headers(fetchMock.mock.calls[2]?.[1]?.headers);
    expect(callHeaders.get("mcp-session-id")).toBe("guest-session");
  });

  it("maps Keywords Everywhere volume, CPC and twelve-month trend", async () => {
    mutableEnv.keywordsEverywhereApiKey = "everywhere-key";
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            {
              keyword: "hộp carton",
              vol: 2900,
              cpc: { value: "0.52" },
              competition: 0.44,
              trend: [{ value: 2000 }, { value: 3000 }],
            },
          ],
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await new KeywordsEverywhereMetricsProvider().fetchMetrics(
      [input.seed],
      input,
    );

    expect(result.metrics.get(input.seed)).toMatchObject({
      volume: 2900,
      cpcUsd: 0.52,
      competitionIndex: 44,
      trend: 50,
      source: "Keywords Everywhere · GKP",
    });
    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get("Authorization")).toBe("Bearer everywhere-key");
  });

  it("maps Semrush volume, KD, CPC cents and SERP features", async () => {
    Object.assign(mutableEnv, {
      semrushApiKey: "semrush-key",
      semrushMaxKeywordsPerRun: 1,
    });
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          meta: { keyword: "hộp carton", success: true },
          data: {
            search_volume: 3600,
            cpc: 45,
            keyword_difficulty: 10,
            competitive_density: 37,
            trends: [80, 100],
            serp_features: ["IMAGES", "SHOPPING"],
          },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await new SemrushMetricsProvider().fetchMetrics(
      [input.seed, "hộp carton đóng hàng"],
      input,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.metrics.get(input.seed)).toMatchObject({
      volume: 3600,
      cpcUsd: 0.45,
      difficulty: 10,
      competitionIndex: 37,
      trend: 25,
      serpFeatures: ["IMAGES", "SHOPPING"],
      source: "Semrush Keyword Metrics v4",
    });
  });
});
