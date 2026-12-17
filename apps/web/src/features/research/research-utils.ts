import type { KeywordRecord } from "@hupuna/contracts";

export function summarizeKeywordMetrics(records: readonly KeywordRecord[]) {
  const volumes = records.flatMap((record) =>
    record.volume === null ? [] : [record.volume],
  );
  const difficulties = records.flatMap((record) =>
    record.difficulty === null ? [] : [record.difficulty],
  );
  const cpcs = records.flatMap((record) =>
    record.cpcUsd === null ? [] : [record.cpcUsd],
  );
  return {
    totalVolume:
      volumes.length > 0
        ? volumes.reduce((sum, value) => sum + value, 0)
        : null,
    averageKd:
      difficulties.length > 0
        ? difficulties.reduce((sum, value) => sum + value, 0) /
          difficulties.length
        : null,
    averageCpc:
      cpcs.length > 0
        ? cpcs.reduce((sum, value) => sum + value, 0) / cpcs.length
        : null,
    metricCoverage: records.length === 0 ? 0 : volumes.length / records.length,
    averageConfidence:
      records.length === 0
        ? 0
        : records.reduce((sum, record) => sum + record.confidence, 0) /
          records.length,
  };
}

export function exportKeywordCsv(records: readonly KeywordRecord[]) {
  const rows = [
    [
      "keyword",
      "intent",
      "volume",
      "difficulty",
      "cpc_usd",
      "competition",
      "trend",
      "confidence",
      "serp_features",
      "source",
      "updated_at",
    ],
    ...records.map((record) => [
      record.keyword,
      record.intent,
      record.volume ?? "",
      record.difficulty ?? "",
      record.cpcUsd ?? "",
      record.competitionIndex ?? "",
      record.trend ?? "",
      record.confidence,
      record.serpFeatures.join("|"),
      record.source,
      record.updatedAt,
    ]),
  ];
  const csv = rows
    .map((row) =>
      row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","),
    )
    .join("\n");
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "hupuna-keywords.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}
