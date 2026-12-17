import { Injectable } from "@nestjs/common";
import { KEYWORD_DEMO, type CreateResearchRunInput } from "@hupuna/contracts";
import type {
  KeywordIntelligencePort,
  KeywordIntelligenceResult,
} from "./keyword-intelligence.port";

@Injectable()
export class FixtureKeywordIntelligence implements KeywordIntelligencePort {
  async analyze(
    _input: CreateResearchRunInput,
  ): Promise<KeywordIntelligenceResult> {
    return {
      keywords: KEYWORD_DEMO,
      providers: [
        {
          id: "fixture",
          label: "Local test fixture",
          status: "fixture",
          dataKind: "suggestions",
          itemCount: KEYWORD_DEMO.length,
          fetchedAt: new Date().toISOString(),
          detail: "Chỉ dùng cho test hoặc fallback local được bật tường minh.",
        },
      ],
    };
  }
}
