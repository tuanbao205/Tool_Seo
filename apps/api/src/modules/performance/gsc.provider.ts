import { Injectable } from "@nestjs/common";
import type { ConnectorStatus, PerformanceRow, PerformanceSyncInput } from "@hupuna/contracts";
import { z } from "zod";
import { env } from "../../config/env";

const responseSchema = z.object({
  rows: z.array(z.object({
    keys: z.array(z.string()),
    clicks: z.number().nonnegative(),
    impressions: z.number().nonnegative(),
    ctr: z.number().min(0).max(1),
    position: z.number().nonnegative(),
  })).optional(),
}).passthrough();

interface GscResult { readonly status: ConnectorStatus; readonly rows: readonly PerformanceRow[]; readonly raw: unknown }

function status(state: ConnectorStatus["state"], detail: string): ConnectorStatus {
  return { id: "google-search-console", label: "Google Search Console", state, detail, checkedAt: new Date().toISOString() };
}

@Injectable()
export class GscProvider {
  get configured(): boolean {
    return Boolean(env.gscAccessToken && env.gscSiteUrl);
  }

  async sync(input: PerformanceSyncInput): Promise<GscResult> {
    if (!this.configured) return { status: status("not_configured", "Thiếu GSC_ACCESS_TOKEN hoặc GSC_SITE_URL"), rows: [], raw: null };
    try {
      const siteUrl = input.siteUrl || env.gscSiteUrl || "";
      const response = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, {
        method: "POST",
        headers: { Accept: "application/json", Authorization: `Bearer ${env.gscAccessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ startDate: input.startDate, endDate: input.endDate, dimensions: ["query", "page"], rowLimit: input.rowLimit, dataState: "final" }),
        signal: AbortSignal.timeout(env.providerHttpTimeoutMs * 2),
      });
      if (!response.ok) throw new Error(`GSC HTTP ${response.status}`);
      const raw: unknown = await response.json();
      const parsed = responseSchema.parse(raw);
      const rows = (parsed.rows ?? []).map((row) => ({ query: row.keys[0] ?? "", page: row.keys[1] ?? "", clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position }));
      return { status: status("active", `${rows.length} dòng Search Analytics`), rows, raw };
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : "GSC sync failed";
      return { status: status("degraded", detail), rows: [], raw: null };
    }
  }
}
