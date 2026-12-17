import { Injectable } from "@nestjs/common";
import type { ConnectorStatus, ContentItem, ContentScenario } from "@hupuna/contracts";
import { z } from "zod";
import { env } from "../../config/env";

const llmResponseSchema = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1) });
const scenariosSchema = z.object({ scenarios: z.array(z.object({ name: z.string(), angle: z.string(), title: z.string(), outline: z.array(z.object({ heading: z.string(), guidance: z.string() })).min(3) })).min(1).max(5) });

interface BriefProviderResult { readonly connector: ConnectorStatus; readonly mode: "llm" | "template"; readonly scenarios: readonly ContentScenario[]; readonly raw: unknown }

function connector(state: ConnectorStatus["state"], detail: string): ConnectorStatus {
  return { id: "llm", label: "LLM gateway", state, detail, checkedAt: new Date().toISOString() };
}

function templateScenarios(item: ContentItem, count: number, tone: string, feedback: readonly string[]): readonly ContentScenario[] {
  const angles = [
    ["Evidence-first", "Giải quyết nhu cầu mua bằng thông số, bằng chứng và FAQ"],
    ["Problem-solution", "Đi từ vấn đề thực tế đến cách chọn giải pháp phù hợp"],
    ["Comparison", "So sánh các lựa chọn, tiêu chí và trường hợp sử dụng"],
    ["How-to", "Hướng dẫn theo quy trình, checklist và lỗi thường gặp"],
    ["Local trust", "Nhấn mạnh năng lực cung ứng, địa phương và tín hiệu tin cậy"],
  ] as const;
  const learned = feedback.length > 0 ? ` Áp dụng góp ý: ${feedback.slice(0, 2).join("; ")}.` : "";
  return angles.slice(0, count).map(([name, angle], index) => ({
    name, angle, title: index === 0 ? item.title : `${item.primaryKeyword}: ${angle}`,
    outline: [
      { heading: `H1: ${item.primaryKeyword}`, guidance: `Mở bài đúng intent ${item.intent}, giọng ${tone}.${learned}` },
      { heading: "H2: Nhu cầu và tiêu chí lựa chọn", guidance: "Làm rõ đối tượng, bối cảnh sử dụng và tiêu chí có thể kiểm chứng." },
      { heading: "H2: Giải pháp và thông số", guidance: "Trình bày dữ liệu sản phẩm; không tạo claim nếu thiếu nguồn." },
      { heading: "H2: Câu hỏi thường gặp", guidance: "Trả lời câu hỏi ngắn, rõ và có đường dẫn hành động phù hợp." },
    ],
  }));
}

@Injectable()
export class LlmBriefProvider {
  get configured(): boolean { return Boolean(env.llmApiUrl && env.llmApiKey); }

  async generate(item: ContentItem, count: number, tone: string, feedback: readonly string[]): Promise<BriefProviderResult> {
    if (!this.configured) return { connector: connector("not_configured", "Dùng template vì thiếu LLM_API_URL/API_KEY"), mode: "template", scenarios: templateScenarios(item, count, tone, feedback), raw: null };
    try {
      const response = await fetch(env.llmApiUrl ?? "", {
        method: "POST",
        headers: { Accept: "application/json", Authorization: `Bearer ${env.llmApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: env.llmModel, temperature: 0.4, response_format: { type: "json_object" }, messages: [
          { role: "system", content: "Bạn là SEO strategist Việt Nam. Chỉ trả JSON hợp lệ gồm scenarios; không bịa metric/claim." },
          { role: "user", content: JSON.stringify({ item, scenarioCount: count, tone, reviewerFeedback: feedback }) },
        ] }),
        signal: AbortSignal.timeout(env.providerHttpTimeoutMs * 4),
      });
      if (!response.ok) throw new Error(`LLM HTTP ${response.status}`);
      const raw: unknown = await response.json();
      const content = llmResponseSchema.parse(raw).choices[0]?.message.content ?? "{}";
      const cleaned = content.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
      const parsed = scenariosSchema.parse(JSON.parse(cleaned));
      return { connector: connector("active", `${parsed.scenarios.length} kịch bản từ ${env.llmModel}`), mode: "llm", scenarios: parsed.scenarios, raw };
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : "LLM failed";
      return { connector: connector("degraded", `${detail}; đã fallback template`), mode: "template", scenarios: templateScenarios(item, count, tone, feedback), raw: null };
    }
  }
}
