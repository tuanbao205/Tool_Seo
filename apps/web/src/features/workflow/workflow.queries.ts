"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ContentItem, WorkflowStatus } from "@hupuna/contracts";
import { seoApi } from "@/lib/api/seo-api";

export const workflowQueryKey = ["workflow", "items"] as const;

export function useWorkflowItems() {
  return useQuery({
    queryKey: workflowQueryKey,
    queryFn: seoApi.listWorkflowItems,
  });
}

export function useTransitionWorkflow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, to }: Readonly<{ id: string; to: WorkflowStatus }>) =>
      seoApi.transitionWorkflow(id, to),
    onSuccess: (updated) => {
      queryClient.setQueryData<readonly ContentItem[]>(
        workflowQueryKey,
        (current = []) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
      );
    },
  });
}
