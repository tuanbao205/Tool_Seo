"use client"; // Mode switcher on /writing/new: standard AI flow vs. user-supplied outline & custom prompt flow.

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { SlidingTabs } from "../../_components/sliding-tabs";
import { FromChatGptForm } from "./from-chatgpt-form";
import { FromOutlineForm } from "./from-outline-form";
import { NewArticle } from "./new-article";

type EntryMode = "auto" | "outline" | "chatgpt";

export function NewWritingWorkspace() {
  const params = useSearchParams();
  const modeParam = params.get("mode");
  const initial: EntryMode =
    modeParam === "outline" ? "outline" : modeParam === "chatgpt" ? "chatgpt" : "auto";
  const [mode, setMode] = useState<EntryMode>(initial);

  // If returning to an active Claude run (?claude=...), stay on standard view
  const activeClaude = Boolean(params.get("claude"));

  return (
    <div className="flex flex-col gap-4">
      {!activeClaude && (
        <SlidingTabs
          className="w-full sm:max-w-2xl"
          label="Cách bắt đầu bài viết"
          value={mode}
          onChange={setMode}
          tabs={[
            { id: "auto", label: "Tạo bài tự động" },
            { id: "outline", label: "Từ Dàn ý / Outline & Prompt" },
            { id: "chatgpt", label: "Từ nguồn ChatGPT" },
          ]}
        />
      )}

      {!activeClaude && mode === "outline" ? (
        <FromOutlineForm />
      ) : !activeClaude && mode === "chatgpt" ? (
        <FromChatGptForm />
      ) : (
        <NewArticle />
      )}
    </div>
  );
}
