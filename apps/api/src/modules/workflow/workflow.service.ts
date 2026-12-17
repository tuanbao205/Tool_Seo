import type {
  CreateContentItemInput,
  TransitionWorkflowInput,
} from "@hupuna/contracts";
import { canTransition, WORKFLOW_STATUS } from "@hupuna/contracts";
import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import {
  WORKFLOW_REPOSITORY,
  type WorkflowRepository,
} from "./workflow.repository";

const DEMO_PROJECT_ID = "d438a856-c555-4ca6-88f3-1867a116c912";

@Injectable()
export class WorkflowService {
  constructor(
    @Inject(WORKFLOW_REPOSITORY)
    private readonly repository: WorkflowRepository,
  ) {}

  async list(user: AuthenticatedUser, page: number, pageSize: number) {
    const result = await this.repository.list(user.workspaceId, page, pageSize);
    return {
      data: result.data,
      meta: {
        page,
        pageSize,
        total: result.total,
        totalPages: Math.ceil(result.total / pageSize),
        hasNext: page * pageSize < result.total,
        hasPrev: page > 1,
      },
    };
  }

  async create(user: AuthenticatedUser, input: CreateContentItemInput) {
    return this.repository.create({
      workspaceId: user.workspaceId,
      projectId: DEMO_PROJECT_ID,
      owner: user.fullName,
      ...input,
    });
  }

  async getById(user: AuthenticatedUser, id: string) {
    const item = await this.repository.findById(user.workspaceId, id);
    if (!item) {
      throw new NotFoundException({
        errorCode: "CONTENT_ITEM_NOT_FOUND",
        message: "Không tìm thấy content item",
      });
    }
    return item;
  }

  async transition(
    user: AuthenticatedUser,
    id: string,
    input: TransitionWorkflowInput,
  ) {
    const item = await this.repository.findById(user.workspaceId, id);
    if (!item) {
      throw new NotFoundException({
        errorCode: "CONTENT_ITEM_NOT_FOUND",
        message: "Không tìm thấy content item",
      });
    }

    if (!canTransition(item.status, input.to)) {
      throw new ConflictException({
        errorCode: "INVALID_WORKFLOW_TRANSITION",
        message: `Không thể chuyển từ ${item.status} sang ${input.to}`,
      });
    }

    if (input.to === WORKFLOW_STATUS.APPROVED && item.score < 80) {
      throw new ConflictException({
        errorCode: "QUALITY_GATE_NOT_MET",
        message: "Nội dung cần đạt tối thiểu 80 điểm trước khi phê duyệt",
      });
    }

    const updated = await this.repository.updateStatus(user.workspaceId, id, input.to);
    if (!updated) {
      throw new NotFoundException({
        errorCode: "CONTENT_ITEM_NOT_FOUND",
        message: "Content item không còn tồn tại",
      });
    }
    return updated;
  }
}

