import { afterEach, describe, expect, it, vi } from "vitest";
import type { ContentItem } from "@hupuna/contracts";
import { LlmBriefProvider } from "./llm-brief.provider";
import { WordPressProvider } from "./wordpress.provider";
import { env } from "../../config/env";

const originalEnv = {
  llmApiUrl: env.llmApiUrl,
  llmApiKey: env.llmApiKey,
  wordpressUrl: env.wordpressUrl,
  wordpressUsername: env.wordpressUsername,
  wordpressAppPassword: env.wordpressAppPassword,
};

function patchEnv(values: Record<string, unknown>): void {
  Object.assign(env as unknown as Record<string, unknown>, values);
}

const item: ContentItem = {
  id: "b6de9bf4-b821-42f7-9f5a-26f31b11a5ad",
  projectId: "d438a856-c555-4ca6-88f3-1867a116c912",
  title: "Hộp carton đóng hàng theo quy cách",
  primaryKeyword: "hộp carton",
  intent: "commercial",
  status: "brief_draft",
  score: 0,
  owner: "Tester",
  reviewer: null,
  dueDate: null,
  updatedAt: new Date().toISOString(),
  version: 1,
};

describe("automation providers without credentials", () => {
  afterEach(() => {
    patchEnv(originalEnv);
    vi.unstubAllGlobals();
  });
  it("creates labelled template scenarios and applies reviewer feedback", async () => {
    const result = await new LlmBriefProvider().generate(item, 3, "chuyên nghiệp", ["Thêm bằng chứng nguồn"]);
    expect(result.mode).toBe("template");
    expect(result.connector.state).toBe("not_configured");
    expect(result.scenarios).toHaveLength(3);
    expect(result.scenarios[0]?.outline[0]?.guidance).toContain("Thêm bằng chứng nguồn");
  });

  it("returns not_configured and never fabricates a WordPress post", async () => {
    const result = await new WordPressProvider().publish({ title: item.title, content: "<p>Nội dung hợp lệ dài hơn hai mươi ký tự.</p>", excerpt: "", mode: "draft" });
    expect(result).toMatchObject({ status: "not_configured", remoteId: null, remoteUrl: null });
  });

  it("parses structured LLM scenarios and falls back when the gateway fails", async () => {
    patchEnv({ llmApiUrl: "https://llm.example/v1/chat", llmApiKey: "secret" });
    const scenarios = { scenarios: [{ name: "Evidence", angle: "Thông số", title: item.title, outline: [{ heading: "H1", guidance: "Mở bài" }, { heading: "H2", guidance: "Thông số" }, { heading: "FAQ", guidance: "Câu hỏi" }] }] };
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(scenarios) } }] })))
      .mockResolvedValueOnce(new Response("error", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    const provider = new LlmBriefProvider();
    const success = await provider.generate(item, 1, "chuyên nghiệp", []);
    const fallback = await provider.generate(item, 1, "chuyên nghiệp", []);
    expect(success).toMatchObject({ mode: "llm", connector: { state: "active" } });
    expect(fallback).toMatchObject({ mode: "template", connector: { state: "degraded" } });
  });

  it("creates a WordPress draft and reports HTTP failure without a fake remote id", async () => {
    patchEnv({ wordpressUrl: "https://cms.example", wordpressUsername: "editor", wordpressAppPassword: "secret" });
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 42, link: "https://cms.example/post" })))
      .mockResolvedValueOnce(new Response("denied", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    const provider = new WordPressProvider();
    const input = { title: item.title, content: "<p>Nội dung hợp lệ dài hơn hai mươi ký tự.</p>", excerpt: "", mode: "draft" as const };
    const success = await provider.publish(input);
    const failure = await provider.publish(input);
    expect(success).toMatchObject({ status: "published", remoteId: "42", remoteUrl: "https://cms.example/post" });
    expect(failure).toMatchObject({ status: "failed", remoteId: null });
  });

  it("normalizes non-Error failures and an optional WordPress link", async () => {
    patchEnv({ llmApiUrl: "https://llm.example", llmApiKey: "secret", wordpressUrl: "https://cms.example", wordpressUsername: "editor", wordpressAppPassword: "secret" });
    const llmFetch = vi.fn<typeof fetch>().mockRejectedValue("offline");
    vi.stubGlobal("fetch", llmFetch);
    const llm = await new LlmBriefProvider().generate(item, 1, "rõ ràng", []);
    expect(llm.connector.detail).toContain("LLM failed");

    const wpFetch = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "post-1" })))
      .mockRejectedValueOnce("offline");
    vi.stubGlobal("fetch", wpFetch);
    const provider = new WordPressProvider();
    const input = { title: item.title, content: "<p>Nội dung hợp lệ dài hơn hai mươi ký tự.</p>", excerpt: "", mode: "draft" as const };
    await expect(provider.publish(input)).resolves.toMatchObject({ status: "published", remoteUrl: null });
    await expect(provider.publish(input)).resolves.toMatchObject({ status: "failed", connector: { detail: "WordPress publish failed" } });
  });
});
