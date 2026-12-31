// Pure SEO Prompt Generator for the zero-cost Human-in-the-loop ChatGPT workflow.

export type SeoPromptPreset = "research" | "outline" | "full_draft" | "compare_faq";

export type SeoPromptInput = {
  preset: SeoPromptPreset;
  keyword: string;
  secondaryKeywords?: string[];
  pageType?: "blog" | "product";
  targetSiteName?: string;
  audience?: string;
  targetWords?: number;
  extraNotes?: string;
};

export const SEO_PROMPT_PRESETS: Array<{ id: SeoPromptPreset; label: string; description: string }> = [
  {
    id: "research",
    label: "Nghiên cứu sâu & Góc nhìn thực tế",
    description: "Tổng hợp pain points, tiêu chí chọn mua, bảng thông số và sai lầm thường gặp để đưa vào AI Writer.",
  },
  {
    id: "outline",
    label: "Lập dàn ý chuẩn SEO (H1–H2–H3)",
    description: "Tạo khung dàn ý rõ Search Intent, phân bổ số từ từng mục, bảng so sánh và FAQ.",
  },
  {
    id: "compare_faq",
    label: "Bảng so sánh & Bộ FAQ chuyên sâu",
    description: "Tạo bảng đối chiếu quy cách, tiêu chí phân loại và 6–8 câu hỏi khách hàng hay hỏi nhất.",
  },
  {
    id: "full_draft",
    label: "Nháp nội dung tham khảo chi tiết",
    description: "Triển khai bản nháp chi tiết theo từ khóa để đối chiếu và biên tập lại trong Tool SEO.",
  },
];

/** Builds a structured Vietnamese SEO prompt ready to copy into ChatGPT (0 LLM tokens used). */
export function buildChatGptSeoPrompt(input: SeoPromptInput): string {
  const kw = input.keyword.trim() || "[TỪ KHÓA CHÍNH]";
  const secondary = (input.secondaryKeywords ?? []).map((k) => k.trim()).filter(Boolean);
  const pageLabel = input.pageType === "product" ? "Trang sản phẩm / Danh mục bán hàng" : "Bài viết Blog chuyên sâu";
  const siteLine = input.targetSiteName?.trim()
    ? `- Website xuất bản: ${input.targetSiteName.trim()}`
    : "- Ngành hàng: Bao bì, vật tư và phụ kiện đóng gói tại thị trường Việt Nam";
  const audienceLine = input.audience?.trim() || "Chủ shop online, cửa hàng, kho vận và doanh nghiệp đặt mua số lượng lớn";
  const words = input.targetWords && input.targetWords >= 500 ? input.targetWords : 1400;

  const header = [
    "Bạn là chuyên gia Content SEO và nghiên cứu sản phẩm tại thị trường Việt Nam.",
    "Hãy trả lời bằng tiếng Việt rõ ràng, mạch lạc, định dạng Markdown chuẩn (có Heading, bảng biểu và gạch đầu dòng khi phù hợp). Không bịa đặt số liệu hay giá bán chưa có căn cứ.",
    "",
    "### Thông tin đầu vào",
    `- Từ khóa chính: ${kw}`,
    ...(secondary.length > 0 ? [`- Từ khóa phụ / liên quan: ${secondary.join(", ")}`] : []),
    `- Loại trang: ${pageLabel}`,
    siteLine,
    `- Đối tượng người đọc: ${audienceLine}`,
    ...(input.extraNotes?.trim() ? [`- Ghi chú thêm: ${input.extraNotes.trim()}`] : []),
    "",
  ];

  if (input.preset === "research") {
    return [
      ...header,
      "### Yêu cầu nghiên cứu (để làm tài liệu nền viết bài SEO)",
      "1. Phân tích đúng Search Intent của người tìm kiếm và 3–5 câu hỏi quan trọng nhất họ cần giải đáp trước khi quyết định.",
      "2. Liệt kê các tiêu chí kỹ thuật / quy cách chọn mua quan trọng nhất, giải thích rõ mối liên hệ giữa thông số và lợi ích thực tế.",
      "3. Tạo 1 bảng so sánh các phân loại phổ biến (cột: Loại / Thông số tiêu biểu / Phù hợp với ai / Lưu ý khi chọn).",
      "4. Nêu 4–5 sai lầm thực tế người mua hay gặp và cách tránh cụ thể.",
      "5. Đề xuất bộ từ khóa ngữ nghĩa (Semantic/LSI) nên có trong bài viết.",
    ].join("\n");
  }

  if (input.preset === "outline") {
    return [
      ...header,
      `### Yêu cầu lập dàn ý SEO (tổng khoảng ${words} từ)`,
      "1. Gợi ý 1 SEO Title (50–60 ký tự) và 1 Meta Description (140–160 ký tự).",
      "2. Đưa ra cấu trúc H1, H2, H3 rõ ràng, ghi rõ mục tiêu số từ cho từng H2 (ví dụ: `H2: ... (200–250 từ)`).",
      "3. Dưới mỗi H2/H3, gạch đầu dòng 2–4 ý cụ thể cần triển khai (chỉ rõ mục nào nên trình bày dạng bảng hoặc các bước).",
      "4. Cuối dàn ý có mục Câu hỏi thường gặp (4–6 câu sát nhu cầu người mua).",
      "5. Tránh các mục định nghĩa chung chung dài dòng hoặc lặp ý giữa các heading.",
    ].join("\n");
  }

  if (input.preset === "compare_faq") {
    return [
      ...header,
      "### Yêu cầu bảng so sánh & FAQ chuyên sâu",
      "1. Tạo bảng Markdown so sánh chi tiết các lựa chọn/quy cách phổ biến liên quan đến từ khóa chính.",
      "2. Đưa ra quy tắc chọn nhanh theo 3 tình huống thực tế (nhu cầu ít/mua lẻ, shop đóng hàng mỗi ngày, kho/doanh nghiệp đặt số lượng lớn).",
      "3. Viết 6–8 câu hỏi thường gặp (FAQ) và câu trả lời ngắn gọn 2–4 câu, đi thẳng vào vấn đề, không quảng cáo sáo rỗng.",
    ].join("\n");
  }

  return [
    ...header,
    `### Yêu cầu triển khai bài viết tham khảo (khoảng ${words} từ)`,
    "1. Đưa ra SEO Title (50–60 ký tự), Meta Description (140–160 ký tự), H1 và Sapo mở bài 60–80 từ chứa từ khóa chính tự nhiên.",
    "2. Triển khai đầy đủ các mục H2/H3 giải quyết đúng nhu cầu người đọc, có ít nhất 1 bảng tổng hợp quy cách hoặc tiêu chí chọn.",
    "3. Giọng văn tự nhiên, chuyên nghiệp, đầy đủ chủ ngữ – vị ngữ, tránh văn phong sáo rỗng kiểu 'giải pháp hoàn hảo', 'lựa chọn hàng đầu'.",
    "4. Kết bài gọn 60–80 từ kèm gợi ý hành động rõ ràng.",
  ].join("\n");
}
