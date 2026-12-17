import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type {
  CreateResearchRunInput,
  ResearchProviderSummary,
} from "@hupuna/contracts";
import { env } from "../../config/env";
import type {
  IdeaProviderResult,
  KeywordIdeaProvider,
} from "./keyword-intelligence.port";

const tupleSuggestionSchema = z
  .tuple([z.string(), z.array(z.string())])
  .rest(z.unknown());
const objectSuggestionSchema = z.array(z.object({ phrase: z.string() }));

function parseSuggestions(payload: unknown): readonly string[] {
  const objectResult = objectSuggestionSchema.safeParse(payload);
  if (objectResult.success)
    return objectResult.data.map((entry) => entry.phrase);
  const [, values] = tupleSuggestionSchema.parse(payload);
  return values;
}

async function requestSuggestions(url: URL): Promise<readonly string[]> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "HupunaSEO/0.1" },
        signal: AbortSignal.timeout(env.providerHttpTimeoutMs),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return parseSuggestions(await response.json());
    } catch (cause) {
      lastError = cause;
    }
  }
  throw lastError;
}

async function fetchSuggestions(provider: {
  readonly id: string;
  readonly label: string;
  readonly url: URL;
  readonly detail: string;
}): Promise<IdeaProviderResult> {
  const fetchedAt = new Date().toISOString();
  try {
    const values = await requestSuggestions(provider.url);
    const ideas = values.map((keyword) => ({
      keyword,
      source: provider.label,
    }));
    return {
      ideas,
      summary: {
        id: provider.id,
        label: provider.label,
        status: "succeeded",
        dataKind: "suggestions",
        itemCount: ideas.length,
        fetchedAt,
        detail: provider.detail,
      },
    };
  } catch (cause) {
    const detail =
      cause instanceof Error ? cause.message : "Provider request failed";
    return {
      ideas: [],
      summary: {
        id: provider.id,
        label: provider.label,
        status: "failed",
        dataKind: "suggestions",
        itemCount: 0,
        fetchedAt,
        detail,
      },
    };
  }
}

function googleSuggestUrl(
  input: CreateResearchRunInput,
  dataSource?: "yt" | "n" | "sh",
): URL {
  const url = new URL("https://suggestqueries.google.com/complete/search");
  const params: Record<string, string> = {
    client: "firefox",
    hl: input.language,
    gl: input.country,
    q: input.seed,
  };
  if (dataSource) params.ds = dataSource;
  url.search = new URLSearchParams(params).toString();
  return url;
}

@Injectable()
export class GoogleAutocompleteProvider implements KeywordIdeaProvider {
  fetchIdeas(input: CreateResearchRunInput): Promise<IdeaProviderResult> {
    return fetchSuggestions({
      id: "google-autocomplete",
      label: "Google Autocomplete",
      url: googleSuggestUrl(input),
      detail: "Web-search suggestions live; không phải search volume.",
    });
  }
}

@Injectable()
export class DuckDuckGoSuggestProvider implements KeywordIdeaProvider {
  fetchIdeas(input: CreateResearchRunInput): Promise<IdeaProviderResult> {
    const url = new URL("https://duckduckgo.com/ac/");
    url.search = new URLSearchParams({
      q: input.seed,
      type: "list",
    }).toString();
    return fetchSuggestions({
      id: "duckduckgo-suggest",
      label: "DuckDuckGo Suggest",
      url,
      detail: "Public suggestions best-effort; không có search volume.",
    });
  }
}

@Injectable()
export class YouTubeSuggestProvider implements KeywordIdeaProvider {
  fetchIdeas(input: CreateResearchRunInput): Promise<IdeaProviderResult> {
    return fetchSuggestions({
      id: "youtube-suggest",
      label: "YouTube Suggest",
      url: googleSuggestUrl(input, "yt"),
      detail: "Video-search suggestions live; không phải search volume.",
    });
  }
}

@Injectable()
export class GoogleNewsSuggestProvider implements KeywordIdeaProvider {
  fetchIdeas(input: CreateResearchRunInput): Promise<IdeaProviderResult> {
    return fetchSuggestions({
      id: "google-news-suggest",
      label: "Google News Suggest",
      url: googleSuggestUrl(input, "n"),
      detail: "News-search suggestions live; không phải search volume.",
    });
  }
}

@Injectable()
export class GoogleShoppingSuggestProvider implements KeywordIdeaProvider {
  fetchIdeas(input: CreateResearchRunInput): Promise<IdeaProviderResult> {
    return fetchSuggestions({
      id: "google-shopping-suggest",
      label: "Google Shopping Suggest",
      url: googleSuggestUrl(input, "sh"),
      detail: "Shopping-intent suggestions live; không phải search volume.",
    });
  }
}

@Injectable()
export class BingSuggestProvider implements KeywordIdeaProvider {
  fetchIdeas(input: CreateResearchRunInput): Promise<IdeaProviderResult> {
    const url = new URL("https://api.bing.com/osjson.aspx");
    url.search = new URLSearchParams({
      query: input.seed,
      market: `${input.language}-${input.country}`,
    }).toString();
    return fetchSuggestions({
      id: "bing-suggest",
      label: "Bing Suggest",
      url,
      detail: "Public suggestions best-effort; endpoint không có SLA.",
    });
  }
}

@Injectable()
export class WikipediaOpenSearchProvider implements KeywordIdeaProvider {
  fetchIdeas(input: CreateResearchRunInput): Promise<IdeaProviderResult> {
    const languageCandidate =
      input.language.toLowerCase().split("-")[0] ?? "vi";
    const language = /^[a-z]{2,3}$/.test(languageCandidate)
      ? languageCandidate
      : "vi";
    const url = new URL(`https://${language}.wikipedia.org/w/api.php`);
    url.search = new URLSearchParams({
      action: "opensearch",
      search: input.seed,
      limit: "10",
      namespace: "0",
      format: "json",
    }).toString();
    return fetchSuggestions({
      id: "wikipedia-opensearch",
      label: "Wikipedia OpenSearch",
      url,
      detail: "MediaWiki API chính thức; tín hiệu chủ đề informational.",
    });
  }
}
