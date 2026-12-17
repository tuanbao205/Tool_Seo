export const ROUTES = {
  OVERVIEW: "/overview",
  RESEARCH: "/research",
  COMPETITORS: "/competitors",
  STRATEGY: "/strategy",
  CONTENT: "/content",
  REVIEW: "/review",
  PUBLISHING: "/publishing",
  PERFORMANCE: "/performance",
  SITE_AUDIT: "/site-audit",
  OPERATIONS: "/operations",
} as const;

export type AppRoute = (typeof ROUTES)[keyof typeof ROUTES];

