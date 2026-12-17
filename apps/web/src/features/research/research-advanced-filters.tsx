"use client";

import { ChevronDown } from "lucide-react";
import type { KeywordFilters } from "@hupuna/contracts";
import styles from "./keyword-research.module.css";

interface AdvancedFiltersProps {
  readonly filters: KeywordFilters;
  readonly sources: readonly string[];
  readonly serpFeatures: readonly string[];
  readonly onChange: (patch: Partial<KeywordFilters>) => void;
}

function nullableNumber(value: string): number | null {
  return value === "" ? null : Number(value);
}

export function ResearchAdvancedFilters({
  filters,
  sources,
  serpFeatures,
  onChange,
}: AdvancedFiltersProps) {
  return (
    <div className={styles.advancedFilters} aria-label="Bộ lọc nâng cao">
      <section>
        <h3>Từ khóa</h3>
        <label className={styles.textFilter}>
          Bao gồm một trong các từ
          <textarea
            rows={2}
            value={filters.includeTerms}
            placeholder="giá, quấn hàng, pallet"
            onChange={(event) => onChange({ includeTerms: event.target.value })}
          />
        </label>
        <label className={styles.textFilter}>
          Loại trừ
          <textarea
            rows={2}
            value={filters.excludeTerms}
            placeholder="pet, pending, không liên quan"
            onChange={(event) => onChange({ excludeTerms: event.target.value })}
          />
        </label>
      </section>
      <section>
        <h3>Chất lượng dữ liệu</h3>
        <SelectFilter
          label="Nguồn metric"
          value={filters.source}
          onChange={(value) => onChange({ source: value })}
          options={[
            ["all", "Tất cả nguồn"],
            ...sources.map((source) => [source, source] as const),
          ]}
        />
        <SelectFilter
          label="Trạng thái metric"
          value={filters.metrics}
          onChange={(value) =>
            onChange({ metrics: value as KeywordFilters["metrics"] })
          }
          options={[
            ["all", "Tất cả"],
            ["available", "Có volume"],
            ["unavailable", "Chưa có volume"],
          ]}
        />
        <SelectFilter
          label="Confidence tối thiểu"
          value={filters.minConfidence?.toString() ?? ""}
          onChange={(value) =>
            onChange({ minConfidence: nullableNumber(value) })
          }
          options={[
            ["", "Bất kỳ"],
            ["0.7", "≥ 70%"],
            ["0.8", "≥ 80%"],
            ["0.9", "≥ 90%"],
          ]}
        />
        <SelectFilter
          label="Độ mới"
          value={filters.freshnessDays?.toString() ?? ""}
          onChange={(value) =>
            onChange({ freshnessDays: nullableNumber(value) })
          }
          options={[
            ["", "Bất kỳ"],
            ["7", "7 ngày"],
            ["30", "30 ngày"],
            ["90", "90 ngày"],
          ]}
        />
      </section>
      <section>
        <h3>Cấu trúc & SERP</h3>
        <div className={styles.inlineInputs}>
          <label>
            Số từ từ
            <input
              type="number"
              min="1"
              value={filters.minWords ?? ""}
              onChange={(event) =>
                onChange({ minWords: nullableNumber(event.target.value) })
              }
            />
          </label>
          <label>
            đến
            <input
              type="number"
              min="1"
              value={filters.maxWords ?? ""}
              onChange={(event) =>
                onChange({ maxWords: nullableNumber(event.target.value) })
              }
            />
          </label>
        </div>
        <SelectFilter
          label="Xu hướng"
          value={filters.trend}
          onChange={(value) =>
            onChange({ trend: value as KeywordFilters["trend"] })
          }
          options={[
            ["all", "Tất cả"],
            ["growing", "Tăng > 5%"],
            ["stable", "Ổn định ±5%"],
            ["declining", "Giảm < -5%"],
          ]}
        />
        <SelectFilter
          label="SERP feature"
          value={filters.serpFeature}
          onChange={(value) => onChange({ serpFeature: value })}
          options={[
            ["all", "Tất cả"],
            ...serpFeatures.map((feature) => [feature, feature] as const),
          ]}
        />
      </section>
      <section>
        <h3>Sắp xếp</h3>
        <SelectFilter
          label="Chỉ số"
          value={filters.sortBy}
          onChange={(value) =>
            onChange({ sortBy: value as KeywordFilters["sortBy"] })
          }
          options={[
            ["relevance", "Độ liên quan"],
            ["volume", "Volume"],
            ["difficulty", "KD"],
            ["cpc", "CPC"],
            ["trend", "Xu hướng"],
            ["confidence", "Confidence"],
            ["updatedAt", "Độ mới"],
          ]}
        />
        <SelectFilter
          label="Thứ tự"
          value={filters.sortDirection}
          onChange={(value) =>
            onChange({
              sortDirection: value as KeywordFilters["sortDirection"],
            })
          }
          options={[
            ["desc", "Cao → thấp"],
            ["asc", "Thấp → cao"],
          ]}
        />
      </section>
    </div>
  );
}

function SelectFilter({
  label,
  value,
  options,
  onChange,
}: Readonly<{
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
}>) {
  return (
    <label className={styles.advancedSelect}>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
      <ChevronDown size={13} aria-hidden="true" />
    </label>
  );
}
