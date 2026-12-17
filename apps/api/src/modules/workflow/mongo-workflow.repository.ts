import { randomUUID } from "node:crypto";
import { Inject, type OnModuleInit } from "@nestjs/common";
import { DEMO_DASHBOARD, type WorkflowStatus } from "@hupuna/contracts";
import type { Collection, Db, WithId } from "mongodb";
import { DEMO_USER } from "../../common/auth/authenticated-user";
import { MONGO_DATABASE } from "../../database/mongo.constants";
import type {
  CreateStoredContentInput,
  ListResult,
  StoredContentItem,
  WorkflowRepository,
} from "./workflow.repository";

interface WorkflowDocument extends Omit<StoredContentItem, "id"> {
  readonly _id: string;
}

function toStored(document: WithId<WorkflowDocument>): StoredContentItem {
  const { _id, ...item } = document;
  return { id: _id, ...item };
}

export class MongoWorkflowRepository implements WorkflowRepository, OnModuleInit {
  private readonly collection: Collection<WorkflowDocument>;

  constructor(@Inject(MONGO_DATABASE) database: Db) {
    this.collection = database.collection<WorkflowDocument>("content_items");
  }

  async onModuleInit(): Promise<void> {
    const hasDemoData = await this.collection.countDocuments(
      { workspaceId: DEMO_USER.workspaceId },
      { limit: 1 },
    );
    if (hasDemoData > 0) return;
    await this.collection.insertMany(DEMO_DASHBOARD.contentItems.map((item) => {
      const { id, ...data } = item;
      return { _id: id, workspaceId: DEMO_USER.workspaceId, ...data };
    }));
  }

  async list(workspaceId: string, page: number, pageSize: number): Promise<ListResult> {
    const filter = { workspaceId };
    const [documents, total] = await Promise.all([
      this.collection.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray(),
      this.collection.countDocuments(filter),
    ]);
    return { data: documents.map(toStored), total };
  }

  async findById(workspaceId: string, id: string): Promise<StoredContentItem | null> {
    const document = await this.collection.findOne({ _id: id, workspaceId });
    return document ? toStored(document) : null;
  }

  async create(input: CreateStoredContentInput): Promise<StoredContentItem> {
    const now = new Date().toISOString();
    const id = randomUUID();
    const document: WorkflowDocument = {
      _id: id,
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      title: input.title,
      primaryKeyword: input.primaryKeyword,
      intent: input.intent,
      status: "research_ready",
      score: 0,
      owner: input.owner,
      reviewer: null,
      dueDate: null,
      updatedAt: now,
      version: 1,
    };
    await this.collection.insertOne(document);
    return toStored(document);
  }

  async updateStatus(workspaceId: string, id: string, status: WorkflowStatus): Promise<StoredContentItem | null> {
    const document = await this.collection.findOneAndUpdate(
      { _id: id, workspaceId },
      { $set: { status, updatedAt: new Date().toISOString() }, $inc: { version: 1 } },
      { returnDocument: "after" },
    );
    return document ? toStored(document) : null;
  }
}
