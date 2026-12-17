import { afterEach, describe, expect, it, vi } from "vitest";

const input = { seed: "hộp carton", country: "VN", language: "vi" } as const;

async function createConfiguredProvider() {
  vi.stubEnv("DATAFORSEO_LOGIN", "account@example.com");
  vi.stubEnv("DATAFORSEO_PASSWORD", "secret");
  vi.resetModules();
  const { DataForSeoMetricsProvider } =
    await import("./dataforseo-metrics.provider");
  return new DataForSeoMetricsProvider();
}

function successPayload() {
  return {
    status_code: 20_000,
    status_message: "Ok.",
    tasks: [
      {
        status_code: 20_000,
        status_message: "Ok.",
        result: [
          {
            keyword: "Hộp Carton",
            search_volume: 1_000,
            competition_index: 42,
            cpc: 0.75,
            monthly_searches: [{ search_volume: 200 }, { search_volume: 100 }],
          },
          {
            keyword: "hộp carton giá",
            search_volume: null,
            competition_index: null,
            cpc: null,
            monthly_searches: [{ search_volume: 0 }, { search_volume: 0 }],
          },
        ],
      },
    ],
  };
}

describe("DataForSeoMetricsProvider", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("maps paid metrics and derives a bounded trend", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(successPayload())));
    vi.stubGlobal("fetch", fetchMock);
    const provider = await createConfiguredProvider();

    const result = await provider.fetchMetrics(
      ["hộp carton", "hộp carton giá"],
      input,
    );

    expect(result.summary.status).toBe("succeeded");
    expect(result.metrics.get("hộp carton")).toMatchObject({
      volume: 1_000,
      cpcUsd: 0.75,
      trend: 100,
    });
    expect(result.metrics.get("hộp carton giá")?.trend).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("search_volume/live"),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("returns failed provenance for an HTTP error", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response("denied", { status: 401 })),
    );
    const result = await (
      await createConfiguredProvider()
    ).fetchMetrics(["hộp carton"], input);
    expect(result.summary).toMatchObject({
      status: "failed",
      detail: "HTTP 401",
      itemCount: 0,
    });
  });

  it("returns the provider status message when the API rejects a task", async () => {
    const payload = {
      status_code: 40_100,
      status_message: "Invalid credentials",
      tasks: [],
    };
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(JSON.stringify(payload))),
    );
    const result = await (
      await createConfiguredProvider()
    ).fetchMetrics(["hộp carton"], input);
    expect(result.summary).toMatchObject({
      status: "failed",
      detail: "Invalid credentials",
    });
  });

  it("handles a non-Error provider rejection without leaking an invalid detail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockRejectedValue("network down"),
    );
    const result = await (
      await createConfiguredProvider()
    ).fetchMetrics(["hộp carton"], input);
    expect(result.summary).toMatchObject({
      status: "failed",
      detail: "Provider request failed",
    });
  });
});
