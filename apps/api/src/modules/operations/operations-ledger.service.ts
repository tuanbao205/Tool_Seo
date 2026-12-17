import { createHash, randomUUID } from "node:crypto";
import { HttpException, Inject, Injectable } from "@nestjs/common";
import type { OperationJob, OperationsSnapshot } from "@hupuna/contracts";
import type { Collection, Db } from "mongodb";
import { env } from "../../config/env";
import { MONGO_DATABASE } from "../../database/mongo.constants";
import { buildConnectorStatuses } from "./connector-statuses";

interface StoredJob extends OperationJob {
  readonly _id: string;
  readonly workspaceId: string;
}
interface UsageDocument {
  readonly workspaceId: string;
  readonly day: string;
  readonly provider: string;
  readonly units: number;
  readonly createdAt: string;
}
interface ArtifactDocument {
  readonly _id: string;
  readonly workspaceId: string;
  readonly provider: string;
  readonly operation: string;
  readonly checksum: string;
  readonly payload: unknown;
  readonly createdAt: string;
}
interface OutboxDocument {
  readonly _id: string;
  readonly workspaceId: string;
  readonly type: string;
  readonly aggregateId: string;
  readonly payload: unknown;
  readonly status: "pending";
  readonly attempts: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

@Injectable()
export class OperationsLedgerService {
  private readonly jobs: Collection<StoredJob>;
  private readonly usage: Collection<UsageDocument>;
  private readonly artifacts: Collection<ArtifactDocument>;
  private readonly outbox: Collection<OutboxDocument>;

  constructor(@Inject(MONGO_DATABASE) database: Db) {
    this.jobs = database.collection<StoredJob>("operation_jobs");
    this.usage = database.collection<UsageDocument>("provider_usage");
    this.artifacts =
      database.collection<ArtifactDocument>("provider_artifacts");
    this.outbox = database.collection<OutboxDocument>("outbox_events");
  }

  async runJob<T>(
    workspaceId: string,
    type: string,
    provider: string | null,
    costUnits: number,
    task: () => Promise<T>,
  ): Promise<T> {
    if (costUnits > 0) await this.assertBudget(workspaceId, costUnits);
    const now = new Date().toISOString();
    const id = randomUUID();
    await this.jobs.insertOne({
      _id: id,
      id,
      workspaceId,
      type,
      status: "running",
      progress: 10,
      provider,
      costUnits,
      error: null,
      createdAt: now,
      updatedAt: now,
    });
    if (provider && costUnits > 0)
      await this.usage.insertOne({
        workspaceId,
        day: now.slice(0, 10),
        provider,
        units: costUnits,
        createdAt: now,
      });
    try {
      const result = await task();
      await this.jobs.updateOne(
        { id, workspaceId },
        {
          $set: {
            status: "succeeded",
            progress: 100,
            updatedAt: new Date().toISOString(),
          },
        },
      );
      return result;
    } catch (cause) {
      const error = cause instanceof Error ? cause.message : "Operation failed";
      await this.jobs.updateOne(
        { id, workspaceId },
        {
          $set: {
            status: "failed",
            error,
            updatedAt: new Date().toISOString(),
          },
        },
      );
      throw cause;
    }
  }

  async recordArtifact(
    workspaceId: string,
    provider: string,
    operation: string,
    payload: unknown,
  ): Promise<string> {
    const serialized = JSON.stringify(payload);
    const checksum = createHash("sha256").update(serialized).digest("hex");
    const id = randomUUID();
    await this.artifacts.insertOne({
      _id: id,
      workspaceId,
      provider,
      operation,
      checksum,
      payload,
      createdAt: new Date().toISOString(),
    });
    return id;
  }

  async emit(
    workspaceId: string,
    type: string,
    aggregateId: string,
    payload: unknown,
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.outbox.insertOne({
      _id: randomUUID(),
      workspaceId,
      type,
      aggregateId,
      payload,
      status: "pending",
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    });
  }

  async snapshot(workspaceId: string): Promise<OperationsSnapshot> {
    const day = new Date().toISOString().slice(0, 10);
    const [recentDocuments, usage] = await Promise.all([
      this.jobs
        .find({ workspaceId })
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray(),
      this.usage
        .aggregate<{ total: number }>([
          { $match: { workspaceId, day } },
          { $group: { _id: null, total: { $sum: "$units" } } },
        ])
        .toArray(),
    ]);
    const recentJobs = recentDocuments.map(
      ({ _id: _id, workspaceId: _workspaceId, ...job }) => job,
    );
    return {
      connectors: buildConnectorStatuses(),
      recentJobs,
      quota: {
        usedUnits: usage[0]?.total ?? 0,
        limitUnits: env.providerDailyQuotaUnits,
        period: day,
      },
    };
  }

  private async assertBudget(
    workspaceId: string,
    units: number,
  ): Promise<void> {
    const day = new Date().toISOString().slice(0, 10);
    const rows = await this.usage
      .aggregate<{ total: number }>([
        { $match: { workspaceId, day } },
        { $group: { _id: null, total: { $sum: "$units" } } },
      ])
      .toArray();
    if ((rows[0]?.total ?? 0) + units > env.providerDailyQuotaUnits)
      throw new HttpException(
        {
          errorCode: "PROVIDER_BUDGET_EXCEEDED",
          message: "Đã vượt quota provider trong ngày",
        },
        429,
      );
  }
}
