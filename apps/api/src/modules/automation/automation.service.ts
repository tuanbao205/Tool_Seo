import { randomUUID } from "node:crypto";
import { ConflictException, Inject, Injectable } from "@nestjs/common";
import type { FeedbackInput, FeedbackRecord, GenerateBriefInput, GeneratedBrief } from "@hupuna/contracts";
import type { Collection, Db, WithId } from "mongodb";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { MONGO_DATABASE } from "../../database/mongo.constants";
import { OperationsLedgerService } from "../operations/operations-ledger.service";
import { WorkflowService } from "../workflow/workflow.service";
import { LlmBriefProvider } from "./llm-brief.provider";

interface BriefDocument extends Omit<GeneratedBrief, "id"> { readonly _id: string; readonly workspaceId: string }
interface FeedbackDocument extends Omit<FeedbackRecord, "id"> { readonly _id: string; readonly workspaceId: string }

function toBrief(document: WithId<BriefDocument>): GeneratedBrief {
  const { _id, workspaceId: _workspaceId, ...data } = document;
  return { id: _id, ...data };
}

@Injectable()
export class AutomationService {
  private readonly briefs: Collection<BriefDocument>;
  private readonly feedback: Collection<FeedbackDocument>;

  constructor(
    @Inject(MONGO_DATABASE) database: Db,
    private readonly workflow: WorkflowService,
    private readonly provider: LlmBriefProvider,
    private readonly ledger: OperationsLedgerService,
  ) {
    this.briefs = database.collection<BriefDocument>("generated_briefs");
    this.feedback = database.collection<FeedbackDocument>("feedback_records");
  }

  async generateBrief(user: AuthenticatedUser, contentItemId: string, input: GenerateBriefInput): Promise<GeneratedBrief> {
    const item = await this.workflow.getById(user, contentItemId);
    const recentFeedback = await this.feedback.find({ workspaceId: user.workspaceId }).sort({ createdAt: -1 }).limit(10).toArray();
    return this.ledger.runJob(user.workspaceId, "content-brief-generation", "llm", this.provider.configured ? 5 : 0, async () => {
      const generated = await this.provider.generate(item, input.scenarioCount, input.tone, recentFeedback.map((record) => record.comment));
      const brief: GeneratedBrief = { id: randomUUID(), contentItemId, connector: generated.connector, generationMode: generated.mode, scenarios: [...generated.scenarios], createdAt: new Date().toISOString() };
      const { id, ...data } = brief;
      await this.briefs.insertOne({ _id: id, workspaceId: user.workspaceId, ...data });
      await this.ledger.recordArtifact(user.workspaceId, "llm", "brief-generation", generated.raw ?? brief);
      await this.ledger.emit(user.workspaceId, "brief.generated", id, { contentItemId, scenarioCount: brief.scenarios.length, mode: brief.generationMode });
      return brief;
    });
  }

  async latestBrief(user: AuthenticatedUser, contentItemId: string): Promise<GeneratedBrief | null> {
    const document = await this.briefs.find({ workspaceId: user.workspaceId, contentItemId }).sort({ createdAt: -1 }).limit(1).next();
    return document ? toBrief(document) : null;
  }

  async addFeedback(user: AuthenticatedUser, contentItemId: string, input: FeedbackInput): Promise<FeedbackRecord> {
    const item = await this.workflow.getById(user, contentItemId);
    if (input.rating <= 3 && input.comment.length < 10) throw new ConflictException({ errorCode: "FEEDBACK_DETAIL_REQUIRED", message: "Đánh giá thấp cần góp ý cụ thể hơn" });
    const record: FeedbackRecord = {
      id: randomUUID(), contentItemId, ...input,
      ruleCandidate: input.rating <= 3 ? `Keyword “${item.primaryKeyword}”: ${input.categories.join(", ")} — ${input.comment}` : null,
      createdAt: new Date().toISOString(),
    };
    const { id, ...data } = record;
    await this.feedback.insertOne({ _id: id, workspaceId: user.workspaceId, ...data });
    await this.ledger.emit(user.workspaceId, "feedback.recorded", id, { contentItemId, rating: input.rating, ruleCandidate: record.ruleCandidate });
    return record;
  }
}
