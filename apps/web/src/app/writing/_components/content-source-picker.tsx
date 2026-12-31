"use client"; // Multi-select picker modal for attaching saved ChatGPT Content Sources to an article.

import {
  ContentSourcePageSchema,
  ContentSourceSchema,
  type ContentSource,
  type ContentSourceSummary,
} from "@seo/shared";
import { useEffect, useState } from "react";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { Modal } from "../../_components/modal";
import { button, EmptyState, field, primary, Problem, Spinner } from "../../_components/ui";

type Props = {
  open: boolean;
  selectedIds: string[];
  onClose: () => void;
  onConfirm: (sources: ContentSource[]) => void;
};

export function ContentSourcePicker({ open, selectedIds, onClose, onConfirm }: Props) {
  const [items, setItems] = useState<ContentSourceSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [checkedIds, setCheckedIds] = useState<string[]>(selectedIds);

  useEffect(() => {
    if (!open) return;
    setCheckedIds(selectedIds);
  }, [open, selectedIds]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    const qs = new URLSearchParams({ limit: "50", offset: "0" });
    if (search.trim()) qs.set("q", search.trim());

    callBe(ContentSourcePageSchema, `content-sources?${qs.toString()}`)
      .then((res) => {
        if (!cancelled) {
          setItems(res.items);
          setError(null);
        }
      })
      .catch((cause) => {
        if (!cancelled) setError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, search]);

  if (!open) return null;

  function toggleId(id: string) {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : prev.length < 10 ? [...prev, id] : prev,
    );
  }

  async function handleConfirm() {
    if (checkedIds.length === 0) {
      onConfirm([]);
      onClose();
      return;
    }
    setConfirming(true);
    setError(null);
    try {
      const fullSources = await Promise.all(
        checkedIds.map((id) => callBe(ContentSourceSchema, `content-sources/${encodeURIComponent(id)}`)),
      );
      onConfirm(fullSources);
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setConfirming(false);
    }
  }

  return (
    <Modal
      title="Chọn nguồn dữ liệu ChatGPT đã lưu"
      description="Chọn 1 hoặc nhiều nguồn nghiên cứu để kết hợp làm đầu vào cho AI Writer (tối đa 10 nguồn)."
      onClose={onClose}
      wide
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <input
            type="search"
            className={`${field} max-w-sm`}
            placeholder="Tìm theo tiêu đề, nội dung, tag…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span className="text-xs text-muted">Đã chọn: {checkedIds.length}/10</span>
        </div>

        {error && <Problem message={error} />}

        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted">
            <Spinner /> Đang tải kho nguồn…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="Chưa có nguồn nào phù hợp"
            description="Hãy vào mục Nguồn ChatGPT để nhập hoặc đồng bộ dữ liệu trước."
          />
        ) : (
          <div className="flex max-h-[360px] flex-col gap-2 overflow-y-auto pr-1">
            {items.map((item) => {
              const checked = checkedIds.includes(item.id);
              return (
                <label
                  key={item.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                    checked ? "border-accent bg-accent/8" : "border-line hover:bg-raised/40"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleId(item.id)}
                    className="mt-1 h-4 w-4 accent-accent"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-text">{item.title}</span>
                      <span className="text-xs tabular-nums text-muted">
                        {item.wordCount.toLocaleString("vi-VN")} từ
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted">{item.excerpt}</p>
                  </div>
                </label>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button type="button" className={button} onClick={onClose} disabled={confirming}>
            Hủy
          </button>
          <button type="button" className={primary} onClick={() => void handleConfirm()} disabled={confirming}>
            {confirming ? "Đang nạp nội dung…" : `Sử dụng ${checkedIds.length} nguồn đã chọn`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
