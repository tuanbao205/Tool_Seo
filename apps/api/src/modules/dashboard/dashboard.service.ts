import { Inject, Injectable } from "@nestjs/common";
import type { CompetitorAnalysis, ContentItem, DashboardSnapshot, WorkflowStatus } from "@hupuna/contracts";
import type { Db } from "mongodb";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { MONGO_DATABASE } from "../../database/mongo.constants";
import { OperationsLedgerService } from "../operations/operations-ledger.service";

const PIPELINE: readonly { label: string; statuses: readonly WorkflowStatus[] }[] = [
  { label: "Research", statuses: ["backlog", "research_ready"] },
  { label: "Brief", statuses: ["brief_draft", "brief_in_review", "brief_approved"] },
  { label: "Production", statuses: ["drafting", "changes_requested"] },
  { label: "Quality", statuses: ["content_in_review", "approved"] },
  { label: "Delivery", statuses: ["scheduled", "publishing", "published", "monitoring", "update_required"] },
];

interface StoredContent extends ContentItem { readonly _id: string; readonly workspaceId: string }
interface StoredAnalysis extends Omit<CompetitorAnalysis, "id"> { readonly _id: string; readonly workspaceId: string }

@Injectable()
export class DashboardService {
  constructor(
    @Inject(MONGO_DATABASE) private readonly database: Db,
    private readonly ledger: OperationsLedgerService,
  ) {}

  async snapshot(user: AuthenticatedUser): Promise<DashboardSnapshot> {
    const contentCollection = this.database.collection<StoredContent>("content_items");
    const [keywordCount, contentCount, publishedCount, failedJobs, contentDocuments, statusRows, operations, competitor] = await Promise.all([
      this.database.collection("research_keywords").countDocuments({ workspaceId: user.workspaceId }),
      contentCollection.countDocuments({ workspaceId: user.workspaceId }),
      contentCollection.countDocuments({ workspaceId: user.workspaceId, status: { $in: ["published", "monitoring"] } }),
      this.database.collection("operation_jobs").countDocuments({ workspaceId: user.workspaceId, status: "failed" }),
      contentCollection.find({ workspaceId: user.workspaceId }).sort({ updatedAt: -1 }).limit(4).toArray(),
      contentCollection.aggregate<{ _id: WorkflowStatus; count: number }>([{ $match: { workspaceId: user.workspaceId } }, { $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
      this.ledger.snapshot(user.workspaceId),
      this.database.collection<StoredAnalysis>("competitor_analyses").find({ workspaceId: user.workspaceId }).sort({ createdAt: -1 }).limit(1).next(),
    ]);
    const statusCounts = new Map(statusRows.map((row) => [row._id, row.count]));
    const contentItems = contentDocuments.map(({ _id, workspaceId: _workspaceId, ...item }) => ({ ...item, id: _id }));
    const analysis = competitor ? { ...competitor, id: competitor._id } : null;
    const trustedAnalysis = analysis?.provider.state === "active" && analysis.results.length > 0 ? analysis : null;
    return {
      project: { id: "d438a856-c555-4ca6-88f3-1867a116c912", name: "Bao bì Hupuna", domain: "hupuna.com.vn", market: "Việt Nam · vi-VN" },
      stats: [
        { label: "Keywords collected", value: keywordCount.toLocaleString("vi-VN"), delta: "MongoDB snapshots", tone: "neutral" },
        { label: "Content items", value: contentCount.toLocaleString("vi-VN"), delta: "workflow đang quản lý", tone: "positive" },
        { label: "Published", value: publishedCount.toLocaleString("vi-VN"), delta: "đã xuất bản/theo dõi", tone: "positive" },
        { label: "Failed jobs", value: failedJobs.toLocaleString("vi-VN"), delta: failedJobs > 0 ? "cần kiểm tra operations" : "không có job lỗi", tone: failedJobs > 0 ? "warning" : "neutral" },
      ],
      pipeline: PIPELINE.map((stage) => { const count = stage.statuses.reduce((sum, status) => sum + (statusCounts.get(status) ?? 0), 0); return { label: stage.label, count, percent: contentCount > 0 ? Math.round((count / contentCount) * 100) : 0 }; }),
      competitors: (trustedAnalysis?.competitorDomains ?? []).slice(0, 4).map((domain) => {
        const rankedKeywords = new Set(trustedAnalysis?.results.filter((row) => row.domain.replace(/^www\./, "") === domain).map((row) => row.keyword) ?? []);
        const ranks = trustedAnalysis?.results.filter((row) => row.domain.replace(/^www\./, "") === domain).map((row) => row.rank) ?? [];
        return { domain, overlap: trustedAnalysis && trustedAnalysis.keywords.length > 0 ? Math.round((rankedKeywords.size / trustedAnalysis.keywords.length) * 100) : 0, missingKeywords: trustedAnalysis?.gaps.filter((gap) => gap.gap === "missing").length ?? 0, visibility: ranks.reduce((sum, rank) => sum + Math.max(0, 21 - rank), 0), movement: 0 };
      }),
      opportunities: (trustedAnalysis?.gaps ?? []).filter((gap) => gap.gap === "missing" || gap.gap === "weak").slice(0, 4).map((gap, index) => ({ id: `${trustedAnalysis?.id ?? "gap"}-${index}`, cluster: gap.keyword, keyword: gap.keyword, intent: "commercial", priority: gap.gap === "missing" ? 90 : 70, action: gap.action === "create" ? "create" : "refresh", evidence: `${gap.gap} · own rank ${gap.ownRank ?? "—"} · competitor ${gap.bestCompetitorRank ?? "—"}` })),
      contentItems,
      sourceHealth: operations.connectors.map((source) => ({ name: source.label, status: source.state === "active" ? "healthy" : source.state === "degraded" ? "degraded" : "unavailable", detail: source.detail, lastSync: new Date(source.checkedAt).toLocaleString("vi-VN") })),
    };
  }
}
