import type { KeywordFilters, KeywordRecord } from "@hupuna/contracts";

export const DEFAULT_KEYWORD_FILTERS: KeywordFilters = {
  query: "",
  matchType: "broad",
  questionsOnly: false,
  intent: "all",
  minVolume: null,
  maxVolume: null,
  minDifficulty: null,
  maxDifficulty: null,
  minCpc: null,
  maxCpc: null,
  minCompetition: null,
  maxCompetition: null,
  includeTerms: "",
  excludeTerms: "",
  minWords: null,
  maxWords: null,
  trend: "all",
  minConfidence: null,
  freshnessDays: null,
  serpFeature: "all",
  group: null,
  source: "all",
  metrics: "all",
  sortBy: "relevance",
  sortDirection: "desc",
};

function terms(value: string): readonly string[] {
  return value
    .split(/[,\n]/)
    .map((term) => term.trim().toLocaleLowerCase("vi"))
    .filter(Boolean);
}

function metricValue(record: KeywordRecord, sortBy: KeywordFilters["sortBy"]) {
  if (sortBy === "volume") return record.volume;
  if (sortBy === "difficulty") return record.difficulty;
  if (sortBy === "cpc") return record.cpcUsd;
  if (sortBy === "trend") return record.trend;
  if (sortBy === "confidence") return record.confidence;
  if (sortBy === "updatedAt") return new Date(record.updatedAt).getTime();
  return null;
}

export function filterKeywords(
  records: readonly KeywordRecord[],
  filters: KeywordFilters,
): readonly KeywordRecord[] {
  const query = filters.query.trim().toLocaleLowerCase("vi");
  const included = terms(filters.includeTerms);
  const excluded = terms(filters.excludeTerms);
  const now = Date.now();
  const filtered = records.filter((record) => {
    const normalized = record.keyword.toLocaleLowerCase("vi");
    const wordCount = record.keyword.trim().split(/\s+/).length;
    if (!record.matchTypes.includes(filters.matchType)) return false;
    if (filters.questionsOnly && !record.isQuestion) return false;
    if (filters.intent !== "all" && record.intent !== filters.intent)
      return false;
    if (filters.minVolume !== null && (record.volume ?? -1) < filters.minVolume)
      return false;
    if (
      filters.maxVolume !== null &&
      (record.volume ?? Infinity) > filters.maxVolume
    )
      return false;
    if (
      filters.minDifficulty !== null &&
      (record.difficulty ?? -1) < filters.minDifficulty
    )
      return false;
    if (
      filters.maxDifficulty !== null &&
      (record.difficulty ?? 101) > filters.maxDifficulty
    )
      return false;
    if (filters.minCpc !== null && (record.cpcUsd ?? -1) < filters.minCpc)
      return false;
    if (filters.maxCpc !== null && (record.cpcUsd ?? Infinity) > filters.maxCpc)
      return false;
    if (
      filters.minCompetition !== null &&
      (record.competitionIndex ?? -1) < filters.minCompetition
    )
      return false;
    if (
      filters.maxCompetition !== null &&
      (record.competitionIndex ?? Infinity) > filters.maxCompetition
    )
      return false;
    if (
      included.length > 0 &&
      !included.some((term) => normalized.includes(term))
    )
      return false;
    if (excluded.some((term) => normalized.includes(term))) return false;
    if (filters.minWords !== null && wordCount < filters.minWords) return false;
    if (filters.maxWords !== null && wordCount > filters.maxWords) return false;
    if (filters.trend === "growing" && (record.trend ?? 0) <= 5) return false;
    if (filters.trend === "declining" && (record.trend ?? 0) >= -5)
      return false;
    if (
      filters.trend === "stable" &&
      (record.trend === null || Math.abs(record.trend) > 5)
    )
      return false;
    if (
      filters.minConfidence !== null &&
      record.confidence < filters.minConfidence
    )
      return false;
    if (
      filters.freshnessDays !== null &&
      now - new Date(record.updatedAt).getTime() >
        filters.freshnessDays * 86_400_000
    )
      return false;
    if (
      filters.serpFeature !== "all" &&
      !record.serpFeatures.includes(filters.serpFeature)
    )
      return false;
    if (filters.group !== null && !record.groups.includes(filters.group))
      return false;
    if (filters.source !== "all" && !record.source.includes(filters.source))
      return false;
    if (filters.metrics === "available" && record.volume === null) return false;
    if (filters.metrics === "unavailable" && record.volume !== null)
      return false;
    return query.length === 0 || normalized.includes(query);
  });
  if (filters.sortBy === "relevance") return filtered;
  return [...filtered].sort((left, right) => {
    const leftValue = metricValue(left, filters.sortBy);
    const rightValue = metricValue(right, filters.sortBy);
    if (leftValue === null && rightValue === null) return 0;
    if (leftValue === null) return 1;
    if (rightValue === null) return -1;
    const direction = filters.sortDirection === "asc" ? 1 : -1;
    return (leftValue - rightValue) * direction;
  });
}
