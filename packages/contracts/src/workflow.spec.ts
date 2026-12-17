import { describe, expect, it } from "vitest";
import {
  WORKFLOW_STATUS,
  allowedTransitions,
  canTransition,
  transitionWorkflowSchema,
} from "./workflow";

describe("workflow state machine", () => {
  it("cho phép happy path từ backlog sang research ready", () => {
    expect(canTransition(WORKFLOW_STATUS.BACKLOG, WORKFLOW_STATUS.RESEARCH_READY)).toBe(true);
  });

  it("từ chối bỏ qua review để publish", () => {
    expect(canTransition(WORKFLOW_STATUS.DRAFTING, WORKFLOW_STATUS.PUBLISHED)).toBe(false);
  });

  it("cho phép reviewer yêu cầu sửa và writer quay lại drafting", () => {
    expect(canTransition(WORKFLOW_STATUS.CONTENT_IN_REVIEW, WORKFLOW_STATUS.CHANGES_REQUESTED)).toBe(true);
    expect(canTransition(WORKFLOW_STATUS.CHANGES_REQUESTED, WORKFLOW_STATUS.DRAFTING)).toBe(true);
  });

  it("cho phép rollback publication lỗi về approved", () => {
    expect(allowedTransitions(WORKFLOW_STATUS.PUBLISHING)).toContain(WORKFLOW_STATUS.APPROVED);
  });

  it("reject payload có field ngoài contract", () => {
    const result = transitionWorkflowSchema.safeParse({
      to: WORKFLOW_STATUS.BRIEF_DRAFT,
      workspaceId: "client-must-not-control-tenant",
    });

    expect(result.success).toBe(false);
  });

  it("reject note dài hơn giới hạn", () => {
    const result = transitionWorkflowSchema.safeParse({
      to: WORKFLOW_STATUS.BRIEF_DRAFT,
      note: "x".repeat(501),
    });

    expect(result.success).toBe(false);
  });
});

