"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { seoApi } from "@/lib/api/seo-api";

const initialResearchInput = {
  seed: "hộp carton",
  country: "VN",
  language: "vi",
} as const;

export function useInitialResearch() {
  return useQuery({
    queryKey: ["research", "initial", initialResearchInput],
    queryFn: () => seoApi.createResearchRun(initialResearchInput),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useAnalyzeKeyword() {
  return useMutation({ mutationFn: seoApi.createResearchRun });
}

export function useDispatchKeywords() {
  return useMutation({
    mutationFn: ({
      runId,
      keywordIds,
    }: Readonly<{ runId: string; keywordIds: readonly string[] }>) =>
      seoApi.dispatchKeywords(runId, keywordIds),
  });
}
