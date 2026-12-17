import type { ConnectorStatus } from "@hupuna/contracts";
import { env } from "../../config/env";

function connector(
  id: ConnectorStatus["id"],
  label: string,
  configured: boolean,
  detail: string,
): ConnectorStatus {
  return {
    id,
    label,
    state: configured ? "active" : "not_configured",
    detail,
    checkedAt: new Date().toISOString(),
  };
}

export function buildConnectorStatuses(): readonly ConnectorStatus[] {
  return [
    connector(
      "google-autocomplete",
      "Google Autocomplete",
      true,
      "Public web-search suggestions",
    ),
    connector(
      "duckduckgo",
      "DuckDuckGo Suggest",
      true,
      "Public suggestions có retry",
    ),
    connector(
      "youtube-suggest",
      "YouTube Suggest",
      true,
      "Video-search suggestions có retry",
    ),
    connector(
      "google-news-suggest",
      "Google News Suggest",
      true,
      "News-search suggestions có retry",
    ),
    connector(
      "google-shopping-suggest",
      "Google Shopping Suggest",
      true,
      "Shopping suggestions có retry",
    ),
    connector(
      "bing-suggest",
      "Bing Suggest",
      true,
      "Public endpoint best-effort, không có SLA",
    ),
    connector(
      "wikipedia-opensearch",
      "Wikipedia OpenSearch",
      true,
      "MediaWiki Action API chính thức",
    ),
    connector(
      "google-ads-keyword-planner",
      "Google Ads Keyword Planner",
      Boolean(
        env.googleAdsDeveloperToken &&
        env.googleAdsClientId &&
        env.googleAdsClientSecret &&
        env.googleAdsRefreshToken &&
        env.googleAdsCustomerId,
      ),
      "Cần developer token, customer ID và OAuth refresh credential",
    ),
    connector(
      "keywordtool-google",
      "Keyword Tool · Google Volume",
      Boolean(env.keywordToolApiKey),
      "Cần KEYWORD_TOOL_API_KEY; batch tối đa 1.000 keyword",
    ),
    connector(
      "keywords-everywhere",
      "Keywords Everywhere",
      Boolean(env.keywordsEverywhereApiKey),
      "Cần API key và credit; batch tối đa 100 keyword",
    ),
    connector(
      "dataforseo-keywords",
      "DataForSEO Keywords",
      Boolean(env.dataForSeoLogin && env.dataForSeoPassword),
      "Cần DATAFORSEO_LOGIN/PASSWORD",
    ),
    connector(
      "semrush-keywords",
      "Semrush Keyword Metrics v4",
      Boolean(env.semrushApiKey),
      `Cần SEMRUSH_API_KEY; cost guard ${env.semrushMaxKeywordsPerRun} keyword/run`,
    ),
    connector(
      "seranking-keywords",
      "SE Ranking Keyword Research",
      Boolean(env.seRankingApiKey),
      `Cần SERANKING_API_KEY; bulk tối đa ${env.seRankingMaxKeywordsPerRun} keyword/run`,
    ),
    connector(
      "ahrefs-keywords",
      "Ahrefs Keywords Explorer",
      Boolean(env.ahrefsApiKey),
      `Cần AHREFS_API_KEY; cost guard ${env.ahrefsMaxKeywordsPerRun} keyword/run`,
    ),
    connector(
      "keywordtool-guest",
      "Keyword Tool Guest MCP",
      env.keywordToolGuestEnabled,
      "Miễn phí; metric cached tối đa 5 hàng; 60 request/giờ, 120/ngày",
    ),
    connector(
      "dataforseo-serp",
      "DataForSEO SERP",
      Boolean(env.dataForSeoLogin && env.dataForSeoPassword),
      "Cần DATAFORSEO_LOGIN/PASSWORD",
    ),
    connector(
      "google-search-console",
      "Google Search Console",
      Boolean(env.gscAccessToken && env.gscSiteUrl),
      "Cần GSC_ACCESS_TOKEN và GSC_SITE_URL",
    ),
    {
      id: "google-trends",
      label: "Google Trends alpha",
      state: "unavailable",
      detail: env.googleTrendsApiKey
        ? "Đã có key nhưng adapter chờ API alpha contract chính thức"
        : "Chưa có quyền API alpha; không dùng dữ liệu Trends giả lập",
      checkedAt: new Date().toISOString(),
    },
    connector(
      "llm",
      "LLM gateway",
      Boolean(env.llmApiUrl && env.llmApiKey),
      "Thiếu credential sẽ dùng template có nhãn",
    ),
    connector(
      "wordpress",
      "WordPress",
      Boolean(
        env.wordpressUrl && env.wordpressUsername && env.wordpressAppPassword,
      ),
      "Cần URL, username và application password",
    ),
  ];
}
