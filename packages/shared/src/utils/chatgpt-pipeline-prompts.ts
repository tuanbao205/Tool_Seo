// Pure 3-step & All-in-One ChatGPT SEO research/competitor/outline prompt builders and response splitter.

export type ChatGptPipelineContext = {
  keyword: string;
  secondaryKeywords?: string[];
  pageType?: "blog" | "product";
  targetSiteName?: string;
  targetWords?: number;
  notes?: string;
};

export type SplitAllInOneResult = {
  keywordResearch: string;
  competitorResearch: string;
  outlineText: string;
  detectedSections: number;
};

const MAX_CONTEXT_SNIPPET = 2800;

function trimContext(text: string, max = MAX_CONTEXT_SNIPPET): string {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).trim()}\n[...đã rút gọn phần còn lại...]`;
}

function commonContextLines(ctx: ChatGptPipelineContext): string[] {
  const kw = ctx.keyword.trim() || "[TỪ KHÓA CHÍNH]";
  const sec = (ctx.secondaryKeywords ?? []).map((k) => k.trim()).filter(Boolean);
  const pageLabel =
    ctx.pageType === "product" ? "Trang sản phẩm / Danh mục bán hàng" : "Bài viết Blog chuẩn SEO";
  const siteLine = ctx.targetSiteName?.trim()
    ? `- Website xuất bản: ${ctx.targetSiteName.trim()}`
    : "- Thị trường: Google Việt Nam (tiếng Việt)";
  return [
    `- Từ khóa chính: ${kw}`,
    ...(sec.length > 0 ? [`- Từ khóa phụ gợi ý: ${sec.join(", ")}`] : []),
    `- Loại trang: ${pageLabel}`,
    siteLine,
    `- Độ dài bài viết mục tiêu: khoảng ${ctx.targetWords || 1400} từ`,
    ...(ctx.notes?.trim() ? [`- Ghi chú thêm: ${ctx.notes.trim()}`] : []),
  ];
}

/** Step 1: Keyword Research prompt for ChatGPT. */
export function buildChatGptStep1KeywordPrompt(ctx: ChatGptPipelineContext): string {
  return [
    "Bạn là chuyên gia SEO tại Việt Nam. Hãy thực hiện **BƯỚC 1: NGHIÊN CỨU TỪ KHÓA** cho chủ đề sau:",
    ...commonContextLines(ctx),
    "",
    "Trình bày rõ ràng bằng Markdown gồm các mục:",
    "1. **Search Intent chính & phụ:** Người tìm kiếm thực sự muốn biết hoặc mua gì?",
    "2. **Từ khóa phụ (8–12 từ):** Liệt kê ngắn gọn, ngăn cách bằng dấu phẩy ở 1 dòng riêng sau nhãn `Từ khóa phụ:`.",
    "3. **Từ khóa Long-tail & Semantic/LSI (10–15 cụm):** Các thuật ngữ chuyên môn, thông số, quy cách cần xuất hiện tự nhiên.",
    "4. **5–7 câu hỏi thực tế** khách hàng Việt Nam hay thắc mắc trước khi ra quyết định.",
  ].join("\n");
}

/** Step 2: Competitor & Content Gap analysis prompt using Step 1 findings. */
export function buildChatGptStep2CompetitorPrompt(
  ctx: ChatGptPipelineContext,
  keywordResearch = "",
): string {
  const step1Block = keywordResearch.trim()
    ? ["", "### Kết quả nghiên cứu từ khóa (Bước 1):", trimContext(keywordResearch), ""]
    : [""];

  return [
    "Bạn là chuyên gia phân tích đối thủ SEO tại Việt Nam. Hãy sử dụng tìm kiếm web (nếu có) và kinh nghiệm ngành để thực hiện **BƯỚC 2: NGHIÊN CỨU ĐỐI THỦ & CONTENT GAP** cho:",
    ...commonContextLines(ctx),
    ...step1Block,
    "Trình bày rõ ràng bằng Markdown gồm các mục:",
    "1. **Cấu trúc phổ biến của top 5–10 bài đối thủ trên Google Việt Nam:** Họ thường triển khai những mục H2 nào?",
    "2. **Điểm mạnh cần học hỏi** (bảng thông số, ví dụ thực tế, tiêu chí chọn mua...).",
    "3. **Content Gap (điểm đối thủ viết sơ sài hoặc bỏ sót):** Nêu 4–6 góc nhìn/dữ kiện thực tế để bài viết của mình hữu ích và khác biệt hơn.",
    "4. **Bảng thông số / tiêu chí đối chiếu gợi ý** (trình bày sẵn dạng bảng Markdown, không bịa giá bán chưa có căn cứ).",
  ].join("\n");
}

/** Step 3: Outline generation prompt formatted strictly for Tool SEO's outline parser. */
export function buildChatGptStep3OutlinePrompt(
  ctx: ChatGptPipelineContext,
  keywordResearch = "",
  competitorResearch = "",
): string {
  const refs: string[] = [];
  if (keywordResearch.trim()) {
    refs.push("### Dữ liệu Bước 1 (Nghiên cứu từ khóa):", trimContext(keywordResearch, 2000));
  }
  if (competitorResearch.trim()) {
    refs.push("### Dữ liệu Bước 2 (Nghiên cứu đối thủ & Content Gap):", trimContext(competitorResearch, 2000));
  }

  return [
    "Bạn là chuyên gia lập dàn ý SEO. Dựa trên dữ liệu nghiên cứu bên dưới, hãy thực hiện **BƯỚC 3: LÊN DÀN Ý CHI TIẾT (OUTLINE)** để đưa vào hệ thống viết bài chuẩn SEO:",
    ...commonContextLines(ctx),
    ...(refs.length > 0 ? ["", ...refs, ""] : [""]),
    "### BẮT BUỘC XUẤT ĐÚNG ĐỊNH DẠNG SAU (để hệ thống tự động đọc dàn ý):",
    "Title SEO: <50–60 ký tự, chứa từ khóa chính>",
    "Meta Description: <140–160 ký tự, rõ lợi ích, tự nhiên>",
    "H1: <Tiêu đề H1 rõ ràng, chứa từ khóa chính>",
    "H2: <Tiêu đề mục 1> (200–250 từ)",
    "- <Ý chính 1 cần nói cụ thể>",
    "- <Ý chính 2, ghi rõ nếu cần trình bày dạng bảng/danh sách>",
    "H2: <Tiêu đề mục 2> (250–300 từ)",
    "H3: <Mục con 2.1>",
    "- <Ý cụ thể>",
    "H3: <Mục con 2.2>",
    "- <Ý cụ thể>",
    "H2: Câu hỏi thường gặp",
    "- <Câu hỏi 1?>",
    "- <Câu hỏi 2?>",
    "- <Câu hỏi 3?>",
    "- <Câu hỏi 4?>",
    "",
    "Lưu ý: Không thêm lời giải thích mở đầu/kết thúc thừa, không thêm dấu `#` trước `H1:/H2:/H3:` và không bọc heading trong dấu `**`.",
  ].join("\n");
}

