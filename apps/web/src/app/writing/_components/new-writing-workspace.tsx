"use client"; // Mode switcher on /writing/new: standard AI flow vs. user-supplied outline & custom prompt flow.

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { SlidingTabs } from "../../_components/sliding-tabs";
import { FromOutlineForm } from "./from-outline-form";
import { NewArticle } from "./new-article";

type EntryMode = "auto" | "outline";

export function NewWritingWorkspace() {
  const params = useSearchParams();
  const initial: EntryMode = params.get("mode") === "outline" ? "outline" : "auto";
  const [mode, setMode] = useState<EntryMode>(initial);

  // If returning to an active Claude run (?claude=...), stay on standard view
  const activeClaude = Boolean(params.get("claude"));

  return (
    <div className="flex flex-col gap-4">
      {!activeClaude && (
        <SlidingTabs
          className="w-full sm:max-w-md"
          label="Cách bắt đầu bài viết"
          value={mode}
          onChange={setMode}
          tabs={[
            { id: "auto", label: "Tạo bài tự động" },
            { id: "outline", label: "Từ Dàn ý / Outline & Prompt" },
          ]}
        />
      )}

      {mode === "outline" && !activeClaude ? <FromOutlineForm /> : <NewArticle />}
    </div>
  );
}
