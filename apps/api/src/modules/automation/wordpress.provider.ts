import { Buffer } from "node:buffer";
import { Injectable } from "@nestjs/common";
import type { ConnectorStatus, PublishContentInput } from "@hupuna/contracts";
import { z } from "zod";
import { env } from "../../config/env";

const responseSchema = z.object({ id: z.union([z.number(), z.string()]), link: z.string().optional() }).passthrough();
interface WordPressResult { readonly connector: ConnectorStatus; readonly remoteId: string | null; readonly remoteUrl: string | null; readonly status: "not_configured" | "failed" | "published"; readonly raw: unknown }

function connector(state: ConnectorStatus["state"], detail: string): ConnectorStatus {
  return { id: "wordpress", label: "WordPress", state, detail, checkedAt: new Date().toISOString() };
}

@Injectable()
export class WordPressProvider {
  get configured(): boolean { return Boolean(env.wordpressUrl && env.wordpressUsername && env.wordpressAppPassword); }

  async publish(input: PublishContentInput): Promise<WordPressResult> {
    if (!this.configured) return { connector: connector("not_configured", "Thiếu WordPress URL/username/application password"), remoteId: null, remoteUrl: null, status: "not_configured", raw: null };
    try {
      const endpoint = new URL("/wp-json/wp/v2/posts", env.wordpressUrl).href;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { Accept: "application/json", Authorization: `Basic ${Buffer.from(`${env.wordpressUsername}:${env.wordpressAppPassword}`).toString("base64")}`, "Content-Type": "application/json" },
        body: JSON.stringify({ title: input.title, content: input.content, excerpt: input.excerpt, status: input.mode }),
        signal: AbortSignal.timeout(env.providerHttpTimeoutMs * 3),
      });
      if (!response.ok) throw new Error(`WordPress HTTP ${response.status}`);
      const raw: unknown = await response.json();
      const parsed = responseSchema.parse(raw);
      return { connector: connector("active", `Đã tạo WordPress ${input.mode}`), remoteId: String(parsed.id), remoteUrl: parsed.link ?? null, status: "published", raw };
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : "WordPress publish failed";
      return { connector: connector("degraded", detail), remoteId: null, remoteUrl: null, status: "failed", raw: null };
    }
  }
}
