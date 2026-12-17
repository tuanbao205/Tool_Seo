import { randomUUID } from "node:crypto";
import { ConflictException, Inject, Injectable } from "@nestjs/common";
import type { PublicationResult, PublishContentInput } from "@hupuna/contracts";
import type { Collection, Db, WithId } from "mongodb";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { MONGO_DATABASE } from "../../database/mongo.constants";
import { OperationsLedgerService } from "../operations/operations-ledger.service";
import { WorkflowService } from "../workflow/workflow.service";
import { WordPressProvider } from "./wordpress.provider";

interface PublicationDocument extends Omit<PublicationResult, "id"> { readonly _id: string; readonly workspaceId: string }

function toResult(document: WithId<PublicationDocument>): PublicationResult {
  const { _id, workspaceId: _workspaceId, ...data } = document;
  return { id: _id, ...data };
}

@Injectable()
export class PublishingService {
  private readonly collection: Collection<PublicationDocument>;

  constructor(
    @Inject(MONGO_DATABASE) database: Db,
    private readonly workflow: WorkflowService,
    private readonly provider: WordPressProvider,
    private readonly ledger: OperationsLedgerService,
  ) {
    this.collection = database.collection<PublicationDocument>("publication_runs");
  }

  async publish(user: AuthenticatedUser, contentItemId: string, input: PublishContentInput): Promise<PublicationResult> {
    const item = await this.workflow.getById(user, contentItemId);
    if (!["approved", "scheduled", "publishing"].includes(item.status)) throw new ConflictException({ errorCode: "CONTENT_NOT_APPROVED", message: "Chỉ bài đã duyệt hoặc đã lên lịch mới được gửi sang WordPress" });
    return this.ledger.runJob(user.workspaceId, "wordpress-publishing", "wordpress", this.provider.configured ? 2 : 0, async () => {
      const remote = await this.provider.publish(input);
      const result: PublicationResult = { id: randomUUID(), contentItemId, connector: remote.connector, remoteId: remote.remoteId, remoteUrl: remote.remoteUrl, mode: input.mode, status: remote.status, createdAt: new Date().toISOString() };
      const { id, ...data } = result;
      await this.collection.insertOne({ _id: id, workspaceId: user.workspaceId, ...data });
      await this.ledger.recordArtifact(user.workspaceId, "wordpress", "publication", remote.raw ?? result);
      await this.ledger.emit(user.workspaceId, "publication.completed", id, { contentItemId, status: result.status, remoteId: result.remoteId });
      if (result.status === "published" && input.mode === "publish") {
        if (item.status !== "publishing") await this.workflow.transition(user, contentItemId, { to: "publishing" });
        await this.workflow.transition(user, contentItemId, { to: "published" });
      }
      return result;
    });
  }

  async latest(user: AuthenticatedUser, contentItemId: string): Promise<PublicationResult | null> {
    const document = await this.collection.find({ workspaceId: user.workspaceId, contentItemId }).sort({ createdAt: -1 }).limit(1).next();
    return document ? toResult(document) : null;
  }
}
