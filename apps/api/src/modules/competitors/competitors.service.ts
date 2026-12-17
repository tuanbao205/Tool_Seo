import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { CompetitorAnalysis, CompetitorAnalysisInput, KeywordGap, SerpResult } from "@hupuna/contracts";
import type { Collection, Db, WithId } from "mongodb";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { MONGO_DATABASE } from "../../database/mongo.constants";
import { OperationsLedgerService } from "../operations/operations-ledger.service";
import { DataForSeoSerpProvider } from "./dataforseo-serp.provider";

interface AnalysisDocument extends Omit<CompetitorAnalysis, "id"> { readonly _id: string; readonly workspaceId: string }

function domain(value: string): string {
  return value.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0]?.toLowerCase() ?? value;
}

function buildGap(keyword: string, results: readonly SerpResult[], ownDomain: string | null, competitors: readonly string[]): KeywordGap {
  const rows = results.filter((row) => row.keyword === keyword);
  const ownRank = ownDomain ? rows.find((row) => domain(row.domain) === ownDomain)?.rank ?? null : null;
  const best = rows.filter((row) => competitors.includes(domain(row.domain))).sort((left, right) => left.rank - right.rank)[0];
  if (ownRank !== null && ownRank <= 3) return { keyword, ownRank, bestCompetitorRank: best?.rank ?? null, bestCompetitorDomain: best?.domain ?? null, gap: "strong", action: "defend" };
  if (ownRank !== null) return { keyword, ownRank, bestCompetitorRank: best?.rank ?? null, bestCompetitorDomain: best?.domain ?? null, gap: "weak", action: "refresh" };
  if (best) return { keyword, ownRank: null, bestCompetitorRank: best.rank, bestCompetitorDomain: best.domain, gap: "missing", action: "create" };
  return { keyword, ownRank: null, bestCompetitorRank: null, bestCompetitorDomain: null, gap: "untapped", action: "research" };
}

function toAnalysis(document: WithId<AnalysisDocument>): CompetitorAnalysis {
  const { _id, workspaceId: _workspaceId, ...data } = document;
  return { id: _id, ...data };
}

@Injectable()
export class CompetitorsService {
  private readonly collection: Collection<AnalysisDocument>;

  constructor(
    @Inject(MONGO_DATABASE) database: Db,
    private readonly provider: DataForSeoSerpProvider,
    private readonly ledger: OperationsLedgerService,
  ) {
    this.collection = database.collection<AnalysisDocument>("competitor_analyses");
  }

  analyze(user: AuthenticatedUser, input: CompetitorAnalysisInput): Promise<CompetitorAnalysis> {
    const cost = this.provider.configured ? input.keywords.length : 0;
    return this.ledger.runJob(user.workspaceId, "competitor-serp-analysis", "dataforseo-serp", cost, async () => {
      const providerResult = await this.provider.analyze(input.keywords, input.country, input.language);
      const ownDomain = input.ownDomain ? domain(input.ownDomain) : null;
      const configuredCompetitors = input.competitorDomains.map(domain);
      const discovered = [...new Set(providerResult.results.map((row) => domain(row.domain)).filter((value) => value !== ownDomain))].slice(0, 10);
      const competitorDomains = configuredCompetitors.length > 0 ? configuredCompetitors : discovered;
      const analysis: CompetitorAnalysis = {
        id: randomUUID(), provider: providerResult.status, keywords: input.keywords,
        ownDomain, competitorDomains, results: [...providerResult.results],
        gaps: providerResult.status.state === "active"
          ? input.keywords.map((keyword) => buildGap(keyword, providerResult.results, ownDomain, competitorDomains))
          : [],
        createdAt: new Date().toISOString(),
      };
      const { id, ...data } = analysis;
      await this.collection.insertOne({ _id: id, workspaceId: user.workspaceId, ...data });
      await this.ledger.recordArtifact(user.workspaceId, "dataforseo-serp", "competitor-analysis", providerResult.raw ?? analysis);
      await this.ledger.emit(user.workspaceId, "competitor.analysis.completed", id, { keywords: input.keywords, resultCount: analysis.results.length });
      return analysis;
    });
  }

  async latest(user: AuthenticatedUser): Promise<CompetitorAnalysis | null> {
    const document = await this.collection.find({ workspaceId: user.workspaceId }).sort({ createdAt: -1 }).limit(1).next();
    return document ? toAnalysis(document) : null;
  }
}
