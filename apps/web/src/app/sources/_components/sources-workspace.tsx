"use client"; // Main workspace for managing private ChatGPT Content Sources and the SEO Prompt Generator.

import {
  ContentSourcePageSchema,
  type ContentSourcePage,
  type ContentSourceType,
} from "@seo/shared";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { SlidingTabs } from "../../_components/sliding-tabs";
import { button, EmptyState, field, Pagination, primary, Problem, Shell, Spinner } from "../../_components/ui";
import { PromptGeneratorPanel } from "./prompt-generator-panel";
import { SourceDetailModal } from "./source-detail-modal";
import { SourceImportModal } from "./source-import-modal";

type WorkspaceTab = "sources" | "prompt";

const SOURCE_TYPE_LABEL: Record<ContentSourceType, string> = {
  chatgpt: "ChatGPT",
  manual: "Thủ công",
  "file-import": "Tải file",
  "browser-extension": "Extension",
  automation: "Automation",
};

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function SourcesWorkspace() {
  const [tab, setTab] = useState<WorkspaceTab>("sources");
  const [data, setData] = useState<ContentSourcePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [sourceType, setSourceType] = useState<"" | ContentSourceType>("");
  const [selectedTag, setSelectedTag] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [refreshTick, setRefreshTick] = useState(0);

  const [importOpen, setImportOpen] = useState(false);
  const [importPrefillTitle, setImportPrefillTitle] = useState("");
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);

  const triggerRefresh = useCallback(() => setRefreshTick((n) => n + 1), []);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearchQuery(searchInput);
      setPage(0);
    }, 260);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const qs = new URLSearchParams({
      limit: String(pageSize),
      offset: String(page * pageSize),
    });
    if (sourceType) qs.set("sourceType", sourceType);
    if (selectedTag) qs.set("tag", selectedTag);
    if (searchQuery.trim()) qs.set("q", searchQuery.trim());

    callBe(ContentSourcePageSchema, `content-sources?${qs.toString()}`)
      .then((res) => {
        if (!cancelled) {
          setData(res);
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
  }, [sourceType, selectedTag, searchQuery, page, pageSize, refreshTick]);

  const items = data?.items ?? [];

  return (
    <Shell
      title="Nguồn dữ liệu ChatGPT"
      description="Kho nội dung nghiên cứu riêng của tài khoản bạn — nhập thủ công, tải file hoặc đồng bộ từ Chrome Extension rồi đưa thẳng vào luồng viết bài."
      actions={
        <>
          <Link href="/writing/new?mode=chatgpt" className={button}>
            Viết bài từ nguồn ChatGPT →
          </Link>
          <button
            type="button"
            className={primary}
            onClick={() => {
              setImportPrefillTitle("");
              setImportOpen(true);
            }}
          >
            + Nhập nguồn mới
          </button>
        </>
      }
    >
      <SlidingTabs
        label="Chuyển mục Nguồn dữ liệu ChatGPT"
        value={tab}
        onChange={setTab}
        tabs={[
          {
            id: "sources",
            label: "Kho nguồn đã lưu",
            badge: data?.total ?? 0,
            badgeLabel: `${data?.total ?? 0} nguồn đã lưu`,
          },
          { id: "prompt", label: "Tạo Prompt cho ChatGPT" },
        ]}
      />

      {notice && (
        <p role="status" className="rounded-lg bg-ok/10 px-3 py-2 text-xs text-ok">
          {notice}
        </p>
      )}

      {tab === "prompt" ? (
        <PromptGeneratorPanel
          onOpenImportWithTitle={(prefill) => {
            setImportPrefillTitle(prefill);
            setImportOpen(true);
          }}
        />
      ) : (
        <section className="card flex flex-col gap-4" aria-label="Danh sách nguồn dữ liệu">
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="search"
              className={`${field} max-w-xs`}
              placeholder="Tìm tiêu đề, nội dung, tag…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <select
              className={`${field} field-auto`}
              aria-label="Lọc theo loại nguồn"
              value={sourceType}
              onChange={(e) => {
                setSourceType(e.target.value as "" | ContentSourceType);
                setPage(0);
              }}
            >
              <option value="">Tất cả loại nguồn</option>
              <option value="chatgpt">ChatGPT</option>
              <option value="browser-extension">Chrome Extension</option>
              <option value="file-import">Tải file</option>
              <option value="manual">Thủ công</option>
            </select>
            {data && data.allTags.length > 0 && (
              <select
                className={`${field} field-auto`}
                aria-label="Lọc theo tag"
                value={selectedTag}
                onChange={(e) => {
                  setSelectedTag(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">Tất cả tags</option>
                {data.allTags.map((t) => (
                  <option key={t} value={t}>
                    #{t}
                  </option>
                ))}
              </select>
            )}
          </div>

          {error && <Problem message={error} retry={triggerRefresh} />}

          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted">
              <Spinner /> Đang tải kho nguồn nghiên cứu…
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              title="Chưa có nguồn dữ liệu nào"
              description="Bấm '+ Nhập nguồn mới' để dán nội dung ChatGPT, tải file conversations.json hoặc đồng bộ qua Chrome Extension."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="table w-full">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap">Nguồn dữ liệu</th>
                    <th className="whitespace-nowrap">Phân loại</th>
                    <th className="whitespace-nowrap">Độ dài</th>
                    <th className="whitespace-nowrap">Cập nhật</th>
                    <th className="whitespace-nowrap text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="min-w-[280px] max-w-[440px] align-middle">
                        <div className="flex flex-col gap-0.5">
                          <button
                            type="button"
                            onClick={() => setActiveSourceId(item.id)}
                            className="line-clamp-1 w-fit max-w-full text-left font-semibold text-text hover:text-accent hover:underline"
                            title={item.title}
                          >
                            {item.title}
                          </button>
                          <p className="line-clamp-1 text-xs text-muted">{item.excerpt}</p>
                          {item.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {item.tags.slice(0, 4).map((tag) => (
                                <span key={tag} className="rounded bg-raised px-1.5 py-0.5 text-xs text-muted">
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="whitespace-nowrap align-middle">
                        <span className="inline-flex rounded bg-raised px-2 py-0.5 text-xs font-medium text-text">
                          {SOURCE_TYPE_LABEL[item.sourceType]}
                        </span>
                      </td>

                      <td className="whitespace-nowrap align-middle text-xs tabular-nums text-muted">
                        <div>{item.wordCount.toLocaleString("vi-VN")} từ</div>
                        {item.messageCount > 0 && <div>{item.messageCount} lượt Q&A</div>}
                      </td>

                      <td className="whitespace-nowrap align-middle text-xs tabular-nums text-muted">
                        {formatDate(item.updatedAt)}
                      </td>

                      <td className="whitespace-nowrap align-middle text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            className={`${button} btn-sm`}
                            onClick={() => setActiveSourceId(item.id)}
                          >
                            Xem / Sửa
                          </button>
                          <Link
                            href={`/writing/new?mode=chatgpt&sourceId=${encodeURIComponent(item.id)}`}
                            className={`${primary} btn-sm`}
                          >
                            Viết bài
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data && data.total > 0 && (
            <Pagination
              page={page}
              pageSize={pageSize}
              total={data.total}
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(0);
              }}
            />
          )}
        </section>
      )}

      <SourceImportModal
        open={importOpen}
        initialTitle={importPrefillTitle}
        onClose={() => setImportOpen(false)}
        onImported={(_id, title) => {
          setNotice(`Đã lưu nguồn "${title}" vào kho riêng của bạn.`);
          setTab("sources");
          triggerRefresh();
        }}
      />

      <SourceDetailModal
        sourceId={activeSourceId}
        onClose={() => setActiveSourceId(null)}
        onUpdated={() => {
          setNotice("Đã cập nhật nguồn dữ liệu.");
          triggerRefresh();
        }}
        onDeleted={() => {
          setNotice("Đã xóa nguồn dữ liệu.");
          triggerRefresh();
        }}
      />
    </Shell>
  );
}
