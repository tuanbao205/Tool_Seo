import type {
  CreateResearchRunInput,
  KeywordRecord,
  ResearchProviderSummary,
  SearchIntent,
} from "@hupuna/contracts";

export interface ProviderIdea {
  readonly keyword: string;
  readonly source: string;
}

export interface IdeaProviderResult {
  readonly ideas: readonly ProviderIdea[];
  readonly summary: ResearchProviderSummary;
}

export interface KeywordIdeaProvider {
  fetchIdeas(input: CreateResearchRunInput): Promise<IdeaProviderResult>;
}

export interface KeywordMetric {
  readonly volume: number | null;
  readonly cpcUsd: number | null;
  readonly competitionIndex: number | null;
  readonly intent?: SearchIntent;
  readonly difficulty: number | null;
  readonly trend: number | null;
  readonly serpFeatures: readonly string[];
  readonly source: string;
  readonly collectedAt: string;
}

export interface MetricProviderResult {
  readonly metrics: ReadonlyMap<string, KeywordMetric>;
  readonly summary: ResearchProviderSummary;
}

export interface KeywordMetricProvider {
  fetchMetrics(
    keywords: readonly string[],
    input: CreateResearchRunInput,
  ): Promise<MetricProviderResult>;
}

export interface KeywordIntelligenceResult {
  readonly keywords: readonly KeywordRecord[];
  readonly providers: readonly ResearchProviderSummary[];
}

export interface KeywordIntelligencePort {
  analyze(input: CreateResearchRunInput): Promise<KeywordIntelligenceResult>;
}

export const KEYWORD_INTELLIGENCE = Symbol("KEYWORD_INTELLIGENCE");
