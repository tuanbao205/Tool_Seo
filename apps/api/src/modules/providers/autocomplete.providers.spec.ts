import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BingSuggestProvider,
  DuckDuckGoSuggestProvider,
  GoogleAutocompleteProvider,
  GoogleNewsSuggestProvider,
  GoogleShoppingSuggestProvider,
  WikipediaOpenSearchProvider,
  YouTubeSuggestProvider,
} from "./autocomplete.providers";

const input = { seed: "hộp carton", country: "VN", language: "vi" } as const;

describe("public keyword discovery providers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("calls seven distinct discovery surfaces and preserves their provenance", async () => {
    const requestedUrls: string[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (resource) => {
      const url = String(resource);
      requestedUrls.push(url);
      if (url.includes("duckduckgo.com"))
        return new Response(JSON.stringify([{ phrase: "hộp carton giá" }]));
      if (url.includes("wikipedia.org"))
        return new Response(
          JSON.stringify(["hộp carton", ["Hộp carton sóng"], [""], ["url"]]),
        );
      return new Response(
        JSON.stringify(["hộp carton", [`ý tưởng ${requestedUrls.length}`]]),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const results = await Promise.all([
      new GoogleAutocompleteProvider().fetchIdeas(input),
      new DuckDuckGoSuggestProvider().fetchIdeas(input),
      new YouTubeSuggestProvider().fetchIdeas(input),
      new GoogleNewsSuggestProvider().fetchIdeas(input),
      new GoogleShoppingSuggestProvider().fetchIdeas(input),
      new BingSuggestProvider().fetchIdeas(input),
      new WikipediaOpenSearchProvider().fetchIdeas(input),
    ]);

    expect(results).toHaveLength(7);
    expect(
      results.every((result) => result.summary.status === "succeeded"),
    ).toBe(true);
    expect(results.map((result) => result.summary.label)).toEqual([
      "Google Autocomplete",
      "DuckDuckGo Suggest",
      "YouTube Suggest",
      "Google News Suggest",
      "Google Shopping Suggest",
      "Bing Suggest",
      "Wikipedia OpenSearch",
    ]);
    expect(requestedUrls).toEqual(
      expect.arrayContaining([
        expect.stringContaining("ds=yt"),
        expect.stringContaining("ds=n"),
        expect.stringContaining("ds=sh"),
        expect.stringContaining("api.bing.com/osjson.aspx"),
        expect.stringContaining("vi.wikipedia.org/w/api.php"),
      ]),
    );
    expect(results[1]?.ideas[0]).toMatchObject({
      keyword: "hộp carton giá",
      source: "DuckDuckGo Suggest",
    });
    expect(results[6]?.ideas[0]?.keyword).toBe("Hộp carton sóng");
  });

  it("uses a safe Wikipedia language host for an invalid locale", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(["seed", []])));
    vi.stubGlobal("fetch", fetchMock);

    await new WikipediaOpenSearchProvider().fetchIdeas({
      seed: "hộp carton",
      country: "VN",
      language: "../bad",
    });

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "https://vi.wikipedia.org/w/api.php",
    );
  });
});
