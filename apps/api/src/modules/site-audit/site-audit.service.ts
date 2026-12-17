import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { AuditSeverity, SiteAuditInput, SiteAuditRun } from "@hupuna/contracts";
import type { Collection, Db, WithId } from "mongodb";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { MONGO_DATABASE } from "../../database/mongo.constants";
import { OperationsLedgerService } from "../operations/operations-ledger.service";
import { SiteAuditCrawler } from "./site-audit.crawler";

interface AuditDocument extends Omit<SiteAuditRun, "id"> { readonly _id: string; readonly workspaceId: string }
const ISSUE_WEIGHT: Record<AuditSeverity, number> = { critical: 20, high: 10, medium: 4, low: 1 };

function toRun(document: WithId<AuditDocument>): SiteAuditRun {
  const { _id, workspaceId: _workspaceId, ...data } = document;
  return { id: _id, ...data };
}

@Injectable()
export class SiteAuditService {
  private readonly collection: Collection<AuditDocument>;

  constructor(
    @Inject(MONGO_DATABASE) database: Db,
    private readonly crawler: SiteAuditCrawler,
    private readonly ledger: OperationsLedgerService,
  ) {
    this.collection = database.collection<AuditDocument>("site_audit_runs");
  }

  run(user: AuthenticatedUser, input: SiteAuditInput): Promise<SiteAuditRun> {
    return this.ledger.runJob(user.workspaceId, "site-audit", "internal-crawler", 0, async () => {
      const result = await this.crawler.crawl(input);
      const penalty = result.issues.reduce((sum, issue) => sum + ISSUE_WEIGHT[issue.severity], 0);
      const run: SiteAuditRun = { id: randomUUID(), seedUrl: input.url, healthScore: Math.max(0, 100 - Math.min(100, penalty)), pages: [...result.pages], issues: [...result.issues], createdAt: new Date().toISOString() };
      const { id, ...data } = run;
      await this.collection.insertOne({ _id: id, workspaceId: user.workspaceId, ...data });
      await this.ledger.recordArtifact(user.workspaceId, "internal-crawler", "site-audit", run);
      await this.ledger.emit(user.workspaceId, "site-audit.completed", id, { healthScore: run.healthScore, pages: run.pages.length, issues: run.issues.length });
      return run;
    });
  }

  async latest(user: AuthenticatedUser): Promise<SiteAuditRun | null> {
    const document = await this.collection.find({ workspaceId: user.workspaceId }).sort({ createdAt: -1 }).limit(1).next();
    return document ? toRun(document) : null;
  }
}
