import { describe, expect, it } from "vitest";
import { sanitizeNextPath, verifySameOriginCsrf } from "./auth-cookies";

describe("auth-cookies security helpers", () => {
  it("sanitizes next redirect paths to prevent open redirects", () => {
    expect(sanitizeNextPath("/writing/12")).toBe("/writing/12");
    expect(sanitizeNextPath("/wordpress?tab=publishes")).toBe("/wordpress?tab=publishes");
    expect(sanitizeNextPath("https://evil.com")).toBe("/");
    expect(sanitizeNextPath("//evil.com/phish")).toBe("/");
    expect(sanitizeNextPath("/\\evil.com")).toBe("/");
    expect(sanitizeNextPath("/login")).toBe("/");
    expect(sanitizeNextPath("/register")).toBe("/");
    expect(sanitizeNextPath("/api/be/jobs")).toBe("/");
    expect(sanitizeNextPath(null)).toBe("/");
  });

  it("allows same-origin mutating requests and rejects cross-site origins", () => {
    const okPost = new Request("https://seo.hupuna.com/api/auth/logout", {
      method: "POST",
      headers: { origin: "https://seo.hupuna.com", host: "seo.hupuna.com", "sec-fetch-site": "same-origin" },
    });
    expect(verifySameOriginCsrf(okPost)).toBe(true);

    const evilOrigin = new Request("https://seo.hupuna.com/api/auth/logout", {
      method: "POST",
      headers: { origin: "https://evil.example", host: "seo.hupuna.com" },
    });
    expect(verifySameOriginCsrf(evilOrigin)).toBe(false);

    const crossSiteFetch = new Request("https://seo.hupuna.com/api/be/writing/articles", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(verifySameOriginCsrf(crossSiteFetch)).toBe(false);

    const safeGet = new Request("https://seo.hupuna.com/api/auth/me", {
      method: "GET",
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(verifySameOriginCsrf(safeGet)).toBe(true);
  });
});
