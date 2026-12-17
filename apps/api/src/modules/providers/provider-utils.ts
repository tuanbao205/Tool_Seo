import { createHash } from "node:crypto";
import type { KeywordRecord, SearchIntent } from "@hupuna/contracts";
import type { KeywordMetric, ProviderIdea } from "./keyword-intelligence.port";

export function normalizeKeyword(value: string): string {
  return value
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("vi");
}

function foldKeyword(value: string): string {
  return normalizeKeyword(value)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replaceAll("đ", "d");
}

function classifyIntent(keyword: string): SearchIntent {
  const folded = foldKeyword(keyword);
  if (
    /\b(ai|gi|nao|dau|sao|bao nhieu|cach|co nen|la gi|nhu the nao)\b/i.test(
      folded,
    )
  )
    return "informational";
  if (/\b(ha noi|ho chi minh|hcm|da nang|gan day)\b/.test(folded))
    return "local";
  if (/\b(mua|gia|bao gia|o dau|dat hang)\b/.test(folded))
    return "transactional";
  if (
    /\b(cach|la gi|tai sao|bao nhieu|nhu the nao|co nen|tieng anh)\b/.test(
      folded,
    )
  )
    return "informational";
  if (/\b(si|san xuat|tot|review|so sanh|dich vu)\b/.test(folded))
    return "commercial";
  return folded.split(" ").length === 1 ? "informational" : "commercial";
}

function isQuestion(keyword: string): boolean {
  return /\b(ai|gi|nao|dau|sao|bao nhieu|cach|co nen|la gi|nhu the nao)\b/i.test(
    foldKeyword(keyword),
  );
}

function buildGroups(keyword: string, seed: string): readonly string[] {
  const folded = foldKeyword(keyword);
  const groups: string[] = [];
  const candidates: readonly [RegExp, string][] = [
    [/\b(gia|bao gia|re)\b/, "giá"],
    [/\b(mua|dat hang|si)\b/, "mua"],
    [/\b(ha noi|ho chi minh|hcm|da nang)\b/, "địa phương"],
    [/\b(nap|dong hang|goi hang)\b/, "đóng gói"],
    [/\b(lop|song|kich thuoc|size)\b/, "quy cách"],
  ];
  for (const [pattern, label] of candidates)
    if (pattern.test(folded)) groups.push(label);
  if (isQuestion(keyword)) groups.push("câu hỏi");
  const seedTokens = new Set(foldKeyword(seed).split(" "));
  const ignored = new Set(["cua", "cho", "va", "voi", "tai", "theo", "loai"]);
  const modifier = normalizeKeyword(keyword)
    .split(" ")
    .find((token) => {
      const foldedToken = foldKeyword(token);
      return (
        foldedToken.length > 1 &&
        !seedTokens.has(foldedToken) &&
        !ignored.has(foldedToken)
      );
    });
  if (modifier && groups.length === 0) groups.push(modifier);
  return groups.length > 0 ? groups : ["gốc"];
}

function stableId(keyword: string): string {
  return `kw-${createHash("sha1").update(normalizeKeyword(keyword)).digest("hex").slice(0, 12)}`;
}

export function buildKeywordRecord(
  idea: ProviderIdea & { readonly sources: readonly string[] },
  seed: string,
  metric: KeywordMetric | undefined,
): KeywordRecord {
  const keyword = normalizeKeyword(idea.keyword);
  const normalizedSeed = normalizeKeyword(seed);
  const matchTypes: KeywordRecord["matchTypes"] = ["broad"];
  if (keyword === normalizedSeed) matchTypes.push("exact", "phrase");
  else if (keyword.includes(normalizedSeed)) matchTypes.push("phrase");
  else matchTypes.push("related");
  return {
    id: stableId(keyword),
    keyword,
    intent: metric?.intent ?? classifyIntent(keyword),
    volume: metric?.volume ?? null,
    difficulty: metric?.difficulty ?? null,
    cpcUsd: metric?.cpcUsd ?? null,
    competitionIndex: metric?.competitionIndex ?? null,
    trend: metric?.trend ?? null,
    source: metric?.source ?? idea.sources.join(" + "),
    metricType: metric ? "estimated" : "unavailable",
    confidence: metric ? 0.9 : idea.sources.length > 1 ? 0.82 : 0.72,
    updatedAt: metric?.collectedAt ?? new Date().toISOString(),
    isQuestion: isQuestion(keyword),
    groups: [...buildGroups(keyword, seed)],
    matchTypes,
    serpFeatures: [...(metric?.serpFeatures ?? [])],
  };
}
