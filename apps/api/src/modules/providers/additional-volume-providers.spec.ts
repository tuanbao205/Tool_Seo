import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../../config/env";
import { AhrefsMetricsProvider } from "./ahrefs-metrics.provider";
import { SeRankingMetricsProvider } from "./seranking-metrics.provider";

const input = { seed: "màng pe", country: "VN", language: "vi" } as const;
const mutableEnv = env as unknown as Record<string, unknown>;
const original = {
  seRankingApiKey: env.seRankingApiKey,
  seRankingMaxKeywordsPerRun: env.seRankingMaxKeywordsPerRun,
  ahrefsApiKey: env.ahrefsApiKey,
  ahrefsMaxKeywordsPerRun: env.ahrefsMaxKeywordsPerRun,
};

describe("additional volume providers", () => {
  afterEach(() => {
    Object.assign(mutableEnv, original);
    vi.unstubAllGlobals();
  });

  it("does not call Ahrefs or SE Ranking without credentials", async () => {
    Object.assign(mutableEnv, {
      seRankingApiKey: undefined,
      ahrefsApiKey: undefined,
    });
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    const results = await Promise.all([
      new SeRankingMetricsProvider().fetchMetrics([input.seed], input),
      new AhrefsMetricsProvider().fetchMetrics([input.seed], input),
    ]);

    expect(results.map((result) => result.summary.status)).toEqual([
      "not_configured",
      "not_configured",
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps SE Ranking volume, KD, CPC, competition, intent and history", async () => {
    Object.assign(mutableEnv, {
      seRankingApiKey: "se-ranking-key",
      seRankingMaxKeywordsPerRun: 100,
    });
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            is_data_found: true,
            keyword: input.seed,
            volume: 3600,
            cpc: 0.6,
            competition: 0.72,
            difficulty: 31,
            intents: ["C", "T"],
            history_trend: {
              "2026-10-01": 3000,
              "2026-11-01": 3600,
            },
          },
          {
            is_data_found: true,
            keyword: "màng pe mua ngay",
            volume: 720,
            cpc: null,
            competition: null,
            difficulty: null,
            intents: ["T"],
            history_trend: { "2026-10-01": 0, "2026-11-01": 0 },
          },
          {
            is_data_found: true,
            keyword: "màng pe hà nội",
            volume: 320,
            intents: ["L"],
          },
          {
            is_data_found: true,
            keyword: "hupuna màng pe",
            volume: 210,
            intents: ["N"],
            history_trend: { "2026-11-01": 210 },
          },
          {
            is_data_found: true,
            keyword: "màng pe là gì",
            volume: 170,
            intents: ["I"],
          },
          { is_data_found: false, keyword: "không có dữ liệu" },
        ]),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await new SeRankingMetricsProvider().fetchMetrics(
      [input.seed, "không có dữ liệu"],
      input,
    );

    expect(result.metrics.get(input.seed)).toMatchObject({
      volume: 3600,
      cpcUsd: 0.6,
      competitionIndex: 72,
      difficulty: 31,
      trend: 20,
      intent: "commercial",
      source: "SE Ranking Keyword Research",
    });
    const [requestUrl, request] = fetchMock.mock.calls[0] ?? [];
    expect(String(requestUrl)).toContain("source=vn");
    expect(new Headers(request?.headers).get("Authorization")).toBe(
      "Token se-ranking-key",
    );
  });

  it("maps Ahrefs volume, CPC cents, KD, intent and SERP features", async () => {
    Object.assign(mutableEnv, {
      ahrefsApiKey: "ahrefs-key",
      ahrefsMaxKeywordsPerRun: 50,
    });
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          keywords: [
            {
              keyword: input.seed,
              volume: 3600,
              cpc: 60,
              difficulty: 22,
              intents: { transactional: true },
              serp_features: ["image", "shopping"],
              serp_last_update: "2026-12-07T01:00:00.000Z",
            },
            {
              keyword: "màng pe giá sỉ",
              volume: 720,
              cpc: null,
              difficulty: 18,
              intents: { commercial: true },
            },
            {
              keyword: "màng pe hà nội",
              volume: 320,
              cpc: 25,
              difficulty: null,
              intents: { local: true },
            },
            {
              keyword: "hupuna màng pe",
              volume: 210,
              cpc: 10,
              difficulty: 12,
              intents: { navigational: true },
            },
            {
              keyword: "màng pe là gì",
              volume: 170,
              cpc: 5,
              difficulty: 8,
              intents: { informational: true },
            },
            {
              keyword: "màng pe khác",
              volume: 90,
              cpc: 0,
              difficulty: 5,
              intents: null,
            },
            {
              keyword: "không có dữ liệu",
              volume: null,
              cpc: null,
              difficulty: null,
            },
          ],
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await new AhrefsMetricsProvider().fetchMetrics(
      [input.seed, "không có dữ liệu"],
      input,
    );

    expect(result.metrics.get(input.seed)).toMatchObject({
      volume: 3600,
      cpcUsd: 0.6,
      difficulty: 22,
      intent: "transactional",
      serpFeatures: ["image", "shopping"],
      source: "Ahrefs Keywords Explorer",
    });
    const [requestUrl, request] = fetchMock.mock.calls[0] ?? [];
    expect(String(requestUrl)).toContain("country=VN");
    expect(new Headers(request?.headers).get("Authorization")).toBe(
      "Bearer ahrefs-key",
    );
  });

  it.each([
    ["SE Ranking", "seRankingApiKey", SeRankingMetricsProvider],
    ["Ahrefs", "ahrefsApiKey", AhrefsMetricsProvider],
  ] as const)("reports %s HTTP failures", async (_label, key, Provider) => {
    mutableEnv[key] = "configured";
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(null, { status: 503 })),
    );

    const result = await new Provider().fetchMetrics([input.seed], input);

    expect(result.summary).toMatchObject({ status: "failed", itemCount: 0 });
  });
});
