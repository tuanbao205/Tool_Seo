import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../../config/env";
import { GoogleAdsMetricsProvider } from "./google-ads-metrics.provider";

const mutableEnv = env as unknown as Record<string, unknown>;
const originalEnv = {
  googleAdsDeveloperToken: env.googleAdsDeveloperToken,
  googleAdsClientId: env.googleAdsClientId,
  googleAdsClientSecret: env.googleAdsClientSecret,
  googleAdsRefreshToken: env.googleAdsRefreshToken,
  googleAdsCustomerId: env.googleAdsCustomerId,
  googleAdsLoginCustomerId: env.googleAdsLoginCustomerId,
  googleAdsCurrencyCode: env.googleAdsCurrencyCode,
};

function configureGoogleAds(currencyCode = "VND"): void {
  Object.assign(mutableEnv, {
    googleAdsDeveloperToken: "developer-token",
    googleAdsClientId: "client-id",
    googleAdsClientSecret: "client-secret",
    googleAdsRefreshToken: "refresh-token",
    googleAdsCustomerId: "1234567890",
    googleAdsLoginCustomerId: "9876543210",
    googleAdsCurrencyCode: currencyCode,
  });
}

describe("GoogleAdsMetricsProvider", () => {
  beforeEach(() => configureGoogleAds());
  afterEach(() => {
    Object.assign(mutableEnv, originalEnv);
    vi.unstubAllGlobals();
  });

  it("returns not_configured without making a request when credentials are incomplete", async () => {
    Object.assign(mutableEnv, { googleAdsRefreshToken: undefined });
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    const result = await new GoogleAdsMetricsProvider().fetchMetrics(
      ["hộp carton"],
      { seed: "hộp carton", country: "VN", language: "vi" },
    );

    expect(result.summary.status).toBe("not_configured");
    expect(result.metrics.size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("exchanges OAuth token and maps volume, trend and close variants", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ access_token: "access-token", expires_in: 3600 }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [
              {
                text: "hộp carton",
                closeVariants: ["hop carton"],
                keywordMetrics: {
                  avgMonthlySearches: "1000",
                  competitionIndex: "42",
                  averageCpcMicros: "1500000",
                  monthlySearchVolumes: [
                    { year: "2026", month: "NOVEMBER", monthlySearches: "100" },
                    { year: "2026", month: "DECEMBER", monthlySearches: "200" },
                  ],
                },
              },
            ],
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await new GoogleAdsMetricsProvider().fetchMetrics(
      ["hộp carton", "hop carton"],
      { seed: "hộp carton", country: "VN", language: "vi" },
    );

    expect(result.summary).toMatchObject({ status: "succeeded", itemCount: 2 });
    expect(result.metrics.get("hộp carton")).toMatchObject({
      volume: 1000,
      competitionIndex: 42,
      trend: 100,
      cpcUsd: null,
      source: "Google Ads Keyword Planner",
    });
    expect(result.metrics.get("hop carton")?.volume).toBe(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const metricsCall = fetchMock.mock.calls[1];
    expect(metricsCall?.[0]).toContain(
      "/v26/customers/1234567890:generateKeywordHistoricalMetrics",
    );
    expect(metricsCall?.[1]?.headers).toMatchObject({
      "developer-token": "developer-token",
      "login-customer-id": "9876543210",
    });
    expect(String(metricsCall?.[1]?.body)).toContain("geoTargetConstants/2704");
  });

  it("maps average CPC only when the account currency is USD", async () => {
    configureGoogleAds("USD");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "token" })),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [
              {
                text: "carton box",
                keywordMetrics: {
                  avgMonthlySearches: 10,
                  averageCpcMicros: "2500000",
                },
              },
            ],
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await new GoogleAdsMetricsProvider().fetchMetrics(
      ["carton box"],
      { seed: "carton box", country: "US", language: "en" },
    );

    expect(result.metrics.get("carton box")?.cpcUsd).toBe(2.5);
  });

  it("returns a sanitized failure without exposing credentials", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response("denied", { status: 401 })),
    );

    const result = await new GoogleAdsMetricsProvider().fetchMetrics(
      ["hộp carton"],
      { seed: "hộp carton", country: "VN", language: "vi" },
    );

    expect(result.summary).toMatchObject({
      status: "failed",
      detail: "Google OAuth HTTP 401",
    });
    expect(result.summary.detail).not.toContain("refresh-token");
  });
});
