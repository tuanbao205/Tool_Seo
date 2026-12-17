"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

const STORAGE_KEY = "hupuna-seo:saved-keywords";
const CHANGE_EVENT = "hupuna-saved-keywords-change";

function subscribe(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

function getSnapshot(): string {
  return localStorage.getItem(STORAGE_KEY) ?? "[]";
}

export function useSavedKeywords() {
  const serialized = useSyncExternalStore(subscribe, getSnapshot, () => "[]");
  const ids = useMemo(() => {
    try {
      const stored: unknown = JSON.parse(serialized);
      return new Set(Array.isArray(stored) ? stored.filter((value): value is string => typeof value === "string") : []);
    } catch {
      return new Set<string>();
    }
  }, [serialized]);
  const toggle = useCallback((id: string) => {
    const next = new Set(ids);
    if (next.has(id)) next.delete(id); else next.add(id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, [ids]);
  return { ids, toggle } as const;
}
