import { Buffer } from "node:buffer";
import { Injectable } from "@nestjs/common";
import type { ConnectorStatus, SerpResult } from "@hupuna/contracts";
import { z } from "zod";
import { env } from "../../config/env";

const responseSchema = z.object({
  status_code: z.number(),
  status_message: z.string(),
  tasks: z.array(z.object({
    status_code: z.number(),
    status_message: z.string(),
    result: z.array(z.object({
      items: z.array(z.object({
        type: z.string(),
        rank_group: z.number().int().positive().optional(),
        rank_absolute: z.number().int().positive().optional(),
        domain: z.string().optional(),
        title: z.string().nullable().optional(),
        url: z.string().optional(),
        description: z.string().nullable().optional(),
      }).passthrough()).nullable().optional(),
    }).passthrough()).nullable(),
  }).passthrough()),
});

interface SerpProviderResult {
  readonly status: ConnectorStatus;
  readonly results: readonly SerpResult[];
  readonly raw: unknown;
}

function status(state: ConnectorStatus["state"], detail: string): ConnectorStatus {
  return { id: "dataforseo-serp", label: "DataForSEO SERP", state, detail, checkedAt: new Date().toISOString() };
}

@Injectable()
export class DataForSeoSerpProvider {
  get configured(): boolean {
    return Boolean(env.dataForSeoLogin && env.dataForSeoPassword);
  }

  async analyze(keywords: readonly string[], country: string, language: string): Promise<SerpProviderResult> {
    if (!this.configured) return { status: status("not_configured", "Thiếu DATAFORSEO_LOGIN/PASSWORD"), results: [], raw: null };
    try {
      const response = await fetch("https://api.dataforseo.com/v3/serp/google/organic/live/advanced", {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Basic ${Buffer.from(`${env.dataForSeoLogin}:${env.dataForSeoPassword}`).toString("base64")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(keywords.map((keyword) => ({ keyword, location_name: env.dataForSeoLocationName, language_code: language, se_domain: country === "VN" ? "google.com.vn" : "google.com", depth: 20 }))),
        signal: AbortSignal.timeout(env.providerHttpTimeoutMs * 2),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const raw: unknown = await response.json();
      const payload = responseSchema.parse(raw);
      if (payload.status_code !== 20_000) throw new Error(payload.status_message);
      const results = payload.tasks.flatMap((task, taskIndex) =>
        (task.result ?? []).flatMap((result) => (result.items ?? []).flatMap((item) => {
          if (item.type !== "organic" || !item.url || !item.domain) return [];
          return [{ keyword: keywords[taskIndex] ?? "", rank: item.rank_group ?? item.rank_absolute ?? 1, domain: item.domain, title: item.title ?? item.domain, url: item.url, description: item.description ?? "" }];
        })),
      );
      return { status: status("active", `${results.length} organic results từ ${keywords.length} keyword`), results, raw };
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : "SERP provider failed";
      return { status: status("degraded", detail), results: [], raw: null };
    }
  }
}
