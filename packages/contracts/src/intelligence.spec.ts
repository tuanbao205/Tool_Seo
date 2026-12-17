import { describe, expect, it } from "vitest";
import { competitorAnalysisInputSchema } from "./competitor";
import { performanceSyncInputSchema } from "./performance";
import { siteAuditInputSchema } from "./site-audit";

describe("intelligence contracts", () => {
  it("applies bounded defaults for competitor analysis", () => {
    const input = competitorAnalysisInputSchema.parse({ keywords: ["hộp carton"] });
    expect(input).toMatchObject({ competitorDomains: [], country: "VN", language: "vi" });
  });

  it("rejects excessive audit scope and invalid performance dates", () => {
    expect(siteAuditInputSchema.safeParse({ url: "https://example.com", maxPages: 100 }).success).toBe(false);
    expect(performanceSyncInputSchema.safeParse({ siteUrl: "sc-domain:example.com", startDate: "05/12/2026", endDate: "2026-12-05" }).success).toBe(false);
  });
});
