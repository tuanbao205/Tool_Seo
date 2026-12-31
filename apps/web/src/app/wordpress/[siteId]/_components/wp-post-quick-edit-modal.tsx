"use client"; // Quick-edit modal for updating a WordPress post and its Rank Math SEO fields directly.

import type { WpPostStatus } from "@seo/shared";
import { useEffect, useState } from "react";
import type { WebsiteLogin } from "@/app/writing/[id]/_utils/publish/website-login";
import { errorMessage } from "@/lib/api/be-client";
import {
  fetchWpPostDetail,
  listWpSiteCategories,
  updateWpPostQuick,
  type WpCategoryOption,
  type WpLivePost,
} from "@/lib/domain/wp-posts";
import { Modal } from "../../../_components/modal";
import { button, field, primary, Problem, Spinner } from "../../../_components/ui";
import { SeoScoreBadge } from "./seo-score-badge";

type Props = {
  open: boolean;
  login: WebsiteLogin | null;
  wpPostId: number | null;
  initialPost?: WpLivePost | null;
  forceDraft?: boolean | null;
  onClose: () => void;
  onSaved: (updated: WpLivePost) => void;
};

const EDITABLE_STATUSES: Array<{ value: Exclude<WpPostStatus, "deleted">; label: string }> = [
  { value: "draft", label: "Bản nháp" },
  { value: "pending", label: "Chờ duyệt" },
  { value: "publish", label: "Đã xuất bản" },
  { value: "private", label: "Riêng tư" },
];

export function WpPostQuickEditModal({
  open,
  login,
  wpPostId,
  initialPost,
  forceDraft,
  onClose,
  onSaved,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [post, setPost] = useState<WpLivePost | null>(null);
  const [categories, setCategories] = useState<WpCategoryOption[]>([]);

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [status, setStatus] = useState<Exclude<WpPostStatus, "deleted">>("draft");
  const [categoryId, setCategoryId] = useState<number>(0);
  const [rmTitle, setRmTitle] = useState("");
  const [rmDesc, setRmDesc] = useState("");
  const [rmKeyword, setRmKeyword] = useState("");

  function hydrateForm(src: WpLivePost) {
    setPost(src);
    setTitle(src.title);
    setSlug(src.slug);
    setStatus(src.status === "deleted" ? "draft" : src.status);
    setCategoryId(src.categories[0] ?? 0);
    setRmTitle(src.rankMathTitle);
    setRmDesc(src.rankMathDescription);
    setRmKeyword(src.rankMathFocusKeyword);
  }

  const loginSiteUrl = login?.siteUrl ?? "";
  const loginUser = login?.user ?? "";
  const loginPassword = login?.password ?? "";

  useEffect(() => {
    if (!open || !loginSiteUrl || !loginUser || !loginPassword || !wpPostId) return;
    const activeLogin = { siteUrl: loginSiteUrl, user: loginUser, password: loginPassword };
    let cancelled = false;
    setError(null);
    if (initialPost && initialPost.id === wpPostId) {
      hydrateForm(initialPost);
    } else {
      setLoading(true);
    }

    Promise.all([
      fetchWpPostDetail(activeLogin, wpPostId),
      listWpSiteCategories(activeLogin).catch(() => [] as WpCategoryOption[]),
    ])
      .then(([detail, cats]) => {
        if (cancelled) return;
        hydrateForm(detail);
        setCategories(cats);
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
  }, [open, loginSiteUrl, loginUser, loginPassword, wpPostId, initialPost]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!login || !wpPostId || !title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateWpPostQuick(login, wpPostId, {
        title,
        slug,
        status,
        categories: categoryId > 0 ? [categoryId] : undefined,
        rankMathTitle: rmTitle,
        rankMathDescription: rmDesc,
        rankMathFocusKeyword: rmKeyword,
      });
      onSaved(updated);
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <Modal
      title={wpPostId ? `Sửa nhanh bài WP #${wpPostId}` : "Sửa nhanh bài WordPress"}
      onClose={onClose}
      wide
    >
      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted">
          <Spinner /> Đang tải dữ liệu bài viết từ WordPress…
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
          {error && <Problem message={error} />}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-raised/40 px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-muted">Điểm Rank Math trên WP:</span>
              <SeoScoreBadge
                score={post?.rankMathScore}
                needsBridgeUpgrade={post ? !post.hasScoreMetaField : false}
              />
            </div>
            {post?.editUrl && (
              <a
                href={post.editUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-accent hover:underline"
              >
                Mở sửa đầy đủ trong WP Admin ↗
              </a>
            )}
          </div>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Tiêu đề bài viết (H1 / Post Title)</span>
            <input
              type="text"
              className={field}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-text">Đường dẫn (Slug)</span>
              <input
                type="text"
                className={field}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
              />
            </label>

            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-text">Trạng thái trên WP</span>
              <select
                className={field}
                value={status}
                onChange={(e) => setStatus(e.target.value as Exclude<WpPostStatus, "deleted">)}
              >
                {EDITABLE_STATUSES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-text">Chuyên mục</span>
              <select
                className={field}
                value={categoryId}
                onChange={(e) => setCategoryId(Number(e.target.value))}
              >
                <option value={0}>Giữ nguyên hiện tại</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {forceDraft && status === "publish" && (
            <p className="rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">
              Lưu ý: Website này đang bật chế độ &ldquo;Ép Bản nháp&rdquo; trong cài đặt Bridge — nếu muốn xuất bản ngay, hãy mở WP Admin hoặc tắt tùy chọn Ép Bản nháp.
            </p>
          )}

          <div className="flex flex-col gap-3 rounded-xl border border-line p-3.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">
              Rank Math SEO
            </span>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium text-text">Focus Keyword</span>
                <input
                  type="text"
                  className={field}
                  value={rmKeyword}
                  onChange={(e) => setRmKeyword(e.target.value)}
                  placeholder="Từ khóa chính Rank Math"
                />
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-text">Title SEO</span>
                  <span className="text-xs tabular-nums text-muted">{rmTitle.length} ký tự</span>
                </div>
                <input
                  type="text"
                  className={field}
                  value={rmTitle}
                  onChange={(e) => setRmTitle(e.target.value)}
                  placeholder="Tiêu đề hiển thị trên Google"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium text-text">Meta Description</span>
                <span className="text-xs tabular-nums text-muted">{rmDesc.length} ký tự</span>
              </div>
              <textarea
                rows={3}
                className={field}
                value={rmDesc}
                onChange={(e) => setRmDesc(e.target.value)}
                placeholder="Mô tả SEO hiển thị trên Google (140–160 ký tự)"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button type="button" className={button} onClick={onClose} disabled={saving}>
              Hủy
            </button>
            <button type="submit" className={primary} disabled={saving || !title.trim()}>
              {saving ? "Đang lưu lên WP…" : "Lưu thay đổi lên WP"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
