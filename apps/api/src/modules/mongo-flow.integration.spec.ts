import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WORKFLOW_STATUS } from "@hupuna/contracts";
import { DEMO_USER, type AuthenticatedUser } from "../common/auth/authenticated-user";
import { MongoResearchRepository } from "./research/mongo-research.repository";
import { ResearchService } from "./research/research.service";
import { FixtureKeywordIntelligence } from "./providers/fixture-keyword-intelligence.service";
import { StrategyService } from "./strategy/strategy.service";
import { MongoWorkflowRepository } from "./workflow/mongo-workflow.repository";
import { WorkflowService } from "./workflow/workflow.service";

const databaseName = `hupuna_seo_test_${randomUUID().replaceAll("-", "")}`;
const client = new MongoClient("mongodb://127.0.0.1:27017", { serverSelectionTimeoutMS: 3_000 });

describe("MongoDB SEO flow", () => {
  let researchRepository: MongoResearchRepository;
  let workflowRepository: MongoWorkflowRepository;
  let researchService: ResearchService;
  let workflowService: WorkflowService;
  let strategyService: StrategyService;

  beforeAll(async () => {
    await client.connect();
    const database = client.db(databaseName);
    researchRepository = new MongoResearchRepository(database);
    workflowRepository = new MongoWorkflowRepository(database);
    researchService = new ResearchService(researchRepository, new FixtureKeywordIntelligence());
    workflowService = new WorkflowService(workflowRepository);
    strategyService = new StrategyService(researchService, workflowService);
  });

  afterAll(async () => {
    await client.db(databaseName).dropDatabase();
    await client.close();
  });

  it("persists research, dispatches strategy and advances workflow", async () => {
    const snapshot = await researchService.analyze(DEMO_USER, {
      seed: "hộp carton",
      country: "VN",
      language: "vi",
    });
    expect(snapshot.keywords).toHaveLength(15);

    const dispatch = await strategyService.dispatch(DEMO_USER, {
      runId: snapshot.run.id,
      keywordIds: ["kw-11"],
    });
    expect(dispatch.createdItems).toHaveLength(1);
    expect(dispatch.createdItems[0]?.status).toBe(WORKFLOW_STATUS.RESEARCH_READY);

    const item = dispatch.createdItems[0];
    expect(item).toBeDefined();
    if (!item) return;
    const updated = await workflowService.transition(DEMO_USER, item.id, {
      to: WORKFLOW_STATUS.BRIEF_DRAFT,
      note: "Integration test",
    });
    expect(updated.status).toBe(WORKFLOW_STATUS.BRIEF_DRAFT);

    const persisted = await workflowService.list(DEMO_USER, 1, 20);
    expect(persisted.data.some((content) => content.id === item.id && content.version === 2)).toBe(true);
  });

  it("keeps research runs tenant scoped", async () => {
    const snapshot = await researchService.analyze(DEMO_USER, {
      seed: "hộp carton",
      country: "VN",
      language: "vi",
    });
    const otherTenant: AuthenticatedUser = { ...DEMO_USER, workspaceId: randomUUID() };
    await expect(researchService.getSnapshot(otherTenant, snapshot.run.id)).rejects.toMatchObject({ status: 404 });
  });

  it("is idempotent when the same keyword is dispatched twice", async () => {
    const snapshot = await researchService.analyze(DEMO_USER, {
      seed: "hộp carton",
      country: "VN",
      language: "vi",
    });
    const first = await strategyService.dispatch(DEMO_USER, { runId: snapshot.run.id, keywordIds: ["kw-12"] });
    const second = await strategyService.dispatch(DEMO_USER, { runId: snapshot.run.id, keywordIds: ["kw-12"] });
    expect(first.createdItems).toHaveLength(1);
    expect(second.createdItems).toHaveLength(0);
    expect(second.skippedKeywordIds).toEqual(["kw-12"]);
  });

  it("handles missing provider selections and MongoDB records", async () => {
    const carton = await researchService.analyze(DEMO_USER, {
      seed: "carton",
      country: "VN",
      language: "vi",
    });
    expect(carton.keywords).toHaveLength(15);

    await expect(strategyService.dispatch(DEMO_USER, {
      runId: carton.run.id,
      keywordIds: ["missing-keyword"],
    })).rejects.toMatchObject({ status: 400 });

    const missingId = randomUUID();
    await expect(workflowRepository.findById(DEMO_USER.workspaceId, missingId)).resolves.toBeNull();
    await expect(workflowRepository.updateStatus(
      DEMO_USER.workspaceId,
      missingId,
      WORKFLOW_STATUS.BRIEF_DRAFT,
    )).resolves.toBeNull();
  });
});
