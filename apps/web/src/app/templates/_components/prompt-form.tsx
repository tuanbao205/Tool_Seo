"use client";

import { useState } from "react";
import type { PromptTemplate } from "@/lib/domain/templates";
import { Modal } from "../../_components/modal";
import { field } from "../../_components/ui";
import { SaveButtons, useSaveTemplate } from "./save-template";

export function PromptForm({
  prompt,
  onDone,
  onClose,
}: {
  prompt: PromptTemplate | null;
  onDone: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState({
    name: prompt?.name ?? "",
    pageType: prompt?.pageType ?? ("all" as PromptTemplate["pageType"]),
    mode: prompt?.mode ?? ("blend" as PromptTemplate["mode"]),
    description: prompt?.description ?? "",
    body: prompt?.body ?? "",
  });
  const { saving, error, save } = useSaveTemplate("prompts", onDone);

  return (
    <Modal
      wide
      title={prompt ? `Prompt: ${prompt.name}` : "Thêm Prompt viết bài mẫu"}
      description="Lưu bộ chỉ dẫn viết bài để cả đội ngũ chọn nhanh khi viết từ dàn ý có sẵn."
      onClose={onClose}
    >
      <form
        className="mt-4 flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save({ ...draft, ...(prompt && { id: prompt.id }) });
        }}
      >
        <label className="flex flex-col gap-1 text-sm font-medium">
          Tên Prompt mẫu
          <input
            className={field}
            value={draft.name}
            maxLength={80}
            required
            placeholder="VD: Blog vệ tinh tư vấn kỹ thuật"
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Phù hợp loại trang
            <select
              className={field}
              value={draft.pageType}
              onChange={(event) => setDraft({ ...draft, pageType: event.target.value as PromptTemplate["pageType"] })}
            >
              <option value="all">Mọi loại bài</option>
              <option value="blog">Bài kiến thức (Blog)</option>
              <option value="product">Trang bán hàng (Sản phẩm)</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Mức độ ưu tiên mặc định
            <select
              className={field}
              value={draft.mode}
              onChange={(event) => setDraft({ ...draft, mode: event.target.value as PromptTemplate["mode"] })}
            >
              <option value="blend">Kết hợp chuẩn Hupuna (khuyên dùng)</option>
              <option value="strict">Bám sát tối đa Prompt riêng</option>
            </select>
          </label>
        </div>

        <label className="flex flex-col gap-1 text-sm font-medium">
          Mô tả ngắn (không bắt buộc)
          <input
            className={field}
            value={draft.description}
            maxLength={240}
            placeholder="VD: Dùng cho bài vệ tinh 1.200 từ, ưu tiên ví dụ đóng hàng thực tế"
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm font-medium">
          Nội dung Prompt chỉ dẫn viết
          <textarea
            className={field}
            rows={10}
            value={draft.body}
            minLength={10}
            maxLength={8000}
            required
            placeholder={"- Giọng văn, góc nhìn người viết…\n- Cách trình bày bảng/ví dụ…\n- Những điểm bắt buộc nhấn mạnh hoặc tránh…"}
            onChange={(event) => setDraft({ ...draft, body: event.target.value })}
          />
        </label>

        <SaveButtons saving={saving} error={error} onClose={onClose} />
      </form>
    </Modal>
  );
}
