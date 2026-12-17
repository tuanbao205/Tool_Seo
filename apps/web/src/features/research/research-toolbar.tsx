"use client";

import { useState } from "react";
import { ChevronDown, Filter, RotateCcw } from "lucide-react";
import type { KeywordFilters, KeywordMatchType } from "@hupuna/contracts";
import { MetricRangeFilter } from "./metric-range-filter";
import { ResearchAdvancedFilters } from "./research-advanced-filters";
import styles from "./keyword-research.module.css";

const MATCH_TYPES: readonly { value: KeywordMatchType; label: string }[] = [
  { value: "broad", label: "Khớp rộng" },
  { value: "phrase", label: "Khớp cụm từ" },
  { value: "exact", label: "Khớp chính xác" },
  { value: "related", label: "Liên quan" },
];

const VOLUME_PRESETS = [
  { label: "100.001+", min: 100_001, max: null },
  { label: "10.001–100.000", min: 10_001, max: 100_000 },
  { label: "1.001–10.000", min: 1_001, max: 10_000 },
  { label: "101–1.000", min: 101, max: 1_000 },
  { label: "11–100", min: 11, max: 100 },
  { label: "1–10", min: 1, max: 10 },
] as const;
const KD_PRESETS = [
  { label: "Rất dễ · 0–14", min: 0, max: 14 },
  { label: "Dễ · 15–29", min: 15, max: 29 },
  { label: "Khả thi · 30–49", min: 30, max: 49 },
  { label: "Khó · 50–69", min: 50, max: 69 },
  { label: "Rất khó · 70–100", min: 70, max: 100 },
] as const;
const CPC_PRESETS = [
  { label: "$0–0.25", min: 0, max: 0.25 },
  { label: "$0.26–0.50", min: 0.26, max: 0.5 },
  { label: "$0.51–1", min: 0.51, max: 1 },
  { label: "$1+", min: 1, max: null },
] as const;
const COMPETITION_PRESETS = [
  { label: "Thấp · 0–33", min: 0, max: 33 },
  { label: "Trung bình · 34–66", min: 34, max: 66 },
  { label: "Cao · 67–100", min: 67, max: 100 },
] as const;

interface ResearchToolbarProps {
  readonly filters: KeywordFilters;
  readonly onChange: (patch: Partial<KeywordFilters>) => void;
  readonly onReset: () => void;
  readonly sources: readonly string[];
  readonly serpFeatures: readonly string[];
}

function activeFilterCount(filters: KeywordFilters): number {
  return [
    filters.intent !== "all",
    filters.minVolume !== null || filters.maxVolume !== null,
    filters.minDifficulty !== null || filters.maxDifficulty !== null,
    filters.minCpc !== null || filters.maxCpc !== null,
    filters.minCompetition !== null || filters.maxCompetition !== null,
    filters.includeTerms.length > 0,
    filters.excludeTerms.length > 0,
    filters.source !== "all",
    filters.metrics !== "all",
    filters.trend !== "all",
    filters.minConfidence !== null,
    filters.freshnessDays !== null,
    filters.serpFeature !== "all",
    filters.minWords !== null || filters.maxWords !== null,
  ].filter(Boolean).length;
}

export function ResearchToolbar({
  filters,
  onChange,
  onReset,
  sources,
  serpFeatures,
}: ResearchToolbarProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const filterCount = activeFilterCount(filters);
  return (
    <div className={styles.toolbarArea}>
      <div className={styles.modeRow}>
        <div className={styles.segment} aria-label="Loại từ khóa">
          <button
            type="button"
            data-active={!filters.questionsOnly}
            onClick={() => onChange({ questionsOnly: false })}
          >
            Tất cả
          </button>
          <button
            type="button"
            data-active={filters.questionsOnly}
            onClick={() => onChange({ questionsOnly: true })}
          >
            Câu hỏi
          </button>
        </div>
        <div className={styles.segment} aria-label="Kiểu đối sánh">
          {MATCH_TYPES.map((type) => (
            <button
              key={type.value}
              type="button"
              data-active={filters.matchType === type.value}
              onClick={() => onChange({ matchType: type.value })}
            >
              {type.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.filterRow}>
        <label className={styles.selectFilter}>
          Mục đích
          <select
            value={filters.intent}
            onChange={(event) =>
              onChange({
                intent: event.target.value as KeywordFilters["intent"],
              })
            }
          >
            <option value="all">Tất cả</option>
            <option value="informational">Thông tin</option>
            <option value="commercial">Thương mại</option>
            <option value="transactional">Giao dịch</option>
            <option value="navigational">Điều hướng</option>
            <option value="local">Địa phương</option>
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </label>
        <MetricRangeFilter
          label="Volume"
          min={filters.minVolume}
          max={filters.maxVolume}
          presets={VOLUME_PRESETS}
          onChange={(minVolume, maxVolume) =>
            onChange({ minVolume, maxVolume })
          }
        />
        <MetricRangeFilter
          label="KD %"
          min={filters.minDifficulty}
          max={filters.maxDifficulty}
          presets={KD_PRESETS}
          onChange={(minDifficulty, maxDifficulty) =>
            onChange({ minDifficulty, maxDifficulty })
          }
        />
        <MetricRangeFilter
          label="CPC (USD)"
          min={filters.minCpc}
          max={filters.maxCpc}
          presets={CPC_PRESETS}
          step={0.01}
          onChange={(minCpc, maxCpc) => onChange({ minCpc, maxCpc })}
        />
        <MetricRangeFilter
          label="Cạnh tranh"
          min={filters.minCompetition}
          max={filters.maxCompetition}
          presets={COMPETITION_PRESETS}
          onChange={(minCompetition, maxCompetition) =>
            onChange({ minCompetition, maxCompetition })
          }
        />
        <button
          type="button"
          className={styles.filterButton}
          data-active={advancedOpen || filterCount > 0}
          onClick={() => setAdvancedOpen((current) => !current)}
        >
          <Filter size={14} /> Bộ lọc nâng cao
          {filterCount > 0 ? (
            <span className={styles.filterCount}>{filterCount}</span>
          ) : null}
        </button>
        <button type="button" className={styles.resetButton} onClick={onReset}>
          <RotateCcw size={14} /> Đặt lại
        </button>
      </div>
      {advancedOpen ? (
        <ResearchAdvancedFilters
          filters={filters}
          sources={sources}
          serpFeatures={serpFeatures}
          onChange={onChange}
        />
      ) : null}
    </div>
  );
}
