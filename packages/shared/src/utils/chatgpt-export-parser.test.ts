import { describe, expect, it } from "vitest";
import {
  countSourceWords,
  formatMessagesAsMarkdown,
  parseChatGptExportJson,
  suggestSourceTitle,
} from "./chatgpt-export-parser";

describe("chatgpt-export-parser", () => {
  it("parses official ChatGPT conversations.json along the active branch in order", () => {
    const sample = JSON.stringify([
      {
        id: "conv-1",
        title: "So sánh màng PE và xốp nổ",
        update_time: 1735600000,
        current_node: "n3",
        mapping: {
          n1: { id: "n1", parent: null, message: { author: { role: "system" }, content: { parts: ["hidden"] } } },
          n2: {
            id: "n2",
            parent: "n1",
            message: { author: { role: "user" }, content: { parts: ["So sánh màng PE và xốp nổ"] }, create_time: 1735599000 },
          },
          n3: {
            id: "n3",
            parent: "n2",
            message: {
              author: { role: "assistant" },
              content: { parts: ["| Loại | Công dụng |\n|---|---|\n| Màng PE | Chống bụi, cố định |"] },
              create_time: 1735599500,
            },
          },
        },
      },
    ]);

    const convs = parseChatGptExportJson(sample);
    expect(convs).toHaveLength(1);
    expect(convs[0].title).toBe("So sánh màng PE và xốp nổ");
    expect(convs[0].messages).toHaveLength(2);
    expect(convs[0].messages[0].role).toBe("user");
    expect(convs[0].messages[1].role).toBe("assistant");
    expect(convs[0].markdown).toContain("### Câu hỏi");
    expect(convs[0].markdown).toContain("| Màng PE | Chống bụi, cố định |");
    expect(convs[0].wordCount).toBeGreaterThan(10);
  });

  it("throws a clear error on invalid JSON and suggests title from Markdown heading", () => {
    expect(() => parseChatGptExportJson("{invalid")).toThrow("JSON");
    expect(suggestSourceTitle("## **Băng dính đóng hàng giá sỉ**\nNội dung")).toBe("Băng dính đóng hàng giá sỉ");
    expect(countSourceWords("  Một   hai ba  ")).toBe(3);
    const md = formatMessagesAsMarkdown([
      { role: "assistant", content: "Trả lời", order: 1, contentFormat: "markdown" },
      { role: "user", content: "Hỏi", order: 0, contentFormat: "markdown" },
    ]);
    expect(md.indexOf("Hỏi")).toBeLessThan(md.indexOf("Trả lời"));
  });
});
