import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../../config/env";
import {
  BingSuggestProvider,
  DuckDuckGoSuggestProvider,
  GoogleAutocompleteProvider,
  GoogleNewsSuggestProvider,
  GoogleShoppingSuggestProvider,
  WikipediaOpenSearchProvider,
  YouTubeSuggestProvider,
} from "./autocomplete.providers";
import { DataForSeoMetricsProvider } from "./dataforseo-metrics.provider";
import { FixtureKeywordIntelligence } from "./fixture-keyword-intelligence.service";
import { GoogleAdsMetricsProvider } from "./google-ads-metrics.provider";
import { KeywordsEverywhereMetricsProvider } from "./keywords-everywhere-metrics.provider";
import { KeywordToolGuestMetricsProvider } from "./keywordtool-guest-metrics.provider";
import { KeywordToolMetricsProvider } from "./keywordtool-metrics.provider";
import { MultiSourceKeywordIntelligence } from "./multi-source-keyword-intelligence.service";
import { SemrushMetricsProvider } from "./semrush-metrics.provider";
import { SeRankingMetricsProvider } from "./seranking-metrics.provider";
import { AhrefsMetricsProvider } from "./ahrefs-metrics.provider";

const mutableEnv = env as unknown as Record<string, unknown>;
const originalMetricEnv = {
  googleAdsDeveloperToken: env.googleAdsDeveloperToken,
  googleAdsClientId: env.googleAdsClientId,
  googleAdsClientSecret: env.googleAdsClientSecret,
  googleAdsRefreshToken: env.googleAdsRefreshToken,
  googleAdsCustomerId: env.googleAdsCustomerId,
  dataForSeoLogin: env.dataForSeoLogin,
  dataForSeoPassword: env.dataForSeoPassword,
  keywordToolApiKey: env.keywordToolApiKey,
  keywordsEverywhereApiKey: env.keywordsEverywhereApiKey,
  semrushApiKey: env.semrushApiKey,
  seRankingApiKey: env.seRankingApiKey,
  ahrefsApiKey: env.ahrefsApiKey,
  keywordToolGuestEnabled: env.keywordToolGuestEnabled,
};

function createService(): MultiSourceKeywordIntelligence {
  return new MultiSourceKeywordIntelligence(
    new GoogleAutocompleteProvider(),
    new DuckDuckGoSuggestProvider(),
    new YouTubeSuggestProvider(),
    new GoogleNewsSuggestProvider(),
    new GoogleShoppingSuggestProvider(),
    new BingSuggestProvider(),
    new WikipediaOpenSearchProvider(),
    new GoogleAdsMetricsProvider(),
    new KeywordToolGuestMetricsProvider(),
    new KeywordToolMetricsProvider(),
    new KeywordsEverywhereMetricsProvider(),
    new DataForSeoMetricsProvider(),
    new SemrushMetricsProvider(),
    new SeRankingMetricsProvider(),
    new AhrefsMetricsProvider(),
    new FixtureKeywordIntelligence(),
  );
}

function suggestionResponse(seed: string, ideas: readonly string[]): Response {
  return new Response(JSON.stringify([seed, ideas]));
}

function queueDiscovery(
  fetchMock: ReturnType<typeof vi.fn<typeof fetch>>,
  seed: string,
  googleIdeas: readonly string[] = [seed],
): void {
  fetchMock
    .mockResolvedValueOnce(suggestionResponse(seed, googleIdeas))
    .mockResolvedValueOnce(new Response(JSON.stringify([])));
  for (let index = 0; index < 5; index += 1)
    fetchMock.mockResolvedValueOnce(suggestionResponse(seed, []));
}