/** Single-turn All-in-One prompt performing Steps 1 + 2 + 3 in one ChatGPT response with clean markers. */
export function buildChatGptAllInOnePrompt(ctx: ChatGptPipelineContext): string {
  return [
    "Bạn là chuyên gia SEO tại thị trường Việt Nam. Hãy thực hiện trọn bộ 3 bước (Nghiên cứu từ khóa → Phân tích đối thủ & Content Gap → Lên Outline chuẩn SEO) trong MỘT câu trả lời duy nhất cho:",
    ...commonContextLines(ctx),
    "",
    "BẮT BUỘC chia câu trả lời thành ĐÚNG 3 PHẦN với 3 dòng tiêu đề mốc nguyên văn sau để hệ thống tự tách:",
    "",
    "## PHẦN 1: NGHIÊN CỨU TỪ KHÓA",
    "- Search Intent chính & phụ.",
    "- Từ khóa phụ: <8–12 từ khóa ngăn cách bằng dấu phẩy>",
    "- Semantic / LSI Keywords và 5 câu hỏi thực tế của người mua.",
    "",
    "## PHẦN 2: NGHIÊN CỨU ĐỐI THỦ & CONTENT GAP",
    "- Cấu trúc phổ biến của bài top Google Việt Nam.",
    "- 4–6 điểm Content Gap và bảng tiêu chí / thông số cần có (không bịa giá bán).",
    "",
    "## PHẦN 3: DÀN Ý CHI TIẾT (OUTLINE)",
    "Title SEO: <50–60 ký tự>",
    "Meta Description: <140–160 ký tự>",
    "H1: <Tiêu đề H1 chứa từ khóa chính>",
    "H2: <Mục 1> (200–250 từ)",
    "- <Ý chính 1>",
    "- <Ý chính 2>",
    "(Tiếp tục các H2/H3 phù hợp tổng số từ mục tiêu, kết thúc bằng `H2: Câu hỏi thường gặp` với 4–5 câu hỏi. Không thêm dấu `#` trước `H1:/H2:/H3:` và không bọc heading trong `**`.)",
  ].join("\n");
}

const PROMPT_PLACEHOLDER_PATTERNS = [
  /<8[–-]12\s+từ\s+khóa/i,
  /<50[–-]60\s+ký\s+tự/i,
  /<140[–-]160\s+ký\s+tự/i,
  /<Tiêu\s+đề\s+H1/i,
  /<Tiêu\s+đề\s+mục\s+1>/i,
  /<Mục\s+1>\s*\(200[–-]250\s+từ\)/i,
];

function normalizeForCompare(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/\s+/g, " ").trim().toLowerCase();
}

