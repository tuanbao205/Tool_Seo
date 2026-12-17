const DEFAULT_WORKFLOW_PAGE_SIZE = 100;

export const API_ENDPOINTS = {
  RESEARCH: {
    RUNS: "/research/runs",
  },
  STRATEGY: {
    KEYWORD_SELECTION: "/strategy/keyword-selection",
  },
  WORKFLOW: {
    ITEMS: `/workflow/items?page=1&pageSize=${DEFAULT_WORKFLOW_PAGE_SIZE}`,
    TRANSITION: (id: string) => `/workflow/items/${id}/transition`,
  },
  COMPETITORS: { ANALYZE: "/competitors/analyze", LATEST: "/competitors/latest" },
  PERFORMANCE: { SYNC: "/performance/sync", LATEST: "/performance/latest" },
  SITE_AUDIT: { RUNS: "/site-audit/runs", LATEST: "/site-audit/latest" },
  OPERATIONS: "/operations",
  AUTOMATION: {
    BRIEFS: (id: string) => `/automation/content/${id}/briefs`,
    LATEST_BRIEF: (id: string) => `/automation/content/${id}/briefs/latest`,
    FEEDBACK: (id: string) => `/automation/content/${id}/feedback`,
  },
  PUBLISHING: {
    WORDPRESS: (id: string) => `/publishing/items/${id}/wordpress`,
    LATEST: (id: string) => `/publishing/items/${id}/latest`,
  },
} as const;
