import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import type {
  CreateResearchRunInput,
  ResearchSnapshot,
} from "@hupuna/contracts";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { OperationsLedgerService } from "../operations/operations-ledger.service";
import {
  KEYWORD_INTELLIGENCE,
  type KeywordIntelligencePort,
} from "../providers/keyword-intelligence.port";
import {
  RESEARCH_REPOSITORY,
  type ResearchRepository,
} from "./research.repository";

@Injectable()
export class ResearchService {
  constructor(
    @Inject(RESEARCH_REPOSITORY)
    private readonly repository: ResearchRepository,
    @Inject(KEYWORD_INTELLIGENCE)
    private readonly intelligence: KeywordIntelligencePort,
    @Optional() private readonly ledger?: OperationsLedgerService,
  ) {}

  async analyze(
    user: AuthenticatedUser,
    input: CreateResearchRunInput,
  ): Promise<ResearchSnapshot> {
    const execute = () => this.executeAnalysis(user, input);
    return this.ledger
      ? this.ledger.runJob(user.workspaceId, "keyword-research", "multi-source", 1, execute)
      : execute();
  }

  private async executeAnalysis(
    user: AuthenticatedUser,
    input: CreateResearchRunInput,
  ): Promise<ResearchSnapshot> {
    const intelligence = await this.intelligence.analyze(input);
    const run = {
      id: randomUUID(),
      seed: input.seed.trim(),
      country: input.country,
      language: input.language,
      status: "completed" as const,
      totalKeywords: intelligence.keywords.length,
      providers: [...intelligence.providers],
      createdAt: new Date().toISOString(),
    };
    const snapshot = await this.repository.create(
      user.workspaceId,
      run,
      intelligence.keywords,
    );
    if (this.ledger) {
      await this.ledger.recordArtifact(
        user.workspaceId,
        "multi-source",
        "keyword-research",
        snapshot,
      );
      await this.ledger.emit(user.workspaceId, "research.completed", run.id, {
        seed: run.seed,
        totalKeywords: run.totalKeywords,
      });
    }
    return snapshot;
  }

  async getSnapshot(
    user: AuthenticatedUser,
    runId: string,
  ): Promise<ResearchSnapshot> {
    const snapshot = await this.repository.findSnapshot(
      user.workspaceId,
      runId,
    );
    if (!snapshot)
      throw new NotFoundException({
        errorCode: "RESEARCH_RUN_NOT_FOUND",
        message: "Không tìm thấy research run",
      });
    return snapshot;
  }

  async resolveKeywords(
    user: AuthenticatedUser,
    runId: string,
    keywordIds: readonly string[],
  ) {
    await this.getSnapshot(user, runId);
    const uniqueIds = [...new Set(keywordIds)];
    const keywords = await this.repository.findKeywords(
      user.workspaceId,
      runId,
      uniqueIds,
    );
    if (keywords.length !== uniqueIds.length) {
      throw new BadRequestException({
        errorCode: "KEYWORDS_NOT_FOUND",
        message: "Một hoặc nhiều keyword không thuộc research run",
      });
    }
    return keywords;
  }
}
