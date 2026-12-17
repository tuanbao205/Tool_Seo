import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { PerformanceSnapshot, PerformanceSyncInput } from "@hupuna/contracts";
import type { Collection, Db, WithId } from "mongodb";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { MONGO_DATABASE } from "../../database/mongo.constants";
import { OperationsLedgerService } from "../operations/operations-ledger.service";
import { GscProvider } from "./gsc.provider";

interface SnapshotDocument extends Omit<PerformanceSnapshot, "id"> { readonly _id: string; readonly workspaceId: string }

function toSnapshot(document: WithId<SnapshotDocument>): PerformanceSnapshot {
  const { _id, workspaceId: _workspaceId, ...data } = document;
  return { id: _id, ...data };
}

@Injectable()
export class PerformanceService {
  private readonly collection: Collection<SnapshotDocument>;

  constructor(
    @Inject(MONGO_DATABASE) database: Db,
    private readonly provider: GscProvider,
    private readonly ledger: OperationsLedgerService,
  ) {
    this.collection = database.collection<SnapshotDocument>("performance_snapshots");
  }

  sync(user: AuthenticatedUser, input: PerformanceSyncInput): Promise<PerformanceSnapshot> {
    return this.ledger.runJob(user.workspaceId, "gsc-performance-sync", "google-search-console", this.provider.configured ? 1 : 0, async () => {
      const result = await this.provider.sync(input);
      const clicks = result.rows.reduce((sum, row) => sum + row.clicks, 0);
      const impressions = result.rows.reduce((sum, row) => sum + row.impressions, 0);
      const positionWeight = result.rows.reduce((sum, row) => sum + row.position * row.impressions, 0);
      const snapshot: PerformanceSnapshot = {
        id: randomUUID(), provider: result.status, siteUrl: input.siteUrl,
        startDate: input.startDate, endDate: input.endDate,
        totals: {
          clicks, impressions, ctr: impressions > 0 ? clicks / impressions : 0,
          averagePosition: impressions > 0 ? positionWeight / impressions : null,
          nearWins: result.rows.filter((row) => row.position >= 4 && row.position <= 20).length,
        },
        rows: [...result.rows], createdAt: new Date().toISOString(),
      };
      const { id, ...data } = snapshot;
      await this.collection.insertOne({ _id: id, workspaceId: user.workspaceId, ...data });
      await this.ledger.recordArtifact(user.workspaceId, "google-search-console", "performance-sync", result.raw ?? snapshot);
      await this.ledger.emit(user.workspaceId, "performance.sync.completed", id, snapshot.totals);
      return snapshot;
    });
  }

  async latest(user: AuthenticatedUser): Promise<PerformanceSnapshot | null> {
    const document = await this.collection.find({ workspaceId: user.workspaceId }).sort({ createdAt: -1 }).limit(1).next();
    return document ? toSnapshot(document) : null;
  }
}
