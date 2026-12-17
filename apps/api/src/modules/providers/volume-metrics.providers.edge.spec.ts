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

describe("volume metric provider edge cases", () => {
  afterEach(() => {
    Object.assign(mutableEnv, original);
    vi.unstubAllGlobals();
  });

  it("parses Guest MCP text content and keeps nullable metrics", async () => {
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
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    success: true,
                    data: [{ string: input.seed, volume: 100 }],
                  }),
                },
              ],
            },
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await new KeywordToolGuestMetricsProvider().fetchMetrics(
      [input.seed],
      input,
    );

    expect(result.summary).toMatchObject({ status: "succeeded", itemCount: 1 });
    expect(result.metrics.get(input.seed)).toMatchObject({
      volume: 100,
      cpcUsd: null,
      competitionIndex: null,
      trend: null,
    });
  });

  it.each([
    ["missing session", new Response(JSON.stringify({ result: {} }))],
    ["HTTP failure", new Response(null, { status: 503 })],
  ])("reports Guest MCP %s", async (_name, initializeResponse) => {
    mutableEnv.keywordToolGuestEnabled = true;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(initializeResponse),
    );

    const result = await new KeywordToolGuestMetricsProvider().fetchMetrics(
      [input.seed],
      input,
    );

    expect(result.summary.status).toBe("failed");
    expect(result.metrics.size).toBe(0);
  });

  it("reports Guest MCP tool errors", async () => {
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
        new Response(JSON.stringify({ result: { isError: true } })),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await new KeywordToolGuestMetricsProvider().fetchMetrics(
      [input.seed],
      input,
    );

    expect(result.summary).toMatchObject({ status: "failed", itemCount: 0 });
  });

  it("skips empty Keyword Tool rows and reports HTTP failures", async () => {
    mutableEnv.keywordToolApiKey = "keyword-tool-key";
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: {
              empty: {
                string: input.seed,
                volume: null,
                cpc: null,
                cmp: null,
              },
            },
          }),
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    const provider = new KeywordToolMetricsProvider();

    const empty = await provider.fetchMetrics([input.seed], input);
    const failed = await provider.fetchMetrics([input.seed], input);

    expect(empty.summary).toMatchObject({ status: "succeeded", itemCount: 0 });
    expect(failed.summary).toMatchObject({ status: "failed", itemCount: 0 });
  });

  it("maps nullable Keywords Everywhere data and reports HTTP failures", async () => {
    mutableEnv.keywordsEverywhereApiKey = "everywhere-key";
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                keyword: input.seed,
                vol: null,
                cpc: null,
                competition: null,
              },
            ],
          }),
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    const provider = new KeywordsEverywhereMetricsProvider();

    const nullable = await provider.fetchMetrics([input.seed], input);
    const failed = await provider.fetchMetrics([input.seed], input);

    expect(nullable.metrics.get(input.seed)).toMatchObject({
      volume: null,
      cpcUsd: null,
      competitionIndex: null,
      trend: null,
    });
    expect(failed.summary.status).toBe("failed");
  });

  it("distinguishes empty Semrush results from total request failure", async () => {
    Object.assign(mutableEnv, {
      semrushApiKey: "semrush-key",
      semrushMaxKeywordsPerRun: 2,
    });
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            meta: { keyword: input.seed, success: false },
            data: {},
          }),
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            meta: { keyword: input.seed, success: true },
            data: {},
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const provider = new SemrushMetricsProvider();

    const partialFailure = await provider.fetchMetrics(
      [input.seed, "hộp carton đóng hàng"],
      input,
    );
    const emptySuccess = await provider.fetchMetrics([input.seed], input);

    expect(partialFailure.summary).toMatchObject({
      status: "failed",
      itemCount: 0,
    });
    expect(emptySuccess.summary).toMatchObject({
      status: "succeeded",
      itemCount: 0,
    });
  });
});
