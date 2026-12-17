import { z } from "zod";

export const WORKFLOW_STATUS = {
  BACKLOG: "backlog",
  RESEARCH_READY: "research_ready",
  BRIEF_DRAFT: "brief_draft",
  BRIEF_IN_REVIEW: "brief_in_review",
  BRIEF_APPROVED: "brief_approved",
  DRAFTING: "drafting",
  CONTENT_IN_REVIEW: "content_in_review",
  CHANGES_REQUESTED: "changes_requested",
  APPROVED: "approved",
  SCHEDULED: "scheduled",
  PUBLISHING: "publishing",
  PUBLISHED: "published",
  MONITORING: "monitoring",
  UPDATE_REQUIRED: "update_required",
  ARCHIVED: "archived",
} as const;

export const WORKFLOW_STATUS_VALUES = [
  WORKFLOW_STATUS.BACKLOG,
  WORKFLOW_STATUS.RESEARCH_READY,
  WORKFLOW_STATUS.BRIEF_DRAFT,
  WORKFLOW_STATUS.BRIEF_IN_REVIEW,
  WORKFLOW_STATUS.BRIEF_APPROVED,
  WORKFLOW_STATUS.DRAFTING,
  WORKFLOW_STATUS.CONTENT_IN_REVIEW,
  WORKFLOW_STATUS.CHANGES_REQUESTED,
  WORKFLOW_STATUS.APPROVED,
  WORKFLOW_STATUS.SCHEDULED,
  WORKFLOW_STATUS.PUBLISHING,
  WORKFLOW_STATUS.PUBLISHED,
  WORKFLOW_STATUS.MONITORING,
  WORKFLOW_STATUS.UPDATE_REQUIRED,
  WORKFLOW_STATUS.ARCHIVED,
] as const;

export const workflowStatusSchema = z.enum(WORKFLOW_STATUS_VALUES);
export type WorkflowStatus = z.infer<typeof workflowStatusSchema>;

export const WORKFLOW_STATUS_LABEL: Record<WorkflowStatus, string> = {
  backlog: "Backlog",
  research_ready: "Research sẵn sàng",
  brief_draft: "Đang tạo brief",
  brief_in_review: "Duyệt brief",
  brief_approved: "Brief đã duyệt",
  drafting: "Đang viết",
  content_in_review: "Duyệt nội dung",
  changes_requested: "Yêu cầu chỉnh sửa",
  approved: "Đã phê duyệt",
  scheduled: "Đã lên lịch",
  publishing: "Đang xuất bản",
  published: "Đã xuất bản",
  monitoring: "Đang theo dõi",
  update_required: "Cần tối ưu",
  archived: "Lưu trữ",
};

const transitionMap: Record<WorkflowStatus, readonly WorkflowStatus[]> = {
  backlog: [WORKFLOW_STATUS.RESEARCH_READY, WORKFLOW_STATUS.ARCHIVED],
  research_ready: [WORKFLOW_STATUS.BRIEF_DRAFT, WORKFLOW_STATUS.ARCHIVED],
  brief_draft: [WORKFLOW_STATUS.BRIEF_IN_REVIEW, WORKFLOW_STATUS.ARCHIVED],
  brief_in_review: [WORKFLOW_STATUS.BRIEF_DRAFT, WORKFLOW_STATUS.BRIEF_APPROVED],
  brief_approved: [WORKFLOW_STATUS.DRAFTING],
  drafting: [WORKFLOW_STATUS.CONTENT_IN_REVIEW, WORKFLOW_STATUS.ARCHIVED],
  content_in_review: [WORKFLOW_STATUS.CHANGES_REQUESTED, WORKFLOW_STATUS.APPROVED],
  changes_requested: [WORKFLOW_STATUS.DRAFTING],
  approved: [WORKFLOW_STATUS.SCHEDULED, WORKFLOW_STATUS.PUBLISHING],
  scheduled: [WORKFLOW_STATUS.PUBLISHING, WORKFLOW_STATUS.APPROVED],
  publishing: [WORKFLOW_STATUS.PUBLISHED, WORKFLOW_STATUS.APPROVED],
  published: [WORKFLOW_STATUS.MONITORING],
  monitoring: [WORKFLOW_STATUS.UPDATE_REQUIRED, WORKFLOW_STATUS.ARCHIVED],
  update_required: [WORKFLOW_STATUS.DRAFTING, WORKFLOW_STATUS.ARCHIVED],
  archived: [WORKFLOW_STATUS.BACKLOG],
};

export function allowedTransitions(status: WorkflowStatus): readonly WorkflowStatus[] {
  return transitionMap[status];
}

export function canTransition(from: WorkflowStatus, to: WorkflowStatus): boolean {
  return transitionMap[from].includes(to);
}

export const transitionWorkflowSchema = z
  .object({
    to: workflowStatusSchema,
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export type TransitionWorkflowInput = z.infer<typeof transitionWorkflowSchema>;

