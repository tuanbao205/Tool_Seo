import { randomUUID } from "node:crypto";
import { DEMO_DASHBOARD, WORKFLOW_STATUS, type WorkflowStatus } from "@hupuna/contracts";
import { DEMO_USER } from "../../common/auth/authenticated-user";
import type {
  CreateStoredContentInput,
  ListResult,
  StoredContentItem,
  WorkflowRepository,
} from "./workflow.repository";

export class InMemoryWorkflowRepository implements WorkflowRepository {
  private readonly items = new Map<string, StoredContentItem>(
    DEMO_DASHBOARD.contentItems.map((item) => [
      item.id,
      { ...item, workspaceId: DEMO_USER.workspaceId },
    ]),
  );

  async list(workspaceId: string, page: number, pageSize: number): Promise<ListResult> {
    const scopedItems = [...this.items.values()].filter(
      (item) => item.workspaceId === workspaceId,
    );
    const start = (page - 1) * pageSize;
    return {
      data: scopedItems.slice(start, start + pageSize),
      total: scopedItems.length,
    };
  }

  async findById(workspaceId: string, id: string): Promise<StoredContentItem | null> {
    const item = this.items.get(id);
    return item?.workspaceId === workspaceId ? item : null;
  }

  async create(input: CreateStoredContentInput): Promise<StoredContentItem> {
    const item: StoredContentItem = {
      id: randomUUID(),
      projectId: input.projectId,
      workspaceId: input.workspaceId,
      title: input.title,
      primaryKeyword: input.primaryKeyword,
      intent: input.intent,
      status: WORKFLOW_STATUS.RESEARCH_READY,
      score: 0,
      owner: input.owner,
      reviewer: null,
      dueDate: null,
      updatedAt: new Date().toISOString(),
      version: 1,
    };
    this.items.set(item.id, item);
    return item;
  }

  async updateStatus(
    workspaceId: string,
    id: string,
    status: WorkflowStatus,
  ): Promise<StoredContentItem | null> {
    const current = await this.findById(workspaceId, id);
    if (!current) return null;
    const updated: StoredContentItem = {
      ...current,
      status,
      updatedAt: new Date().toISOString(),
      version: current.version + 1,
    };
    this.items.set(id, updated);
    return updated;
  }
}

