import { Injectable } from "@nestjs/common";
import type { CreateResearchRunInput } from "@hupuna/contracts";
import { env } from "../../config/env";
import {
  BingSuggestProvider,
  DuckDuckGoSuggestProvider,
  GoogleAutocompleteProvider,
  GoogleNewsSuggestProvider,
  GoogleShoppingSuggestProvider,
  WikipediaOpenSearchProvider,
  YouTubeSuggestProvider,
} from "./autocomplete.providers";
import { DataForSeoMetricsProvider } from "./dataforseo-metrics.provider";
import { FixtureKeywordIntelligence } from "./fixture-keyword-intelligence.service";
import { GoogleAdsMetricsProvider } from "./google-ads-metrics.provider";
import { KeywordsEverywhereMetricsProvider } from "./keywords-everywhere-metrics.provider";
import { KeywordToolGuestMetricsProvider } from "./keywordtool-guest-metrics.provider";
import { KeywordToolMetricsProvider } from "./keywordtool-metrics.provider";
import type {
  KeywordIntelligencePort,
  KeywordIntelligenceResult,
  KeywordMetric,
  KeywordMetricProvider,
  ProviderIdea,
} from "./keyword-intelligence.port";
import { buildKeywordRecord, normalizeKeyword } from "./provider-utils";
import { SemrushMetricsProvider } from "./semrush-metrics.provider";
import { SeRankingMetricsProvider } from "./seranking-metrics.provider";
import { AhrefsMetricsProvider } from "./ahrefs-metrics.provider";

interface MergedIdea extends ProviderIdea {
  readonly sources: readonly string[];
}

@Injectable()
export class MultiSourceKeywordIntelligence implements KeywordIntelligencePort {
  constructor(
    private readonly google: GoogleAutocompleteProvider,
    private readonly duckDuckGo: DuckDuckGoSuggestProvider,
    private readonly youtube: YouTubeSuggestProvider,
    private readonly googleNews: GoogleNewsSuggestProvider,
    private readonly googleShopping: GoogleShoppingSuggestProvider,
    private readonly bing: BingSuggestProvider,
    private readonly wikipedia: WikipediaOpenSearchProvider,
    private readonly googleAdsMetrics: GoogleAdsMetricsProvider,
    private readonly keywordToolGuestMetrics: KeywordToolGuestMetricsProvider,
    private readonly keywordToolMetrics: KeywordToolMetricsProvider,
    private readonly keywordsEverywhereMetrics: KeywordsEverywhereMetricsProvider,
    private readonly dataForSeoMetrics: DataForSeoMetricsProvider,
    private readonly semrushMetrics: SemrushMetricsProvider,
    private readonly seRankingMetrics: SeRankingMetricsProvider,
    private readonly ahrefsMetrics: AhrefsMetricsProvider,
    private readonly fixture: FixtureKeywordIntelligence,
  ) {}

  async analyze(
    input: CreateResearchRunInput,
  ): Promise<KeywordIntelligenceResult> {
    const ideaResults = await Promise.all([
      this.google.fetchIdeas(input),
      this.duckDuckGo.fetchIdeas(input),
      this.youtube.fetchIdeas(input),
      this.googleNews.fetchIdeas(input),
      this.googleShopping.fetchIdeas(input),
      this.bing.fetchIdeas(input),
      this.wikipedia.fetchIdeas(input),
    ]);
    const merged = new Map<string, { keyword: string; sources: Set<string> }>();
    const addIdea = (idea: ProviderIdea) => {
      const key = normalizeKeyword(idea.keyword);
      const current = merged.get(key) ?? {
        keyword: idea.keyword,
        sources: new Set<string>(),
      };
      current.sources.add(idea.source);
      merged.set(key, current);
    };
    addIdea({ keyword: input.seed, source: "Seed input" });
    for (const result of ideaResults)
      for (const idea of result.ideas) addIdea(idea);

    if (
      merged.size === 1 &&
      ideaResults.every((result) => result.summary.status === "failed") &&
      env.providerFixtureEnabled
    ) {
      const fallback = await this.fixture.analyze(input);
      return {
        keywords: fallback.keywords,
        providers: [
          ...ideaResults.map((result) => result.summary),
          ...fallback.providers,
        ],
      };
    }

    const ideas: MergedIdea[] = [...merged.values()].map((idea) => ({
      keyword: idea.keyword,
      source: [...idea.sources].join(" + "),
      sources: [...idea.sources],
    }));
    const metricProviders: readonly KeywordMetricProvider[] = [
      this.googleAdsMetrics,
      this.keywordToolMetrics,
      this.keywordsEverywhereMetrics,
      this.dataForSeoMetrics,
      this.semrushMetrics,
      this.seRankingMetrics,
      this.ahrefsMetrics,
      this.keywordToolGuestMetrics,
    ];
    const metricSummaries = [];
    let metrics: ReadonlyMap<string, KeywordMetric> = new Map();
    for (const provider of metricProviders) {
      const result = await provider.fetchMetrics(
        ideas.map((idea) => idea.keyword),
        input,
      );
      metricSummaries.push(result.summary);
      if (result.metrics.size > 0) {
        metrics = result.metrics;
        break;
      }
    }
    return {
      keywords: ideas.map((idea) =>
        buildKeywordRecord(
          idea,
          input.seed,
          metrics.get(normalizeKeyword(idea.keyword)),
        ),
      ),
      providers: [
        ...ideaResults.map((result) => result.summary),
        ...metricSummaries,
      ],
    };
  }
}
