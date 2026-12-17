import type { KeywordRecord, ResearchRun, ResearchSnapshot } from "@hupuna/contracts";

export interface ResearchRepository {
  create(
    workspaceId: string,
    run: ResearchRun,
    keywords: readonly KeywordRecord[],
  ): Promise<ResearchSnapshot>;
  findSnapshot(workspaceId: string, runId: string): Promise<ResearchSnapshot | null>;
  findKeywords(
    workspaceId: string,
    runId: string,
    keywordIds: readonly string[],
  ): Promise<readonly KeywordRecord[]>;
}

export const RESEARCH_REPOSITORY = Symbol("RESEARCH_REPOSITORY");
