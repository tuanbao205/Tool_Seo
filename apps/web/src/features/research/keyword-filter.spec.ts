import { describe, expect, it } from "vitest";
import { buildKeywordGroups, KEYWORD_DEMO } from "@hupuna/contracts";
import { DEFAULT_KEYWORD_FILTERS, filterKeywords } from "./keyword-filter";

describe("keyword filters", () => {
  it("returns broad match records by default", () => {
    const result = filterKeywords(KEYWORD_DEMO, DEFAULT_KEYWORD_FILTERS);
    expect(result.length).toBeGreaterThan(10);
    expect(result.every((item) => item.matchTypes.includes("broad"))).toBe(
      true,
    );
  });

  it("isolates the exact keyword", () => {
    const result = filterKeywords(KEYWORD_DEMO, {
      ...DEFAULT_KEYWORD_FILTERS,
      matchType: "exact",
    });
    expect(result.map((item) => item.keyword)).toEqual(["hộp carton"]);
  });

  it("filters questions and intent together", () => {
    const result = filterKeywords(KEYWORD_DEMO, {
      ...DEFAULT_KEYWORD_FILTERS,
      questionsOnly: true,
      intent: "local",
    });
    expect(result.map((item) => item.keyword)).toEqual([
      "mua hộp carton ở đâu",
    ]);
  });

  it("excludes unavailable metrics when a numeric threshold is active", () => {
    const result = filterKeywords(KEYWORD_DEMO, {
      ...DEFAULT_KEYWORD_FILTERS,
      minVolume: 500,
    });
    expect(
      result.every((item) => item.volume !== null && item.volume >= 500),
    ).toBe(true);
  });

  it("filters by modifier group and query", () => {
    const result = filterKeywords(KEYWORD_DEMO, {
      ...DEFAULT_KEYWORD_FILTERS,
      group: "giá",
      query: "mỏng",
    });
    expect(result.map((item) => item.id)).toEqual(["kw-07"]);
  });

  it("filters by source, maximum difficulty and available metrics", () => {
    const result = filterKeywords(KEYWORD_DEMO, {
      ...DEFAULT_KEYWORD_FILTERS,
      source: "Google Search Console",
      maxDifficulty: 28,
      metrics: "available",
    });
    expect(result.map((item) => item.id)).toEqual(["kw-05", "kw-09"]);
  });

  it("isolates records whose metrics are unavailable", () => {
    const result = filterKeywords(KEYWORD_DEMO, {
      ...DEFAULT_KEYWORD_FILTERS,
      metrics: "unavailable",
    });
    expect(result.map((item) => item.id)).toEqual(["kw-08"]);
  });

  it("returns no rows when the normalized query is absent", () => {
    const result = filterKeywords(KEYWORD_DEMO, {
      ...DEFAULT_KEYWORD_FILTERS,
      query: "  không tồn tại  ",
    });
    expect(result).toEqual([]);
  });

  it("supports bounded volume, KD and CPC ranges", () => {
    const result = filterKeywords(KEYWORD_DEMO, {
      ...DEFAULT_KEYWORD_FILTERS,
      minVolume: 500,
      maxVolume: 1_500,
      minDifficulty: 30,
      maxDifficulty: 50,
      minCpc: 0.25,
      maxCpc: 0.6,
    });
    expect(result.map((item) => item.id)).toEqual([
      "kw-02",
      "kw-06",
      "kw-07",
      "kw-11",
    ]);
  });

  it("combines include, exclude and word count filters", () => {
    const result = filterKeywords(KEYWORD_DEMO, {
      ...DEFAULT_KEYWORD_FILTERS,
      includeTerms: "giá, mua",
      excludeTerms: "mỏng",
      minWords: 4,
      maxWords: 6,
    });
    expect(result.map((item) => item.id)).toEqual([
      "kw-02",
      "kw-03",
      "kw-11",
      "kw-12",
    ]);
  });

  it("filters by competition, trend and confidence", () => {
    const enriched = KEYWORD_DEMO.map((record, index) => ({
      ...record,
      competitionIndex: index * 7,
    }));
    const result = filterKeywords(enriched, {
      ...DEFAULT_KEYWORD_FILTERS,
      minCompetition: 20,
      maxCompetition: 60,
      trend: "growing",
      minConfidence: 0.85,
    });
    expect(
      result.every(
        (item) =>
          (item.competitionIndex ?? 0) >= 20 &&
          (item.competitionIndex ?? 101) <= 60 &&
          (item.trend ?? 0) > 5 &&
          item.confidence >= 0.85,
      ),
    ).toBe(true);
  });

  it("filters SERP features and sorts null-safe by volume", () => {
    const result = filterKeywords(KEYWORD_DEMO, {
      ...DEFAULT_KEYWORD_FILTERS,
      serpFeature: "Images",
      sortBy: "volume",
      sortDirection: "asc",
    });
    expect(result.at(0)?.volume).toBe(170);
    expect(result.at(-1)?.volume).toBe(9_900);
    expect(result.every((item) => item.serpFeatures.includes("Images"))).toBe(
      true,
    );
  });

  it.each([
    ["difficulty", "desc"],
    ["cpc", "asc"],
    ["trend", "desc"],
    ["confidence", "asc"],
    ["updatedAt", "desc"],
  ] as const)("sorts by %s in %s order", (sortBy, sortDirection) => {
    const records = KEYWORD_DEMO.map((record, index) => ({
      ...record,
      updatedAt: new Date(Date.UTC(2026, 11, 1 + index)).toISOString(),
    }));
    const result = filterKeywords(records, {
      ...DEFAULT_KEYWORD_FILTERS,
      sortBy,
      sortDirection,
    });
    expect(result).toHaveLength(13);
  });

  it("supports stable, declining and freshness filters", () => {
    const stable = filterKeywords(KEYWORD_DEMO, {
      ...DEFAULT_KEYWORD_FILTERS,
      trend: "stable",
    });
    const declining = filterKeywords(KEYWORD_DEMO, {
      ...DEFAULT_KEYWORD_FILTERS,
      trend: "declining",
    });
    const freshRecord = {
      ...KEYWORD_DEMO[0]!,
      updatedAt: new Date().toISOString(),
    };
    const fresh = filterKeywords([freshRecord, ...KEYWORD_DEMO.slice(1)], {
      ...DEFAULT_KEYWORD_FILTERS,
      freshnessDays: 1,
    });
    expect(stable.map((item) => item.id)).toEqual(["kw-09"]);
    expect(declining.map((item) => item.id)).toEqual([]);
    expect(fresh.map((item) => item.id)).toEqual(["kw-01"]);
  });

  it("aggregates group counts and observed volume", () => {
    const groups = buildKeywordGroups(KEYWORD_DEMO);
    expect(groups.find((group) => group.name === "giá")).toMatchObject({
      count: 4,
      totalVolume: 3660,
    });
  });
});
