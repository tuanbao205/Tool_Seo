import { Injectable } from "@nestjs/common";
import type { ContentItem, SendKeywordsToStrategyInput, StrategyDispatchResult } from "@hupuna/contracts";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { ResearchService } from "../research/research.service";
import { WorkflowService } from "../workflow/workflow.service";

@Injectable()
export class StrategyService {
  constructor(
    private readonly researchService: ResearchService,
    private readonly workflowService: WorkflowService,
  ) {}

  async dispatch(user: AuthenticatedUser, input: SendKeywordsToStrategyInput): Promise<StrategyDispatchResult> {
    const keywords = await this.researchService.resolveKeywords(user, input.runId, input.keywordIds);
    const existing = await this.workflowService.list(user, 1, 100);
    const existingKeywords = new Set(existing.data.map((item) => item.primaryKeyword.toLocaleLowerCase("vi")));
    const createdItems: ContentItem[] = [];
    const skippedKeywordIds: string[] = [];
    for (const keyword of keywords) {
      if (existingKeywords.has(keyword.keyword.toLocaleLowerCase("vi"))) {
        skippedKeywordIds.push(keyword.id);
        continue;
      }
      const item = await this.workflowService.create(user, {
        title: `Kế hoạch SEO: ${keyword.keyword}`,
        primaryKeyword: keyword.keyword,
        intent: keyword.intent,
      });
      createdItems.push(item);
      existingKeywords.add(keyword.keyword.toLocaleLowerCase("vi"));
    }
    return { createdItems, skippedKeywordIds };
  }
}
