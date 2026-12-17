import { Module } from "@nestjs/common";
import { AhrefsMetricsProvider } from "./ahrefs-metrics.provider";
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
import { KEYWORD_INTELLIGENCE } from "./keyword-intelligence.port";
import { MultiSourceKeywordIntelligence } from "./multi-source-keyword-intelligence.service";
import { SemrushMetricsProvider } from "./semrush-metrics.provider";
import { SeRankingMetricsProvider } from "./seranking-metrics.provider";

@Module({
  providers: [
    GoogleAutocompleteProvider,
    DuckDuckGoSuggestProvider,
    YouTubeSuggestProvider,
    GoogleNewsSuggestProvider,
    GoogleShoppingSuggestProvider,
    BingSuggestProvider,
    WikipediaOpenSearchProvider,
    GoogleAdsMetricsProvider,
    KeywordToolGuestMetricsProvider,
    KeywordToolMetricsProvider,
    KeywordsEverywhereMetricsProvider,
    DataForSeoMetricsProvider,
    SemrushMetricsProvider,
    SeRankingMetricsProvider,
    AhrefsMetricsProvider,
    FixtureKeywordIntelligence,
    MultiSourceKeywordIntelligence,
    {
      provide: KEYWORD_INTELLIGENCE,
      useExisting: MultiSourceKeywordIntelligence,
    },
  ],
  exports: [KEYWORD_INTELLIGENCE, FixtureKeywordIntelligence],
})
export class ProvidersModule {}
