import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoClient } from "mongodb";
import { OperationsLedgerService } from "./operations-ledger.service";
import { env } from "../../config/env";

describe("OperationsLedgerService with MongoDB", () => {
  const client = new MongoClient("mongodb://127.0.0.1:27017");
  const databaseName = `hupuna_operations_test_${randomUUID().replaceAll("-", "")}`;
  const workspaceId = randomUUID();
  let service: OperationsLedgerService;

  beforeAll(async () => {
    await client.connect();
    service = new OperationsLedgerService(client.db(databaseName));
  });

  afterAll(async () => {
    await client.db(databaseName).dropDatabase();
    await client.close();
  });

  it("tracks successful and failed jobs, usage, artifacts and outbox", async () => {
    await expect(
      service.runJob(
        workspaceId,
        "success-job",
        "provider-a",
        3,
        async () => "done",
      ),
    ).resolves.toBe("done");
    await expect(
      service.runJob(workspaceId, "failed-job", null, 0, async () => {
        throw new Error("expected failure");
      }),
    ).rejects.toThrow("expected failure");
    await expect(
      service.recordArtifact(workspaceId, "provider-a", "collect", { rows: 2 }),
    ).resolves.toMatch(/[0-9a-f-]{36}/);
    await service.emit(workspaceId, "test.completed", randomUUID(), {
      ok: true,
    });

    const snapshot = await service.snapshot(workspaceId);
    expect(snapshot.quota.usedUnits).toBe(3);
    expect(snapshot.recentJobs.map((job) => job.status)).toEqual(
      expect.arrayContaining(["succeeded", "failed"]),
    );
    expect(snapshot.connectors).toHaveLength(20);
    expect(
      snapshot.connectors.find(
        (connector) => connector.id === "google-autocomplete",
      )?.state,
    ).toBe("active");
  });

  it("enforces the daily cost guard before creating a job", async () => {
    await expect(
      service.runJob(
        workspaceId,
        "too-expensive",
        "provider-a",
        2_000,
        async () => "never",
      ),
    ).rejects.toMatchObject({ status: 429 });
    const snapshot = await service.snapshot(workspaceId);
    expect(
      snapshot.recentJobs.some((job) => job.type === "too-expensive"),
    ).toBe(false);
  });

  it("reports implemented credential-backed connectors as active", async () => {
    const mutableEnv = env as unknown as Record<string, unknown>;
    const original = {
      dataForSeoLogin: env.dataForSeoLogin,
      dataForSeoPassword: env.dataForSeoPassword,
      googleAdsDeveloperToken: env.googleAdsDeveloperToken,
      googleAdsClientId: env.googleAdsClientId,
      googleAdsClientSecret: env.googleAdsClientSecret,
      googleAdsRefreshToken: env.googleAdsRefreshToken,
      googleAdsCustomerId: env.googleAdsCustomerId,
      keywordToolApiKey: env.keywordToolApiKey,
      keywordsEverywhereApiKey: env.keywordsEverywhereApiKey,
      semrushApiKey: env.semrushApiKey,
      seRankingApiKey: env.seRankingApiKey,
      ahrefsApiKey: env.ahrefsApiKey,
      gscAccessToken: env.gscAccessToken,
      gscSiteUrl: env.gscSiteUrl,
      googleTrendsApiKey: env.googleTrendsApiKey,
      llmApiUrl: env.llmApiUrl,
      llmApiKey: env.llmApiKey,
      wordpressUrl: env.wordpressUrl,
      wordpressUsername: env.wordpressUsername,
      wordpressAppPassword: env.wordpressAppPassword,
    };
    Object.assign(mutableEnv, {
      dataForSeoLogin: "login",
      dataForSeoPassword: "password",
      googleAdsDeveloperToken: "developer-token",
      googleAdsClientId: "client-id",
      googleAdsClientSecret: "client-secret",
      googleAdsRefreshToken: "refresh-token",
      googleAdsCustomerId: "1234567890",
      keywordToolApiKey: "keyword-tool-key",
      keywordsEverywhereApiKey: "keywords-everywhere-key",
      semrushApiKey: "semrush-key",
      seRankingApiKey: "seranking-key",
      ahrefsApiKey: "ahrefs-key",
      gscAccessToken: "token",
      gscSiteUrl: "sc-domain:example.com",
      googleTrendsApiKey: "key",
      llmApiUrl: "https://llm.example",
      llmApiKey: "key",
      wordpressUrl: "https://cms.example",
      wordpressUsername: "editor",
      wordpressAppPassword: "password",
    });
    try {
      const snapshot = await service.snapshot(workspaceId);
      expect(
        snapshot.connectors
          .filter((connector) => connector.id !== "google-trends")
          .every((connector) => connector.state === "active"),
      ).toBe(true);
      expect(
        snapshot.connectors.find(
          (connector) => connector.id === "google-trends",
        )?.state,
      ).toBe("unavailable");
    } finally {
      Object.assign(mutableEnv, original);
    }
  });
});
