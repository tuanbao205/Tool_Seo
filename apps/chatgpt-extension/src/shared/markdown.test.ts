import { describe, expect, it } from "vitest";
import { normalizeAppOrigin } from "./api-client";
import { combineTurnsToMarkdown } from "./markdown";

describe("chatgpt-extension shared helpers", () => {
  it("normalizes HTTPS production URLs and localhost dev URLs, rejecting insecure remote HTTP", () => {
    expect(normalizeAppOrigin("https://tool-seo-web.vercel.app/sources")).toBe("https://tool-seo-web.vercel.app");
    expect(normalizeAppOrigin("http://localhost:3000/")).toBe("http://localhost:3000");
    expect(() => normalizeAppOrigin("http://example.com")).toThrow("HTTPS");
  });

  it("preserves Q&A turn order when formatting Markdown", () => {
    const md = combineTurnsToMarkdown([
      { role: "assistant", content: "## Bảng giá\n| Loại | Giá |\n|---|---|\n| 3 lớp | 5.000đ |", order: 1, contentFormat: "markdown" },
      { role: "user", content: "Cho tôi bảng giá hộp carton", order: 0, contentFormat: "markdown" },
    ]);
    expect(md.indexOf("### Câu hỏi")).toBeLessThan(md.indexOf("### Trả lời"));
    expect(md).toContain("| 3 lớp | 5.000đ |");
  });
});
