"use client"; // link suggestions the user accepts or drops one by one, and the links already chosen

import {
  ArticleRelinkSiteResultSchema,
  LinkSuggestionsSchema,
  WpSiteSchema,
  type DraftDoc,
  type DraftLink,
  type LinkSuggestion,
} from "@seo/shared";
import { useState } from "react";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { jsonBody, useList } from "@/lib/hooks/use-load";
import { findMismatchedInternalLinks, siteHostOf, WP_ROLE_LABEL } from "@/lib/domain/wp-sites";
import { button, field, primary, Problem, TaskLoading } from "../../../../_components/ui";
import { acceptSuggestion, freshSuggestions, isStale, removeLink, textsOf } from "../../_utils/draft/links";

const WpSitesList = WpSiteSchema.array();

type Props = {
  base: string;
  doc: DraftDoc;
  /** Current draft version: suggestions stored by the writer count only when they were made for it. */
  draftVersionId: number | null;
  /** Saves the text first so the server reads the same article the user sees. */
  flush: () => Promise<boolean>;
  busy: boolean;
  saveLinks: (links: DraftLink[]) => Promise<void>;
  targetSiteId?: string | null;
  targetSiteUrl?: string | null;
  onRelinked?: (notice: string) => Promise<void> | void;
};

const KIND = { internal: "Nội bộ", external: "Link ngoài" } as const;
const GENERIC_REASON = "Tên trang đích xuất hiện trong câu phù hợp với mục này.";

