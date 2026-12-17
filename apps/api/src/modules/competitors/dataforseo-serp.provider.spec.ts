import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../../config/env";
import { DataForSeoSerpProvider } from "./dataforseo-serp.provider";

const originalCredentials = {
  dataForSeoLogin: env.dataForSeoLogin,
  dataForSeoPassword: env.dataForSeoPassword,
};

function patchCredentials(values: Record<string, unknown>): void {
  Object.assign(env as unknown as Record<string, unknown>, values);
}

function payload(statusCode = 20_000) {
  return {
    status_code: statusCode,
    status_message: statusCode === 20_000 ? "Ok" : "Invalid credentials",
    tasks: [
      {
        status_code: 20_000,
        status_message: "Ok",
        result: [
          {
            items: [
              {
                type: "organic",
                rank_group: 1,
                domain: "competitor.vn",
                title: "Hộp carton giá sỉ",
                url: "https://competitor.vn/hop-carton",
                description: "Trang đối thủ",
              },
              { type: "paid", rank_group: 2, domain: "ads.vn" },
            ],
          },
        ],
      },
    ],
  };
}

describe("DataForSeoSerpProvider", () => {
  afterEach(() => {
    patchCredentials(originalCredentials);
    vi.unstubAllGlobals();
  });

  it("does not fabricate SERP results without credentials", async () => {
    patchCredentials({ dataForSeoLogin: undefined, dataForSeoPassword: undefined });
    const result = await new DataForSeoSerpProvider().analyze(["hộp carton"], "VN", "vi");
    expect(result).toMatchObject({ status: { state: "not_configured" }, results: [], raw: null });
  });

  it("maps only organic results and preserves the raw artifact", async () => {
    patchCredentials({ dataForSeoLogin: "account", dataForSeoPassword: "secret" });
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(payload())));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new DataForSeoSerpProvider().analyze(["hộp carton"], "VN", "vi");

    expect(result.status.state).toBe("active");
    expect(result.results).toEqual([
      {
        keyword: "hộp carton",
        rank: 1,
        domain: "competitor.vn",
        title: "Hộp carton giá sỉ",
        url: "https://competitor.vn/hop-carton",
        description: "Trang đối thủ",
      },
    ]);
    expect(result.raw).toEqual(payload());
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("serp/google/organic/live/advanced"),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("handles sparse provider fields, alternate markets and empty task results", async () => {
    patchCredentials({ dataForSeoLogin: "account", dataForSeoPassword: "secret" });
    const raw = {
      status_code: 20_000,
      status_message: "Ok",
      tasks: [
        {
          status_code: 20_000,
          status_message: "Ok",
          result: [{ items: [{ type: "organic", rank_absolute: 4, domain: "example.com", url: "https://example.com/page" }, { type: "organic" }] }, { items: null }],
        },
        { status_code: 20_000, status_message: "Ok", result: null },
      ],
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(raw)));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new DataForSeoSerpProvider().analyze(["carton box", "packing box"], "US", "en");

    expect(result.results[0]).toEqual({ keyword: "carton box", rank: 4, domain: "example.com", title: "example.com", url: "https://example.com/page", description: "" });
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual(expect.arrayContaining([expect.objectContaining({ se_domain: "google.com" })]));
  });

  it("reports provider and network failures as degraded", async () => {
    patchCredentials({ dataForSeoLogin: "account", dataForSeoPassword: "secret" });
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(payload(40_100)))));
    await expect(new DataForSeoSerpProvider().analyze(["hộp carton"], "VN", "vi"))
      .resolves.toMatchObject({ status: { state: "degraded", detail: "Invalid credentials" }, results: [] });

    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(new Response("denied", { status: 401 })));
    await expect(new DataForSeoSerpProvider().analyze(["hộp carton"], "VN", "vi"))
      .resolves.toMatchObject({ status: { state: "degraded", detail: "HTTP 401" }, results: [] });

    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue("offline"));
    await expect(new DataForSeoSerpProvider().analyze(["hộp carton"], "VN", "vi"))
      .resolves.toMatchObject({ status: { state: "degraded", detail: "SERP provider failed" }, results: [] });
  });
});
