import { Inject } from "@nestjs/common";
import { buildKeywordGroups, type KeywordRecord, type ResearchRun, type ResearchSnapshot } from "@hupuna/contracts";
import type { Collection, Db, WithId } from "mongodb";
import { MONGO_DATABASE } from "../../database/mongo.constants";
import type { ResearchRepository } from "./research.repository";

interface ResearchRunDocument extends Omit<ResearchRun, "id" | "providers"> {
  readonly _id: string;
  readonly workspaceId: string;
  readonly providers?: ResearchRun["providers"];
}

interface ResearchKeywordDocument {
  readonly _id: string;
  readonly workspaceId: string;
  readonly runId: string;
  readonly keywordId: string;
  readonly record: KeywordRecord;
}

function toRun(document: WithId<ResearchRunDocument>): ResearchRun {
  const { _id, workspaceId: _workspaceId, ...run } = document;
  return { id: _id, ...run, providers: run.providers ?? [] };
}

export class MongoResearchRepository implements ResearchRepository {
  private readonly runs: Collection<ResearchRunDocument>;
  private readonly keywords: Collection<ResearchKeywordDocument>;

  constructor(@Inject(MONGO_DATABASE) database: Db) {
    this.runs = database.collection<ResearchRunDocument>("research_runs");
    this.keywords = database.collection<ResearchKeywordDocument>("research_keywords");
  }

  async create(workspaceId: string, run: ResearchRun, keywords: readonly KeywordRecord[]): Promise<ResearchSnapshot> {
    const { id, ...data } = run;
    await this.runs.insertOne({ _id: id, workspaceId, ...data });
    if (keywords.length > 0) {
      await this.keywords.insertMany(keywords.map((record) => ({
        _id: `${id}:${record.id}`,
        workspaceId,
        runId: id,
        keywordId: record.id,
        record,
      })));
    }
    return { run, keywords, groups: buildKeywordGroups(keywords) };
  }

  async findSnapshot(workspaceId: string, runId: string): Promise<ResearchSnapshot | null> {
    const run = await this.runs.findOne({ _id: runId, workspaceId });
    if (!run) return null;
    const documents = await this.keywords.find({ workspaceId, runId }).toArray();
    const keywords = documents.map((document) => document.record);
    return { run: toRun(run), keywords, groups: buildKeywordGroups(keywords) };
  }

  async findKeywords(workspaceId: string, runId: string, keywordIds: readonly string[]): Promise<readonly KeywordRecord[]> {
    const documents = await this.keywords.find({ workspaceId, runId, keywordId: { $in: [...keywordIds] } }).toArray();
    return documents.map((document) => document.record);
  }
}
