import { afterEach, describe, expect, it, vi } from "vitest";
import type { PerformanceSyncInput } from "@hupuna/contracts";
import { env } from "../../config/env";
import { GscProvider } from "./gsc.provider";

const originalConfig = { gscAccessToken: env.gscAccessToken, gscSiteUrl: env.gscSiteUrl };
const input: PerformanceSyncInput = {
  siteUrl: "https://hupuna.com.vn/",
  startDate: "2026-11-01",
  endDate: "2026-11-30",
  rowLimit: 100,
};

function patchConfig(values: Record<string, unknown>): void {
  Object.assign(env as unknown as Record<string, unknown>, values);
}

describe("GscProvider", () => {
  afterEach(() => {
    patchConfig(originalConfig);
    vi.unstubAllGlobals();
  });

  it("returns an explicit unconfigured state without fake performance data", async () => {
    patchConfig({ gscAccessToken: undefined, gscSiteUrl: undefined });
    await expect(new GscProvider().sync(input)).resolves.toMatchObject({
      status: { state: "not_configured" },
      rows: [],
      raw: null,
    });
  });

  it("maps Search Analytics rows and authorizes the configured site", async () => {
    patchConfig({ gscAccessToken: "access-token", gscSiteUrl: input.siteUrl });
    const raw = {
      rows: [
        {
          keys: ["hộp carton", "https://hupuna.com.vn/hop-carton"],
          clicks: 12,
          impressions: 240,
          ctr: 0.05,
          position: 7.4,
        },
      ],
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(raw)));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new GscProvider().sync(input);

    expect(result).toMatchObject({
      status: { state: "active" },
      rows: [{ query: "hộp carton", clicks: 12, impressions: 240, ctr: 0.05, position: 7.4 }],
      raw,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(encodeURIComponent(input.siteUrl)),
      expect.objectContaining({ method: "POST", headers: expect.objectContaining({ Authorization: "Bearer access-token" }) }),
    );
  });

  it("handles empty responses, HTTP errors and non-Error failures", async () => {
    patchConfig({ gscAccessToken: "access-token", gscSiteUrl: input.siteUrl });
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValueOnce(new Response("{}")));
    await expect(new GscProvider().sync(input)).resolves.toMatchObject({ status: { state: "active" }, rows: [] });

    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValueOnce(new Response("denied", { status: 403 })));
    await expect(new GscProvider().sync(input)).resolves.toMatchObject({ status: { state: "degraded", detail: "GSC HTTP 403" }, rows: [] });

    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValueOnce("offline"));
    await expect(new GscProvider().sync(input)).resolves.toMatchObject({ status: { state: "degraded", detail: "GSC sync failed" }, rows: [] });
  });
});
