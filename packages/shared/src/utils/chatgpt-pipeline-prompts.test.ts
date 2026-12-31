import { describe, expect, it } from "vitest";
import {
  buildChatGptAllInOnePrompt,
  buildChatGptStep1KeywordPrompt,
  buildChatGptStep2CompetitorPrompt,
  buildChatGptStep3OutlinePrompt,
  extractLatestAssistantTurn,
  extractSecondaryFromKeywordResearch,
  isLikelyUnansweredPrompt,
  splitChatGptAllInOneResponse,
} from "./chatgpt-pipeline-prompts";

describe("chatgpt-pipeline-prompts", () => {
  it("builds progressive 3-step prompts carrying prior research context forward", () => {
    const ctx = {
      keyword: "thùng carton chuyển nhà",
      pageType: "product" as const,
      targetSiteName: "Hupuna",
      targetWords: 1600,
    };

    const p1 = buildChatGptStep1KeywordPrompt(ctx);
    expect(p1).toContain("BƯỚC 1");
    expect(p1).toContain("thùng carton chuyển nhà");

    const p2 = buildChatGptStep2CompetitorPrompt(ctx, "Từ khóa phụ: thùng carton dọn nhà, hộp carton 5 lớp");
    expect(p2).toContain("BƯỚC 2");
    expect(p2).toContain("thùng carton dọn nhà");

    const p3 = buildChatGptStep3OutlinePrompt(ctx, "Nghiên cứu từ khóa A", "Content Gap B");
    expect(p3).toContain("BƯỚC 3");
    expect(p3).toContain("Nghiên cứu từ khóa A");
    expect(p3).toContain("Content Gap B");
    expect(p3).toContain("Title SEO:");

    const all = buildChatGptAllInOnePrompt(ctx);
    expect(all).toContain("## PHẦN 1: NGHIÊN CỨU TỪ KHÓA");
    expect(all).toContain("## PHẦN 2: NGHIÊN CỨU ĐỐI THỦ & CONTENT GAP");
    expect(all).toContain("## PHẦN 3: DÀN Ý CHI TIẾT (OUTLINE)");
  });

  it("splits an All-in-One response into keyword research, competitor analysis, and outline", () => {
    const sample = [
      "=== PHẦN 1: NGHIÊN CỨU TỪ KHÓA ===",
      "- Search Intent: Commercial",
      "- Từ khóa phụ: thùng carton dọn nhà, thùng giấy chuyển nhà, thùng carton 5 lớp",
      "",
      "=== PHẦN 2: NGHIÊN CỨU ĐỐI THỦ & CONTENT GAP ===",
      "- Top đối thủ thiếu bảng tải trọng theo kích thước.",
      "",
      "=== PHẦN 3: DÀN Ý CHI TIẾT (OUTLINE) ===",
      "Title SEO: Thùng Carton Chuyển Nhà 5 Lớp Bền Đẹp | Hupuna",
      "Meta Description: Mua thùng carton chuyển nhà đủ cỡ, giao nhanh.",
      "H1: Thùng carton chuyển nhà",
      "H2: Cách chọn kích thước thùng carton chuyển nhà (250 từ)",
      "- Theo từng loại đồ đạc",
    ].join("\n");

    const split = splitChatGptAllInOneResponse(sample);
    expect(split.detectedSections).toBe(3);
    expect(split.keywordResearch).toContain("Search Intent");
    expect(split.competitorResearch).toContain("Content Gap".slice(0, 0) + "thiếu bảng tải trọng");
    expect(split.outlineText).toContain("H1: Thùng carton chuyển nhà");

    const secondary = extractSecondaryFromKeywordResearch(split.keywordResearch);
    expect(secondary).toEqual(["thùng carton dọn nhà", "thùng giấy chuyển nhà", "thùng carton 5 lớp"]);
  });

  it("falls back to splitting by Title SEO / H1 marker when markers are omitted", () => {
    const fallback = splitChatGptAllInOneResponse(
      "Phân tích ý định tìm kiếm rất rõ.\n\nH1: Hộp carton đóng hàng\nH2: Phân loại sóng (200 từ)",
    );
    expect(fallback.detectedSections).toBe(2);
    expect(fallback.keywordResearch).toContain("ý định tìm kiếm");
    expect(fallback.outlineText).toContain("H1: Hộp carton đóng hàng");
  });

  it("detects unanswered prompt template and extracts real ChatGPT reply when both are present", () => {
    const prompt = buildChatGptAllInOnePrompt({ keyword: "xốp nổ bọc hàng" });
    expect(isLikelyUnansweredPrompt(prompt, prompt)).toBe(true);
    expect(extractSecondaryFromKeywordResearch("- Từ khóa phụ: <8–12 từ khóa ngăn cách bằng dấu phẩy>")).toEqual([]);

    const fullTranscript = [
      "Bạn đã nói:",
      prompt,
      "",
      "ChatGPT đã nói:",
      "=== PHẦN 1: NGHIÊN CỨU TỪ KHÓA ===",
      "- Từ khóa phụ: xốp hơi bọc hàng, cuộn xốp nổ chống sốc",
      "",
      "=== PHẦN 2: NGHIÊN CỨU ĐỐI THỦ & CONTENT GAP ===",
      "- Đối thủ ít nói về độ dày bóng khí và khổ cuộn phổ biến.",
      "",
      "=== PHẦN 3: DÀN Ý CHI TIẾT (OUTLINE) ===",
      "Title SEO: Xốp Nổ Bọc Hàng Chống Sốc Đủ Khổ | Báo Giá Xưởng",
      "H1: Xốp nổ bọc hàng",
      "H2: Các khổ cuộn xốp nổ bọc hàng thông dụng (250 từ)",
    ].join("\n");

    expect(isLikelyUnansweredPrompt(fullTranscript, prompt)).toBe(false);
    expect(extractLatestAssistantTurn(fullTranscript)).toContain("xốp hơi bọc hàng");
    const split = splitChatGptAllInOneResponse(fullTranscript);
    expect(split.detectedSections).toBe(3);
    expect(split.keywordResearch).toContain("xốp hơi bọc hàng");
    expect(split.competitorResearch).toContain("độ dày bóng khí");
    expect(split.outlineText).toContain("H1: Xốp nổ bọc hàng");
  });

  it("handles backslash-escaped \\=== markers produced by ChatGPT Copy button", () => {
    const escaped = [
      "\\=== PHẦN 1: NGHIÊN CỨU TỪ KHÓA ===",
      "- Từ khóa phụ: màng pe quấn hàng, màng chít pe, cuộn màng pe",
      "",
      "\\=== PHẦN 2: NGHIÊN CỨU ĐỐI THỦ & CONTENT GAP ===",
      "- Đối thủ thiếu bảng so sánh độ dày mic và trọng lượng lõi giấy.",
      "",
      "\\=== PHẦN 3: DÀN Ý CHI TIẾT (OUTLINE) ===",
      "Title SEO: Màng PE là gì? Phân loại, công dụng và cách chọn phù hợp",
      "Meta Description: Tìm hiểu màng PE là gì, các loại quấn tay và quấn máy.",
      "H1: Màng PE là gì? Phân loại, công dụng và cách chọn màng PE phù hợp",
      "H2: Màng PE là gì? Đặc điểm và cấu tạo (250 từ)",
    ].join("\n");

    const split = splitChatGptAllInOneResponse(escaped);
    expect(split.detectedSections).toBe(3);
    expect(split.keywordResearch).toContain("màng pe quấn hàng");
    expect(split.competitorResearch).toContain("độ dày mic");
    expect(split.outlineText).toMatch(/^Title SEO: Màng PE là gì\?/);
    expect(split.outlineText).toContain("H1: Màng PE là gì?");
  });
});