describe("MultiSourceKeywordIntelligence", () => {
  beforeEach(() => {
    mutableEnv.keywordToolGuestEnabled = false;
  });

  afterEach(() => {
    Object.assign(mutableEnv, originalMetricEnv);
    vi.unstubAllGlobals();
  });

  it("merges live suggestions and preserves source provenance", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify(["hộp carton", ["hộp carton", "hộp carton giá rẻ"]]),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify(["hộp carton", ["hộp carton", "hộp carton là gì"]]),
        ),
      )
      .mockResolvedValueOnce(
        suggestionResponse("hộp carton", ["cách làm hộp carton"]),
      )
      .mockResolvedValueOnce(
        suggestionResponse("hộp carton", ["giá giấy carton"]),
      )
      .mockResolvedValueOnce(
        suggestionResponse("hộp carton", ["mua hộp carton"]),
      )
      .mockResolvedValueOnce(
        suggestionResponse("hộp carton", ["hộp carton hà nội"]),
      )
      .mockResolvedValueOnce(
        suggestionResponse("hộp carton", ["Hộp carton sóng"]),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await createService().analyze({
      seed: "hộp carton",
      country: "VN",
      language: "vi",
    });

    expect(result.keywords).toHaveLength(8);
    expect(result.providers.map((provider) => provider.status)).toEqual([
      "succeeded",
      "succeeded",
      "succeeded",
      "succeeded",
      "succeeded",
      "succeeded",
      "succeeded",
      "not_configured",
      "not_configured",
      "not_configured",
      "not_configured",
      "not_configured",
      "not_configured",
      "not_configured",
      "not_configured",
    ]);
    expect(
      result.keywords.find((record) => record.keyword === "hộp carton")?.source,
    ).toContain("Google Autocomplete");
    expect(
      result.keywords.find((record) => record.keyword === "hộp carton là gì")
        ?.isQuestion,
    ).toBe(true);
    expect(result.keywords.every((record) => record.volume === null)).toBe(
      true,
    );
  });

  it("returns the seed with failed provenance when suggestion sources are unavailable", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error("network unavailable"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await createService().analyze({
      seed: "màng xốp",
      country: "VN",
      language: "vi",
    });

    expect(result.keywords.map((record) => record.keyword)).toEqual([
      "màng xốp",
    ]);
    expect(
      result.providers.filter((provider) => provider.status === "failed"),
    ).toHaveLength(7);
  });

  it("accepts DuckDuckGo object suggestions and retries a transient Google failure", async () => {
    let googleAttempts = 0;
    const fetchMock = vi.fn<typeof fetch>(async (resource) => {
      const url = String(resource);
      if (url.includes("suggestqueries.google.com") && !url.includes("ds=")) {
        googleAttempts += 1;
        if (googleAttempts === 1) throw new Error("temporary");
        return suggestionResponse("hộp", ["hộp carton"]);
      }
      if (url.includes("duckduckgo.com"))
        return new Response(JSON.stringify([{ phrase: "hộp quà" }]));
      return suggestionResponse("hộp", []);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await createService().analyze({
      seed: "hộp",
      country: "VN",
      language: "vi",
    });

    expect(
      result.providers
        .slice(0, 7)
        .every((provider) => provider.status === "succeeded"),
    ).toBe(true);
    expect(
      result.keywords.find((record) => record.keyword === "hộp")?.intent,
    ).toBe("informational");
    expect(
      result.keywords.find((record) => record.keyword === "hộp quà")?.groups,
    ).toContain("quà");
  });

  it("uses Google Ads metrics first and does not call the paid fallback", async () => {
    Object.assign(mutableEnv, {
      googleAdsDeveloperToken: "developer-token",
      googleAdsClientId: "client-id",
      googleAdsClientSecret: "client-secret",
      googleAdsRefreshToken: "refresh-token",
      googleAdsCustomerId: "1234567890",
      dataForSeoLogin: "paid-login",
      dataForSeoPassword: "paid-password",
    });
    const fetchMock = vi.fn<typeof fetch>();
    queueDiscovery(fetchMock, "hộp carton");
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "access-token" })),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [
              {
                text: "hộp carton",
                keywordMetrics: { avgMonthlySearches: "880" },
              },
            ],
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await createService().analyze({
      seed: "hộp carton",
      country: "VN",
      language: "vi",
    });

    expect(result.keywords[0]).toMatchObject({
      volume: 880,
      source: "Google Ads Keyword Planner",
    });
    expect(result.providers.map((provider) => provider.id)).not.toContain(
      "dataforseo-google-ads",
    );
    expect(fetchMock).toHaveBeenCalledTimes(9);
  });

  it("falls back to DataForSEO when Google Ads authentication fails", async () => {
    Object.assign(mutableEnv, {
      googleAdsDeveloperToken: "developer-token",
      googleAdsClientId: "client-id",
      googleAdsClientSecret: "client-secret",
      googleAdsRefreshToken: "refresh-token",
      googleAdsCustomerId: "1234567890",
      dataForSeoLogin: "paid-login",
      dataForSeoPassword: "paid-password",
    });
    const fetchMock = vi.fn<typeof fetch>();
    queueDiscovery(fetchMock, "hộp carton");
    fetchMock
      .mockResolvedValueOnce(new Response("denied", { status: 401 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status_code: 20_000,
            status_message: "Ok.",
            tasks: [
              {
                status_code: 20_000,
                status_message: "Ok.",
                result: [
                  {
                    keyword: "hộp carton",
                    search_volume: 500,
                    competition_index: 20,
                    cpc: 0.4,
                    monthly_searches: null,
                  },
                ],
              },
            ],
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await createService().analyze({
      seed: "hộp carton",
      country: "VN",
      language: "vi",
    });

    expect(result.keywords[0]).toMatchObject({
      volume: 500,
      source: "DataForSEO · Google Ads",
    });
    expect(
      result.providers.slice(-4).map((provider) => provider.status),
    ).toEqual(["failed", "not_configured", "not_configured", "succeeded"]);
  });
});
