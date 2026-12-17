import {
  Bookmark,
  Download,
  LoaderCircle,
  Send,
  Settings2,
} from "lucide-react";
import styles from "./keyword-research.module.css";

export const KEYWORD_COLUMN_OPTIONS = [
  ["intent", "Intent"],
  ["volume", "Volume"],
  ["difficulty", "KD"],
  ["cpcUsd", "CPC"],
  ["trend", "Xu hướng"],
  ["serpFeatures", "SERP"],
  ["competitionIndex", "Cạnh tranh"],
  ["provenance", "Nguồn & độ mới"],
] as const;

interface ResearchResultActionsProps {
  readonly selectedCount: number;
  readonly isDispatching: boolean;
  readonly savedCount: number;
  readonly savedOnly: boolean;
  readonly visibleColumns: ReadonlySet<string>;
  readonly onDispatch: () => void;
  readonly onExport: () => void;
  readonly onToggleSavedOnly: () => void;
  readonly onToggleColumn: (id: string) => void;
}

export function ResearchResultActions(props: ResearchResultActionsProps) {
  return (
    <div className={styles.resultActions}>
      <button
        type="button"
        disabled={props.selectedCount === 0 || props.isDispatching}
        onClick={props.onDispatch}
      >
        {props.isDispatching ? (
          <LoaderCircle className={styles.spin} size={15} />
        ) : (
          <Send size={15} />
        )}{" "}
        Gửi {props.selectedCount || ""} từ khóa
      </button>
      <button
        type="button"
        data-active={props.savedOnly}
        onClick={props.onToggleSavedOnly}
      >
        <Bookmark size={15} /> Đã lưu {props.savedCount}
      </button>
      <button type="button" onClick={props.onExport}>
        <Download size={15} /> Export
      </button>
      <details className="relative">
        <summary
          className="flex h-9 list-none cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-2.5 text-slate-600 hover:bg-slate-50"
          aria-label="Quản lý cột"
        >
          <Settings2 size={16} />
        </summary>
        <div className="absolute right-0 z-20 mt-2 grid min-w-52 gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-xl">
          <strong className="text-xs text-slate-900">Cột hiển thị</strong>
          {KEYWORD_COLUMN_OPTIONS.map(([id, label]) => (
            <label
              key={id}
              className="flex items-center gap-2 text-xs text-slate-600"
            >
              <input
                type="checkbox"
                checked={props.visibleColumns.has(id)}
                onChange={() => props.onToggleColumn(id)}
              />
              {label}
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}