export function LinkPanel({
  base,
  doc,
  draftVersionId,
  flush,
  busy,
  saveLinks,
  targetSiteId,
  targetSiteUrl,
  onRelinked,
}: Props) {
  const [suggestions, setSuggestions] = useState<LinkSuggestion[]>(() => freshSuggestions(doc, draftVersionId));
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [relinking, setRelinking] = useState(false);
  const [pickedSiteId, setPickedSiteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wpSites = useList(WpSitesList, onRelinked ? "wordpress/sites" : null);
  const sites = wpSites.data ?? [];
  const resolvedSiteId =
    pickedSiteId !== null
      ? pickedSiteId
      : (targetSiteId ?? sites.find((s) => s.role === "main")?.id ?? "");
  const activeSite = sites.find((s) => s.id === resolvedSiteId) ?? null;
  const expectedUrl = activeSite?.siteUrl ?? targetSiteUrl ?? null;
  const mismatch = findMismatchedInternalLinks(doc.links, expectedUrl);
  const siteChanged =
    pickedSiteId !== null &&
    (activeSite?.id ?? null) !== (targetSiteId ?? null) &&
    siteHostOf(activeSite?.siteUrl) !== siteHostOf(targetSiteUrl);
  const texts = textsOf(doc);
  const where = (index: number) => (index === -1 ? "Mở bài" : (doc.draft.sections[index]?.heading ?? `Mục ${index + 1}`));

  async function relinkToSite() {
    if (!onRelinked) return;
    setError(null);
    setNote("");
    setRelinking(true);
    try {
      if (!(await flush())) throw new Error("Chưa lưu được bài, hãy thử lại");
      const res = await callBe(
        ArticleRelinkSiteResultSchema,
        `${base}/relink-site`,
        jsonBody("POST", {
          targetSiteId: activeSite?.id ?? null,
          targetSiteUrl: activeSite?.siteUrl ?? null,
        }),
      );
      setPickedSiteId(null);
      setSuggestions([]);
      const msg = [
        activeSite ? `Đã cập nhật link theo ${activeSite.name}:` : "Đã cập nhật link theo website mới:",
        res.removedCount > 0 ? `gỡ ${res.removedCount} link cũ,` : "",
        `gắn ${res.addedCount} link nội bộ mới.`,
        res.note || "",
      ]
        .filter(Boolean)
        .join(" ");
      setNote(msg);
      await onRelinked(msg);
    } catch (cause) {
      setError(errorMessage(cause) || "Không cập nhật được link theo website mới.");
    } finally {
      setRelinking(false);
    }
  }

  function jumpToAnchor(sectionIndex: number, anchor: string) {
    const container = document.getElementById(`part-${sectionIndex}`);
    if (!container) return;
    container.scrollIntoView({ behavior: "smooth", block: "center" });
    const textarea = container.querySelector("textarea");
    if (!textarea) return;
    const pos = textarea.value.indexOf(anchor);
    window.setTimeout(() => {
      textarea.focus({ preventScroll: true });
      if (pos >= 0) textarea.setSelectionRange(pos, pos + anchor.length);
    }, 250);
  }

  async function suggest() {
    setError(null);
    setNote("");
    setLoading(true);
    try {
      if (!(await flush())) throw new Error("Chưa lưu được bài, hãy thử lại");
      const got = await callBe(LinkSuggestionsSchema, `${base}/draft/links/suggest`, jsonBody("POST", {}));
      setSuggestions(got.suggestions);
      setNote(got.note || (got.suggestions.length === 0 ? "Không tìm thấy gợi ý link mới phù hợp." : ""));
    } catch (cause) {
      setError(errorMessage(cause) || "Không gợi ý được link, hãy thử lại.");
    } finally {
      setLoading(false);
    }
  }

  async function change(next: DraftLink[], done?: () => void) {
    setError(null);
    try {
      await saveLinks(next);
      done?.();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  function acceptAll() {
    const next = suggestions.reduce((acc, s) => acceptSuggestion(acc, s), doc.links);
    void change(next, () => setSuggestions([]));
  }

  return (
    <section id="part-links" className="card flex scroll-mt-4 flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold">Link trong bài</h2>
          {doc.links.length > 0 && (
            <span className="rounded-full bg-raised px-2 py-0.5 text-xs font-medium text-muted">
              {doc.links.length} đã gắn
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {suggestions.length >= 2 && (
            <button type="button" className={`${primary} !px-3 !py-1.5 text-xs`} disabled={busy || loading} onClick={acceptAll}>
              Nhận tất cả ({suggestions.length})
            </button>
          )}
          <button type="button" className={`${suggestions.length ? button : primary} !px-3 !py-1.5 text-xs`} disabled={busy || loading} onClick={suggest}>
            {loading && <span className="spinner" aria-hidden="true" />}
            Gợi ý link
          </button>
        </div>
      </div>
      {onRelinked && sites.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-raised/40 px-2.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted">Website lấy link nội bộ:</span>
            <select
              aria-label="Website lấy link nội bộ"
              className={`${field} !w-auto !py-1 text-xs`}
              disabled={busy || loading || relinking}
              value={resolvedSiteId}
              onChange={(e) => setPickedSiteId(e.target.value)}
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({WP_ROLE_LABEL[s.role]})
                </option>
              ))}
            </select>
          </div>
          {(siteChanged || mismatch.mismatched.length > 0) && (
            <button
              type="button"
              className={`${primary} !min-h-0 !px-2.5 !py-1 text-xs`}
              disabled={busy || loading || relinking}
              onClick={() => void relinkToSite()}
            >
              {relinking ? "Đang cập nhật link…" : "Cập nhật lại link theo web mới"}
            </button>
          )}
        </div>
      )}
      {onRelinked && mismatch.mismatched.length > 0 && (
        <p className="rounded-lg border border-warn/30 bg-warn/8 px-2.5 py-1.5 text-xs text-warn">
          Lệch tên miền: đang có {mismatch.mismatched.length} link nội bộ trỏ sang {mismatch.foreignHosts.join(", ")}. Bấm &ldquo;Cập nhật lại link theo web mới&rdquo; để thay sang đúng tên miền đích.
        </p>
      )}
      {error && <Problem message={error} />}
      {note && <p className="text-xs text-muted">{note}</p>}
      {loading && <TaskLoading label="Đang tìm gợi ý liên kết…" detail="Bạn có thể xem từng gợi ý rồi chọn nhận hoặc bỏ." />}
      {suggestions.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {suggestions.map((s) => {
            const extraReason = s.reason && s.reason.trim() !== GENERIC_REASON ? s.reason.trim() : "";
            return (
              <li key={s.url} className="flex items-center justify-between gap-2.5 rounded-lg border border-line bg-raised/20 px-2.5 py-2 text-xs">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 leading-snug">
                    <span className="badge !py-0 !text-xs">{KIND[s.kind]}</span>
                    <button
                      type="button"
                      onClick={() => jumpToAnchor(s.sectionIndex, s.anchor)}
                      title={`Bấm để nhảy tới chữ “${s.anchor}” trong ${where(s.sectionIndex)}`}
                      className="cursor-pointer rounded bg-accent/8 px-1.5 py-0.5 font-semibold text-accent transition-colors hover:bg-accent/8 hover:underline "
                    >
                      {s.anchor}
                    </button>
                    <span className="text-muted">→</span>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-text hover:text-accent hover:underline"
                      title={s.url}
                    >
                      {s.title}
                    </a>
                  </div>
                  <p className="truncate text-xs text-muted" title={`Tại mục: ${where(s.sectionIndex)}${extraReason ? ` · ${extraReason}` : ""}`}>
                    Tại mục: <span className="text-text/80">{where(s.sectionIndex)}</span>
                    {extraReason && <> · {extraReason}</>}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    className={`${primary} !min-h-0 !px-2.5 !py-1 text-xs`}
                    disabled={busy}
                    onClick={() => change(acceptSuggestion(doc.links, s), () => setSuggestions((all) => all.filter((x) => x !== s)))}
                  >
                    Nhận
                  </button>
                  <button
                    type="button"
                    className={`${button} !min-h-0 !px-2.5 !py-1 text-xs`}
                    onClick={() => setSuggestions((all) => all.filter((x) => x !== s))}
                  >
                    Bỏ
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {doc.links.length === 0 ? (
        <p className="text-xs text-muted">Chưa gắn link nào — link đã nhận sẽ tự chèn vào HTML khi xuất bài.</p>
      ) : (
        <ul className="flex flex-col gap-1.5 text-xs">
          {doc.links.map((l, i) => (
            <li key={`${l.url}-${i}`} className="flex items-center justify-between gap-2 rounded-lg border border-line px-2.5 py-1.5">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-1.5 leading-snug">
                  <span className="badge !py-0 !text-xs">{KIND[l.kind]}</span>
                  <button
                    type="button"
                    onClick={() => jumpToAnchor(l.sectionIndex, l.anchor)}
                    title={`Bấm để nhảy tới chữ “${l.anchor}” trong ${where(l.sectionIndex)}`}
                    className="cursor-pointer rounded bg-accent/8 px-1.5 py-0.5 font-semibold text-accent transition-colors hover:bg-accent/8 hover:underline "
                  >
                    {l.anchor}
                  </button>
                  <span className="text-muted">→</span>
                  <a href={l.url} target="_blank" rel="noreferrer" className="truncate text-accent hover:underline" title={l.url}>
                    {l.url}
                  </a>
                </div>
                <span className="truncate text-xs text-muted">Tại mục: {where(l.sectionIndex)}</span>
                {isStale(l, texts) && <span className="text-xs text-danger">Chữ này đã bị sửa, link sẽ không được xuất.</span>}
              </div>
              <button type="button" className={`${button} !min-h-0 shrink-0 !px-2.5 !py-1 text-xs`} disabled={busy} onClick={() => change(removeLink(doc.links, i))}>
                Xóa
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
