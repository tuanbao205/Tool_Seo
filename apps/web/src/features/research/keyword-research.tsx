"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Sparkles } from "lucide-react";
import type { KeywordFilters, ResearchSnapshot } from "@hupuna/contracts";
import { KeywordGroups } from "./keyword-groups";
import { KeywordTable } from "./keyword-table";
import { DEFAULT_KEYWORD_FILTERS, filterKeywords } from "./keyword-filter";
import { ResearchToolbar } from "./research-toolbar";
import { ResearchProviderStatus } from "./research-provider-status";
import { KeywordResearchLanding } from "./keyword-research-landing";
import {
  KEYWORD_COLUMN_OPTIONS,
  ResearchResultActions,
} from "./research-result-actions";
import { useAnalyzeKeyword, useDispatchKeywords } from "./research.queries";
import { exportKeywordCsv, summarizeKeywordMetrics } from "./research-utils";
import { useSavedKeywords } from "./use-saved-keywords";
import styles from "./keyword-research.module.css";
import { ResearchPageHeader } from "./research-page-header";
import { MetricSummary } from "./research-metric-summary";
import { RESEARCH_MARKETS } from "./research-markets";

export function KeywordResearch() {
  const [seed, setSeed] = useState("");
  const [country, setCountry] = useState("VN");
  const [filters, setFilters] = useState<KeywordFilters>(
    DEFAULT_KEYWORD_FILTERS,
  );
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [manualSnapshot, setManualSnapshot] = useState<ResearchSnapshot | null>(
    null,
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState<ReadonlySet<string>>(
    () => new Set(KEYWORD_COLUMN_OPTIONS.map(([id]) => id)),
  );
  const savedKeywords = useSavedKeywords();
  const analyzeKeyword = useAnalyzeKeyword();
  const dispatchKeywords = useDispatchKeywords();
  const snapshot = manualSnapshot;
  const error = localError;
  const isLoading = analyzeKeyword.isPending;
  const isDispatching = dispatchKeywords.isPending;
  const market =
    RESEARCH_MARKETS.find((item) => item.country === country) ??
    RESEARCH_MARKETS[0];
  const filteredRecords = useMemo(
    () => filterKeywords(snapshot?.keywords ?? [], filters),
    [filters, snapshot],
  );
  const records = useMemo(
    () =>
      savedOnly
        ? filteredRecords.filter((record) => savedKeywords.ids.has(record.id))
        : filteredRecords,
    [filteredRecords, savedKeywords.ids, savedOnly],
  );
  const sources = useMemo(
    () =>
      snapshot?.run.providers
        .filter((provider) => provider.status === "succeeded")
        .map((provider) => provider.label) ?? [],
    [snapshot],
  );
  const serpFeatures = useMemo(
    () =>
      [
        ...new Set(
          (snapshot?.keywords ?? []).flatMap((record) => record.serpFeatures),
        ),
      ].sort((left, right) => left.localeCompare(right)),
    [snapshot],
  );
  const {
    totalVolume,
    averageKd,
    averageCpc,
    metricCoverage,
    averageConfidence,
  } = useMemo(() => summarizeKeywordMetrics(records), [records]);

  function patchFilters(patch: Partial<KeywordFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
    setNotice(null);
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((current) =>
      records.every((record) => current.has(record.id))
        ? new Set()
        : new Set(records.map((record) => record.id)),
    );
  }

  async function analyze() {
    setLocalError(null);
    setNotice(null);
    setSelected(new Set());
    try {
      const data = await analyzeKeyword.mutateAsync({
        seed,
        country: market.country,
        language: market.language,
      });
      setManualSnapshot(data);
      setFilters(DEFAULT_KEYWORD_FILTERS);
      setNotice(
        `Research run ${data.run.id.slice(0, 8)} đã lưu ${data.run.totalKeywords} từ khóa vào MongoDB.`,
      );
    } catch (cause) {
      setLocalError(
        cause instanceof Error ? cause.message : "Không thể phân tích từ khóa",
      );
    }
  }

  async function dispatchSelected() {
    if (!snapshot || selected.size === 0) return;
    setLocalError(null);
    try {
      const result = await dispatchKeywords.mutateAsync({
        runId: snapshot.run.id,
        keywordIds: [...selected],
      });
      setNotice(
        `Đã tạo ${result.createdItems.length} content item; bỏ qua ${result.skippedKeywordIds.length} keyword đã tồn tại.`,
      );
      setSelected(new Set());
    } catch (cause) {
      setLocalError(
        cause instanceof Error ? cause.message : "Không thể gửi từ khóa",
      );
    }
  }

  if (!snapshot) {
    return (
      <KeywordResearchLanding
        seed={seed}
        isLoading={isLoading}
        error={error}
        onSeedChange={setSeed}
        market={country}
        onMarketChange={setCountry}
        onAnalyze={() => void analyze()}
      />
    );
  }

  return (
    <div className={styles.page}>
      <ResearchPageHeader
        snapshot={snapshot}
        seed={seed}
        country={country}
        isLoading={isLoading}
        onSeedChange={setSeed}
        onCountryChange={setCountry}
        onAnalyze={() => void analyze()}
      />

      <ResearchProviderStatus providers={snapshot.run.providers} />

      {notice ? (
        <div className={styles.notice} role="status">
          <Sparkles size={15} /> {notice}
        </div>
      ) : null}
      {error ? (
        <div className={styles.errorNotice} role="alert">
          <AlertTriangle size={16} /> <span>{error}</span>
          <button type="button" onClick={() => void analyze()}>
            Thử lại
          </button>
        </div>
      ) : null}
      <ResearchToolbar
        filters={filters}
        sources={sources}
        serpFeatures={serpFeatures}
        onChange={patchFilters}
        onReset={() => {
          setFilters(DEFAULT_KEYWORD_FILTERS);
          setSeed("hộp carton");
          setNotice(null);
        }}
      />

      <section className={styles.researchWorkspace}>
        <KeywordGroups
          groups={snapshot?.groups ?? []}
          totalCount={snapshot?.keywords.length ?? 0}
          activeGroup={filters.group}
          onSelect={(group) => patchFilters({ group })}
        />
        <div className={styles.resultsPanel}>
          <div className={styles.resultsHeader}>
            <div>
              <span className="eyebrow">Working set</span>
              <h2>{records.length} từ khóa</h2>
              <div
                className={styles.metricSummary}
                aria-label="Tổng hợp working set"
              >
                <MetricSummary
                  label="Total volume"
                  value={
                    totalVolume === null
                      ? "—"
                      : totalVolume.toLocaleString("vi-VN")
                  }
                />
                <MetricSummary
                  label="Average KD"
                  value={averageKd === null ? "—" : averageKd.toFixed(0)}
                />
                <MetricSummary
                  label="Average CPC"
                  value={
                    averageCpc === null ? "—" : `$${averageCpc.toFixed(2)}`
                  }
                />
                <MetricSummary
                  label="Metric coverage"
                  value={`${Math.round(metricCoverage * 100)}%`}
                />
                <MetricSummary
                  label="Confidence"
                  value={`${Math.round(averageConfidence * 100)}%`}
                />
              </div>
            </div>
            <ResearchResultActions
              selectedCount={selected.size}
              isDispatching={isDispatching}
              savedCount={savedKeywords.ids.size}
              savedOnly={savedOnly}
              visibleColumns={visibleColumns}
              onDispatch={() => void dispatchSelected()}
              onExport={() => exportKeywordCsv(records)}
              onToggleSavedOnly={() => setSavedOnly((current) => !current)}
              onToggleColumn={(id) =>
                setVisibleColumns((current) => {
                  const next = new Set(current);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
            />
          </div>
          <KeywordTable
            records={records}
            selected={selected}
            onToggle={toggle}
            onToggleAll={toggleAll}
            saved={savedKeywords.ids}
            onBookmark={savedKeywords.toggle}
            visibleColumns={visibleColumns}
          />
          <footer className={styles.provenance}>
            <span>
              <i data-tone="observed" /> Observed
            </span>
            <span>
              <i data-tone="estimated" /> Estimated
            </span>
            <span>
              <i data-tone="unavailable" /> Unavailable
            </span>
            <p>
              Autocomplete là gợi ý, không phải search volume. Volume chỉ đến từ
              connector metric có provenance; dữ liệu thiếu luôn giữ null.
            </p>
          </footer>
        </div>
      </section>
    </div>
  );
}
