"use client"; // Detail modal for viewing, editing, and deleting a saved Content Source.

import { ContentSourceSchema, countSourceWords, type ContentSource } from "@seo/shared";
import Link from "next/link";
import { useEffect, useState } from "react";
import { z } from "zod";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { Modal } from "../../_components/modal";
import { button, field, primary, Problem, Spinner } from "../../_components/ui";

const AnySchema = z.unknown();

type Props = {
  sourceId: string | null;
  onClose: () => void;
  onUpdated: () => void;
  onDeleted: () => void;
};

export function SourceDetailModal({ sourceId, onClose, onUpdated, onDeleted }: Props) {
  const [source, setSource] = useState<ContentSource | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!sourceId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    callBe(ContentSourceSchema, `content-sources/${encodeURIComponent(sourceId)}`)
      .then((res) => {
        if (cancelled) return;
        setSource(res);
        setTitle(res.title);
        setTagsText(res.tags.join(", "));
        setContent(res.content);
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
  }, [sourceId]);

  if (!sourceId) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!sourceId || !title.trim() || !content.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const tags = tagsText
        .split(/[,\n]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 15);
      const updated = await callBe(ContentSourceSchema, `content-sources/${encodeURIComponent(sourceId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: title.trim(), content: content.trim(), tags }),
      });
      setSource(updated);
      onUpdated();
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!sourceId || !source) return;
    if (!window.confirm(`Xóa nguồn "${source.title}"? Thao tác này không thể hoàn tác.`)) return;
    setDeleting(true);
    setError(null);
    try {
      await callBe(AnySchema, `content-sources/${encodeURIComponent(sourceId)}`, { method: "DELETE" });
      onDeleted();
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal title={source ? `Chi tiết nguồn: ${source.title}` : "Chi tiết nguồn dữ liệu"} onClose={onClose} wide>
      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted">
          <Spinner /> Đang tải nội dung nguồn…
        </div>
      ) : (
        <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-4">
          {error && <Problem message={error} />}

          {source && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-raised/40 px-3 py-2 text-xs text-muted">
              <span>
                Loại: <strong className="text-text">{source.sourceType}</strong> · {countSourceWords(content)} từ
                {source.messages?.length ? ` · ${source.messages.length} lượt Q&A` : ""}
              </span>
              <div className="flex items-center gap-3">
                {source.sourceUrl && (
                  <a
                    href={source.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-accent hover:underline"
                  >
                    Mở link nguồn ↗
                  </a>
                )}
                <Link
                  href={`/writing/new?mode=chatgpt&sourceId=${encodeURIComponent(source.id)}`}
                  className="font-medium text-accent hover:underline"
                >
                  Viết bài từ nguồn này →
                </Link>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-text">Tiêu đề</span>
              <input
                type="text"
                className={field}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-text">Tags</span>
              <input
                type="text"
                className={field}
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="tag1, tag2"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Nội dung (có thể chỉnh sửa trước khi đưa vào AI Writer)</span>
            <textarea
              rows={12}
              className={`${field} font-mono text-xs`}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              className={`${button} text-danger`}
              disabled={deleting || saving}
              onClick={() => void handleDelete()}
            >
              {deleting ? "Đang xóa…" : "Xóa nguồn"}
            </button>
            <div className="flex items-center gap-2">
              <button type="button" className={button} onClick={onClose} disabled={saving}>
                Đóng
              </button>
              <button type="submit" className={primary} disabled={saving || !title.trim() || !content.trim()}>
                {saving ? "Đang lưu…" : "Lưu thay đổi"}
              </button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
}
