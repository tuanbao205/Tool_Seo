"use client";

import { ChevronDown } from "lucide-react";
import styles from "./keyword-research.module.css";

interface MetricRangeFilterProps {
  readonly label: string;
  readonly min: number | null;
  readonly max: number | null;
  readonly presets: readonly {
    readonly label: string;
    readonly min: number | null;
    readonly max: number | null;
  }[];
  readonly step?: number;
  readonly onChange: (min: number | null, max: number | null) => void;
}

function toNumber(value: string): number | null {
  return value === "" ? null : Number(value);
}

export function MetricRangeFilter({
  label,
  min,
  max,
  presets,
  step = 1,
  onChange,
}: MetricRangeFilterProps) {
  const active = min !== null || max !== null;
  return (
    <details className={styles.metricFilter} data-active={active}>
      <summary aria-label={`${label} filter`}>
        <span>{label}</span>
        <strong>{active ? `${min ?? 0}–${max ?? "∞"}` : "Bất kỳ"}</strong>
        <ChevronDown size={13} aria-hidden="true" />
      </summary>
      <div className={styles.rangeMenu}>
        <div className={styles.presetList}>
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              data-active={min === preset.min && max === preset.max}
              onClick={() => onChange(preset.min, preset.max)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <strong>Phạm vi tùy chỉnh</strong>
        <div className={styles.rangeGrid}>
          <label>
            Từ
            <input
              type="number"
              min="0"
              step={step}
              value={min ?? ""}
              onChange={(event) => onChange(toNumber(event.target.value), max)}
            />
          </label>
          <label>
            Đến
            <input
              type="number"
              min="0"
              step={step}
              value={max ?? ""}
              onChange={(event) => onChange(min, toNumber(event.target.value))}
            />
          </label>
        </div>
        <button
          type="button"
          className={styles.clearRange}
          onClick={() => onChange(null, null)}
        >
          Xóa phạm vi
        </button>
      </div>
    </details>
  );
}
