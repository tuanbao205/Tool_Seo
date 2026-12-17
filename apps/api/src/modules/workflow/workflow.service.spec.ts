import { DEMO_DASHBOARD, WORKFLOW_STATUS } from "@hupuna/contracts";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_USER } from "../../common/auth/authenticated-user";
import { InMemoryWorkflowRepository } from "./in-memory-workflow.repository";
import { WorkflowService } from "./workflow.service";

describe("WorkflowService", () => {
  let service: WorkflowService;

  beforeEach(() => {
    service = new WorkflowService(new InMemoryWorkflowRepository());
  });

  it("trả danh sách có pagination meta", async () => {
    const result = await service.list(DEMO_USER, 1, 2);
    expect(result.data).toHaveLength(2);
    expect(result.meta.total).toBe(4);
    expect(result.meta.hasNext).toBe(true);
  });

  it("tạo content item trong đúng workspace", async () => {
    const created = await service.create(DEMO_USER, {
      title: "Hướng dẫn chọn màng xốp hơi",
      primaryKeyword: "màng xốp hơi",
      intent: "commercial",
    });
    expect(created.workspaceId).toBe(DEMO_USER.workspaceId);
    expect(created.status).toBe(WORKFLOW_STATUS.RESEARCH_READY);
  });

  it("không cho truy cập content của workspace khác", async () => {
    const item = DEMO_DASHBOARD.contentItems[0];
    expect(item).toBeDefined();
    await expect(
      service.transition(
        { ...DEMO_USER, workspaceId: "9f3b3d22-7236-4b99-8cb1-da20bfb37043" },
        item?.id ?? "",
        { to: WORKFLOW_STATUS.BRIEF_APPROVED },
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it("từ chối transition bỏ qua state machine", async () => {
    const item = DEMO_DASHBOARD.contentItems[0];
    expect(item).toBeDefined();
    await expect(
      service.transition(DEMO_USER, item?.id ?? "", { to: WORKFLOW_STATUS.PUBLISHED }),
    ).rejects.toThrow(ConflictException);
  });

  it("cho phép brief in review chuyển sang approved", async () => {
    const item = DEMO_DASHBOARD.contentItems[0];
    expect(item).toBeDefined();
    const updated = await service.transition(DEMO_USER, item?.id ?? "", {
      to: WORKFLOW_STATUS.BRIEF_APPROVED,
    });
    expect(updated.status).toBe(WORKFLOW_STATUS.BRIEF_APPROVED);
    expect(updated.version).toBe((item?.version ?? 0) + 1);
  });

  it("quality gate chặn bài dưới 80 điểm", async () => {
    const item = DEMO_DASHBOARD.contentItems[3];
    expect(item?.status).toBe(WORKFLOW_STATUS.DRAFTING);
    const moved = await service.transition(DEMO_USER, item?.id ?? "", {
      to: WORKFLOW_STATUS.CONTENT_IN_REVIEW,
    });
    expect(moved.score).toBeLessThan(80);
    await expect(
      service.transition(DEMO_USER, moved.id, { to: WORKFLOW_STATUS.APPROVED }),
    ).rejects.toMatchObject({ response: { errorCode: "QUALITY_GATE_NOT_MET" } });
  });

  it("repository trả null khi update item không tồn tại", async () => {
    const repository = new InMemoryWorkflowRepository();
    await expect(repository.updateStatus(
      DEMO_USER.workspaceId,
      "content-item-khong-ton-tai",
      WORKFLOW_STATUS.BRIEF_DRAFT,
    )).resolves.toBeNull();
  });
});

