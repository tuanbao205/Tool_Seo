"use client";

import { useMemo } from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  Bookmark,
  CircleHelp,
  Image,
  MapPin,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import type { KeywordRecord } from "@hupuna/contracts";
import styles from "./keyword-research.module.css";

const intentLabel: Record<KeywordRecord["intent"], string> = {
  informational: "I",
  commercial: "C",
  transactional: "T",
  navigational: "N",
  local: "L",
};

function FeatureIcons({ features }: Readonly<{ features: readonly string[] }>) {
  return (
    <span className={styles.serpIcons} title={features.join(", ")}>
      {features.slice(0, 3).map((feature) => {
        const Icon =
          feature === "Images"
            ? Image
            : feature === "Shopping"
              ? ShoppingBag
              : feature === "Local pack"
                ? MapPin
                : feature === "People also ask"
                  ? CircleHelp
                  : Sparkles;
        return <Icon key={feature} size={14} aria-label={feature} />;
      })}
      {features.length === 0 ? <span>—</span> : null}
    </span>
  );
}

interface KeywordTableProps {
  readonly records: readonly KeywordRecord[];
  readonly selected: ReadonlySet<string>;
  readonly onToggle: (id: string) => void;
  readonly onToggleAll: () => void;
  readonly saved: ReadonlySet<string>;
  readonly onBookmark: (id: string) => void;
  readonly visibleColumns: ReadonlySet<string>;
}

const columnHelper = createColumnHelper<KeywordRecord>();

export function KeywordTable({
  records,
  selected,
  onToggle,
  onToggleAll,
  saved,
  onBookmark,
  visibleColumns,
}: KeywordTableProps) {
  const allSelected =
    records.length > 0 && records.every((record) => selected.has(record.id));
  const tableData = useMemo(() => [...records], [records]);
  const columns = useMemo(
    () => [
      columnHelper.display({
        id: "select",
        header: () => (
          <input
            type="checkbox"
            checked={allSelected}
            onChange={onToggleAll}
            aria-label="Chọn tất cả từ khóa"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={selected.has(row.original.id)}
            onChange={() => onToggle(row.original.id)}
            aria-label={`Chọn ${row.original.keyword}`}
          />
        ),
      }),
      columnHelper.accessor("keyword", {
        header: "Từ khóa",
        cell: ({ row, getValue }) => (
          <>
            <button
              type="button"
              className={styles.bookmark}
              aria-label={`${saved.has(row.original.id) ? "Bỏ lưu" : "Lưu"} ${getValue()}`}
              onClick={() => onBookmark(row.original.id)}
            >
              <Bookmark
                size={14}
                fill={saved.has(row.original.id) ? "currentColor" : "none"}
              />
            </button>
            <strong>{getValue()}</strong>
          </>
        ),
      }),
      columnHelper.accessor("intent", {
        header: "Intent",
        cell: ({ getValue }) => (
          <span
            className={styles.intentBadge}
            data-intent={getValue()}
            title={getValue()}
          >
            {intentLabel[getValue()]}
          </span>
        ),
      }),
      columnHelper.accessor("volume", {
        header: "Volume",
        cell: ({ row, getValue }) => (
          <>
            <strong>{getValue()?.toLocaleString("vi-VN") ?? "—"}</strong>
            <small>{row.original.metricType}</small>
          </>
        ),
      }),
      columnHelper.accessor("difficulty", {
        header: "KD",
        cell: ({ getValue }) => {
          const value = getValue();
          const level =
            value === null
              ? "none"
              : value < 30
                ? "easy"
                : value < 50
                  ? "medium"
                  : "hard";
          return (
            <span className={styles.kd} data-level={level}>
              {value ?? "—"}
            </span>
          );
        },
      }),
      columnHelper.accessor("cpcUsd", {
        header: "CPC",
        cell: ({ getValue }) =>
          getValue() === null ? "—" : `$${getValue()?.toFixed(2)}`,
      }),
      columnHelper.accessor("competitionIndex", {
        header: "Cạnh tranh",
        cell: ({ getValue }) => {
          const value = getValue();
          return value === null || value === undefined ? "—" : `${value}%`;
        },
      }),
      columnHelper.accessor("trend", {
        header: "Xu hướng",
        cell: ({ getValue }) =>
          getValue() === null
            ? "—"
            : `${(getValue() ?? 0) > 0 ? "+" : ""}${getValue()}%`,
      }),
      columnHelper.accessor("serpFeatures", {
        header: "SERP",
        cell: ({ getValue }) => <FeatureIcons features={getValue()} />,
      }),
      columnHelper.display({
        id: "provenance",
        header: "Nguồn & độ mới",
        cell: ({ row }) => (
          <span className={styles.source}>
            <strong>{row.original.source}</strong>
            <small>
              {Math.round(row.original.confidence * 100)}% confidence ·{" "}
              {new Date(row.original.updatedAt).toLocaleDateString("vi-VN")}
            </small>
          </span>
        ),
      }),
    ],
    [allSelected, onBookmark, onToggle, onToggleAll, saved, selected],
  );
  // TanStack Table v8 trả về hàm động; React Compiler chủ động bỏ qua memo hóa tại đây.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: tableData,
    columns,
    state: {
      columnVisibility: Object.fromEntries(
        KEYWORD_COLUMN_IDS.map((id) => [id, visibleColumns.has(id)]),
      ),
    },
    getCoreRowModel: getCoreRowModel(),
  });

  if (records.length === 0)
    return (
      <div className={styles.emptyState}>
        <Sparkles size={24} />
        <strong>Không có từ khóa phù hợp</strong>
        <p>Hãy bỏ bớt bộ lọc hoặc chọn nhóm khác.</p>
      </div>
    );

  return (
    <div className={styles.tableWrap}>
      <table className={styles.keywordTable}>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th key={header.id}>
                  {header.isPlaceholder
                    ? null
                    : flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} data-selected={selected.has(row.original.id)}>
              {row.getVisibleCells().map((cell) => (
                <td
                  key={cell.id}
                  data-trend={
                    cell.column.id === "trend"
                      ? (row.original.trend ?? 0) >= 0
                        ? "up"
                        : "down"
                      : undefined
                  }
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const KEYWORD_COLUMN_IDS = [
  "intent",
  "volume",
  "difficulty",
  "cpcUsd",
  "competitionIndex",
  "trend",
  "serpFeatures",
  "provenance",
] as const;
