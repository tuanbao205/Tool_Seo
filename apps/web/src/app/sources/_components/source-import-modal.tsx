"use client"; // Modal for importing ChatGPT conversations via Manual Paste or File Upload (.md, .txt, conversations.json).

import {
  countSourceWords,
  ImportContentSourceResponseSchema,
  parseChatGptExportJson,
  suggestSourceTitle,
  type ContentSourceMessage,
  type ContentSourceType,
  type ParsedChatGptConversation,
} from "@seo/shared";
import { useState } from "react";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { Modal } from "../../_components/modal";
import { SlidingTabs } from "../../_components/sliding-tabs";
import { button, field, primary, Problem } from "../../_components/ui";

type Props = {
  open: boolean;
  initialTitle?: string;
  onClose: () => void;
  onImported: (sourceId: string, title: string) => void;
};

type ImportTab = "paste" | "file";

function parseTagList(raw: string): string[] {
  return raw
    .split(/[,\n]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 15);
}

export function SourceImportModal({ open, initialTitle = "", onClose, onImported }: Props) {
  const [tab, setTab] = useState<ImportTab>("paste");
  const [title, setTitle] = useState(initialTitle);
  const [sourceType, setSourceType] = useState<ContentSourceType>("chatgpt");
  const [sourceUrl, setSourceUrl] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [content, setContent] = useState("");
  const [messages, setMessages] = useState<ContentSourceMessage[] | undefined>(undefined);

  // Parsed official ChatGPT export conversations for client-side selection
  const [conversations, setConversations] = useState<ParsedChatGptConversation[]>([]);
  const [selectedConvId, setSelectedConvId] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicateConflict, setDuplicateConflict] = useState(false);

  if (!open) return null;

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileError(null);
    setError(null);
    setDuplicateConflict(false);

    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".json")) {
        const parsed = parseChatGptExportJson(text);
        if (parsed.length === 0) {
          setFileError("Không tìm thấy hội thoại nào có nội dung trong file JSON này.");
          return;
        }
        setConversations(parsed);
        const first = parsed[0];
        setSelectedConvId(first.id);
        setTitle(first.title);
        setContent(first.markdown);
        setMessages(first.messages);
        setSourceType("file-import");
      } else {
        setConversations([]);
        setSelectedConvId("");
        setMessages(undefined);
        setContent(text.trim());
        setTitle(suggestSourceTitle(text, file.name.replace(/\.(md|txt)$/i, "")));
        setSourceType("file-import");
      }
    } catch (cause) {
      setFileError(errorMessage(cause));
    }
  }

  function handleSelectConversation(convId: string) {
    setSelectedConvId(convId);
    const chosen = conversations.find((c) => c.id === convId);
    if (!chosen) return;
    setTitle(chosen.title);
    setContent(chosen.markdown);
    setMessages(chosen.messages);
    setDuplicateConflict(false);
  }

  async function submitImport(allowDuplicate: boolean) {
    const cleanContent = content.trim();
    if (!cleanContent) {
      setError("Hãy dán nội dung hoặc chọn file trước khi lưu.");
      return;
    }
    const finalTitle = title.trim() || suggestSourceTitle(cleanContent);
    setSaving(true);
    setError(null);
    setDuplicateConflict(false);

    try {
      const res = await callBe(ImportContentSourceResponseSchema, "content-sources/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: finalTitle,
          sourceType,
          sourceUrl: sourceUrl.trim() || null,
          content: cleanContent,
          contentFormat: "markdown",
          messages,
          tags: parseTagList(tagsText),
          allowDuplicate,
        }),
      });
      onImported(res.item.id, res.item.title);
      onClose();
    } catch (cause) {
      const msg = errorMessage(cause);
      if (msg.includes("đã tồn tại")) {
        setDuplicateConflict(true);
      }
      setError(msg);
    } finally {
      setSaving(false);
    }
  }

  const wordCount = countSourceWords(content);

  return (
    <Modal
      title="Nhập nguồn dữ liệu nghiên cứu"
      description="Dán phản hồi từ ChatGPT hoặc tải file .md, .txt, conversations.json (xuất từ ChatGPT)."
      onClose={onClose}
      wide
    >
      <div className="flex flex-col gap-4">
        <SlidingTabs
          label="Cách nhập nguồn dữ liệu"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "paste", label: "Dán nội dung thủ công" },
            { id: "file", label: "Tải file (.md / .txt / JSON)" },
          ]}
        />

        {tab === "file" && (
          <div className="flex flex-col gap-3 rounded-xl border border-line bg-raised/40 p-3.5">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-text">Chọn file từ máy tính</span>
              <input
                type="file"
                accept=".md,.txt,.json,text/markdown,text/plain,application/json"
                onChange={(e) => void handleFileChange(e)}
                className="text-xs text-muted file:mr-3 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-text hover:file:bg-raised"
              />
            </label>
            {fileError && <Problem message={fileError} />}

            {conversations.length > 0 && (
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium text-text">
                  Chọn cuộc hội thoại từ conversations.json ({conversations.length} hội thoại)
                </span>
                <select
                  className={field}
                  value={selectedConvId}
                  onChange={(e) => handleSelectConversation(e.target.value)}
                >
                  {conversations.map((conv) => (
                    <option key={conv.id} value={conv.id}>
                      {conv.title} ({conv.messages.length} lượt · {conv.wordCount} từ)
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-medium text-text">Tiêu đề nguồn</span>
            <input
              type="text"
              className={field}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Nghiên cứu băng dính đóng hàng cho shop online"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Loại nguồn</span>
            <select
              className={field}
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as ContentSourceType)}
            >
              <option value="chatgpt">ChatGPT</option>
              <option value="manual">Nhập thủ công</option>
              <option value="file-import">Tải file</option>
            </select>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Tags (ngăn cách bằng dấu phẩy)</span>
            <input
              type="text"
              className={field}
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="bang-dinh, gia-si, nghien-cuu"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Link nguồn (không bắt buộc)</span>
            <input
              type="url"
              className={field}
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://chatgpt.com/c/..."
            />
          </label>
        </div>

        <label className="flex flex-col gap-1 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium text-text">Nội dung (Markdown / Plain text)</span>
            <span className="text-xs tabular-nums text-muted">
              {wordCount} từ · {content.length.toLocaleString("vi-VN")}/100.000 ký tự
            </span>
          </div>
          <textarea
            rows={10}
            className={`${field} font-mono text-xs`}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              setDuplicateConflict(false);
            }}
            placeholder="Dán phản hồi ChatGPT hoặc ghi chú nghiên cứu vào đây (giữ nguyên Heading, bảng, danh sách, code block)…"
          />
        </label>

        {error && <Problem message={error} />}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button type="button" className={button} onClick={onClose} disabled={saving}>
            Hủy
          </button>
          {duplicateConflict && (
            <button
              type="button"
              className={button}
              disabled={saving}
              onClick={() => void submitImport(true)}
            >
              Vẫn lưu bản sao mới
            </button>
          )}
          <button
            type="button"
            className={primary}
            disabled={saving || !content.trim()}
            onClick={() => void submitImport(false)}
          >
            {saving ? "Đang lưu…" : "Lưu vào kho nguồn"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
