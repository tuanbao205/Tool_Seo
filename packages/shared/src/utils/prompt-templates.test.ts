import { describe, expect, it } from "vitest";
import { buildChatGptSeoPrompt, SEO_PROMPT_PRESETS } from "./prompt-templates";

describe("prompt-templates", () => {
  it("generates structured prompts for every preset with keyword and site context", () => {
    expect(SEO_PROMPT_PRESETS).toHaveLength(4);
    for (const preset of SEO_PROMPT_PRESETS) {
      const prompt = buildChatGptSeoPrompt({
        preset: preset.id,
        keyword: "thùng carton 5 lớp",
        secondaryKeywords: ["thùng carton giá sỉ", "hộp carton đóng hàng"],
        pageType: "product",
        targetSiteName: "Hupuna",
        targetWords: 1500,
      });
      expect(prompt).toContain("thùng carton 5 lớp");
      expect(prompt).toContain("thùng carton giá sỉ");
      expect(prompt).toContain("Hupuna");
    }
  });
});