/** Extracts the last assistant reply when a pasted/synced text includes user + ChatGPT turns. */
export function extractLatestAssistantTurn(raw: string): string {
  const text = raw.replace(/\r\n?/g, "\n").trim();
  if (!text) return "";

  const turnMarker =
    /(?:^|\n)\s*(?:#{1,3}\s*)?(?:\*{0,2})(?:Assistant|ChatGPT(?:\s+(?:said|đã nói))?)\s*:?(?:\*{0,2})\s*\n+/gi;
  const matches = Array.from(text.matchAll(turnMarker));
  if (matches.length === 0) return text;

  const last = matches[matches.length - 1];
  const start = (last.index ?? 0) + last[0].length;
  const extracted = text.slice(start).trim();
  return extracted || text;
}

function buildSectionHeaderRegex(sectionNum: 1 | 2 | 3): RegExp {
  // Matches `=== PHẦN 1 ...`, `\=== PHẦN 1 ...`, `## PHẦN 1 ...`, `**PHẦN 1: ...**`, etc.
  return new RegExp(
    `(?:^|\\n)[ \\t]*(?:\\\\?(?:#{1,4}|={2,5}|\\*{1,2}|_{1,2})[ \\t]*)*PHẦN[ \\t]*${sectionNum}\\b[^\\n]*(?:\\n|$)`,
    "gi",
  );
}

/** Returns true if pasted text is still the unanswered prompt template rather than ChatGPT's reply. */
export function isLikelyUnansweredPrompt(raw: string, sentPrompt?: string): boolean {
  const cleaned = extractLatestAssistantTurn(raw);
  if (!cleaned) return false;

  if (sentPrompt && normalizeForCompare(cleaned) === normalizeForCompare(sentPrompt)) {
    return true;
  }

  const hits = PROMPT_PLACEHOLDER_PATTERNS.filter((re) => re.test(cleaned)).length;
  if (hits >= 2) {
    // Allow when the text ALSO has a second PHẦN 1..3 block after the template (full conversation paste).
    const p1Count = Array.from(cleaned.matchAll(buildSectionHeaderRegex(1))).length;
    return p1Count < 2;
  }
  return false;
}

/** Splits an All-in-One ChatGPT response into Step 1 (keywords), Step 2 (competitors), and Step 3 (outline). */
export function splitChatGptAllInOneResponse(raw: string): SplitAllInOneResult {
  const text = extractLatestAssistantTurn(raw);
  if (!text) {
    return { keywordResearch: "", competitorResearch: "", outlineText: "", detectedSections: 0 };
  }

  const p1All = Array.from(text.matchAll(buildSectionHeaderRegex(1)));
  const p2All = Array.from(text.matchAll(buildSectionHeaderRegex(2)));
  const p3All = Array.from(text.matchAll(buildSectionHeaderRegex(3)));

  // Pick the LAST valid triple (p1 < p2 < p3) so pasting prompt + reply skips the prompt template.
  for (let i = p1All.length - 1; i >= 0; i -= 1) {
    const m1 = p1All[i];
    if (m1.index === undefined) continue;
    const m2 = p2All.find((m) => m.index !== undefined && m.index > m1.index!);
    if (!m2 || m2.index === undefined) continue;
    const m3 = p3All.find((m) => m.index !== undefined && m.index > m2.index!);
    if (!m3 || m3.index === undefined) continue;

    const s1 = text.slice(m1.index + m1[0].length, m2.index).trim();
    const s2 = text.slice(m2.index + m2[0].length, m3.index).trim();
    const s3 = text.slice(m3.index + m3[0].length).trim();
    return { keywordResearch: s1, competitorResearch: s2, outlineText: s3, detectedSections: 3 };
  }

  // Fallback: prefer Title SEO (which precedes Meta Description & H1) before falling back to H1.
  const titleMatches = Array.from(
    text.matchAll(/(?:^|\n)[ \t]*(?:\*{0,2}(?:Title SEO|SEO Title)\s*:[^\n]*)/gi),
  ).filter((m) => !/<50[–-]60/i.test(m[0]));
  const h1Matches = Array.from(
    text.matchAll(/(?:^|\n)[ \t]*(?:\*{0,2}H1\s*:[^\n]*)/gi),
  ).filter((m) => !/<Tiêu\s+đề/i.test(m[0]));

  const realOutline = titleMatches[titleMatches.length - 1] ?? h1Matches[h1Matches.length - 1];
  if (realOutline && realOutline.index !== undefined) {
    const researchPart = text.slice(0, realOutline.index).trim();
    const outlinePart = text.slice(realOutline.index).trim();
    return {
      keywordResearch: researchPart,
      competitorResearch: "",
      outlineText: outlinePart,
      detectedSections: researchPart ? 2 : 1,
    };
  }

  return {
    keywordResearch: text,
    competitorResearch: "",
    outlineText: "",
    detectedSections: 1,
  };
}

/** Extracts comma-separated secondary keywords from Step 1 research text if present. */
export function extractSecondaryFromKeywordResearch(text: string): string[] {
  const match = text.match(/từ\s*khóa\s*phụ\s*[:\-]\s*([^\n]+)/i);
  if (!match) return [];
  const raw = match[1].replace(/\*\*/g, "").trim();
  if (/^<.*>$/.test(raw) || /ngăn cách bằng dấu phẩy/i.test(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;]+/)) {
    const clean = part.replace(/^[-*•\d.)\s]+/, "").trim();
    if (clean.length < 2 || clean.length > 80 || clean.includes("<")) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 15) break;
  }
  return out;
}
