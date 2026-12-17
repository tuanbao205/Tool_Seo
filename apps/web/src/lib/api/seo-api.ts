import type {
  CompetitorAnalysis,
  CompetitorAnalysisInput,
  ContentItem,
  CreateResearchRunInput,
  FeedbackInput,
  FeedbackRecord,
  GenerateBriefInput,
  GeneratedBrief,
  OperationsSnapshot,
  PerformanceSnapshot,
  PerformanceSyncInput,
  PublicationResult,
  PublishContentInput,
  ResearchSnapshot,
  SiteAuditInput,
  SiteAuditRun,
  StrategyDispatchResult,
  WorkflowStatus,
} from "@hupuna/contracts";
import { API_ENDPOINTS } from "@/constants/api-endpoints";
import { apiRequest } from "./client";

export const seoApi = {
  createResearchRun: (input: CreateResearchRunInput) =>
    apiRequest<ResearchSnapshot>(API_ENDPOINTS.RESEARCH.RUNS, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  dispatchKeywords: (runId: string, keywordIds: readonly string[]) =>
    apiRequest<StrategyDispatchResult>(
      API_ENDPOINTS.STRATEGY.KEYWORD_SELECTION,
      {
        method: "POST",
        body: JSON.stringify({ runId, keywordIds }),
      },
    ),
  listWorkflowItems: () =>
    apiRequest<readonly ContentItem[]>(API_ENDPOINTS.WORKFLOW.ITEMS),
  transitionWorkflow: (id: string, to: WorkflowStatus) =>
    apiRequest<ContentItem>(API_ENDPOINTS.WORKFLOW.TRANSITION(id), {
      method: "POST",
      body: JSON.stringify({ to }),
    }),
  getOperations: () => apiRequest<OperationsSnapshot>(API_ENDPOINTS.OPERATIONS),
  analyzeCompetitors: (input: CompetitorAnalysisInput) =>
    apiRequest<CompetitorAnalysis>(API_ENDPOINTS.COMPETITORS.ANALYZE, { method: "POST", body: JSON.stringify(input) }),
  getLatestCompetitorAnalysis: () =>
    apiRequest<CompetitorAnalysis | null>(API_ENDPOINTS.COMPETITORS.LATEST),
  syncPerformance: (input: PerformanceSyncInput) =>
    apiRequest<PerformanceSnapshot>(API_ENDPOINTS.PERFORMANCE.SYNC, { method: "POST", body: JSON.stringify(input) }),
  getLatestPerformance: () =>
    apiRequest<PerformanceSnapshot | null>(API_ENDPOINTS.PERFORMANCE.LATEST),
  runSiteAudit: (input: SiteAuditInput) =>
    apiRequest<SiteAuditRun>(API_ENDPOINTS.SITE_AUDIT.RUNS, { method: "POST", body: JSON.stringify(input) }),
  getLatestSiteAudit: () => apiRequest<SiteAuditRun | null>(API_ENDPOINTS.SITE_AUDIT.LATEST),
  generateBrief: (id: string, input: GenerateBriefInput) =>
    apiRequest<GeneratedBrief>(API_ENDPOINTS.AUTOMATION.BRIEFS(id), { method: "POST", body: JSON.stringify(input) }),
  getLatestBrief: (id: string) => apiRequest<GeneratedBrief | null>(API_ENDPOINTS.AUTOMATION.LATEST_BRIEF(id)),
  addFeedback: (id: string, input: FeedbackInput) =>
    apiRequest<FeedbackRecord>(API_ENDPOINTS.AUTOMATION.FEEDBACK(id), { method: "POST", body: JSON.stringify(input) }),
  publishWordPress: (id: string, input: PublishContentInput) =>
    apiRequest<PublicationResult>(API_ENDPOINTS.PUBLISHING.WORDPRESS(id), { method: "POST", body: JSON.stringify(input) }),
  getLatestPublication: (id: string) => apiRequest<PublicationResult | null>(API_ENDPOINTS.PUBLISHING.LATEST(id)),
} as const;
