import type { ContentItem, WorkflowStatus } from "@hupuna/contracts";

export interface StoredContentItem extends ContentItem {
  readonly workspaceId: string;
}

export interface ListResult {
  readonly data: readonly ContentItem[];
  readonly total: number;
}

export interface CreateStoredContentInput {
  readonly workspaceId: string;
  readonly projectId: string;
  readonly title: string;
  readonly primaryKeyword: string;
  readonly intent: ContentItem["intent"];
  readonly owner: string;
}

export interface WorkflowRepository {
  list(workspaceId: string, page: number, pageSize: number): Promise<ListResult>;
  findById(workspaceId: string, id: string): Promise<StoredContentItem | null>;
  create(input: CreateStoredContentInput): Promise<StoredContentItem>;
  updateStatus(
    workspaceId: string,
    id: string,
    status: WorkflowStatus,
  ): Promise<StoredContentItem | null>;
}

export const WORKFLOW_REPOSITORY = Symbol("WORKFLOW_REPOSITORY");

