// Cookie configuration, CSRF same-origin validation, and safe redirect sanitization for BFF Auth.
import type { AuthTokenPair } from "@seo/shared";
import type { NextResponse } from "next/server";

export const ACCESS_COOKIE = "seo_access";
export const REFRESH_COOKIE = "seo_refresh";
export const LEGACY_SESSION_COOKIE = "seo_session";

const KEEP_EXISTING_REFRESH = "__KEEP_EXISTING__";

function isSecureCookie(): boolean {
  return process.env.NODE_ENV === "production";
}

export function setAuthCookies(response: NextResponse, tokens: AuthTokenPair): void {
  const secure = isSecureCookie();
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: tokens.accessTtlSeconds,
  });
  if (tokens.refreshToken && tokens.refreshToken !== KEEP_EXISTING_REFRESH) {
    response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: tokens.refreshTtlSeconds,
    });
  }
  // Remove legacy single-cookie JWT if present.
  response.cookies.set(LEGACY_SESSION_COOKIE, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function clearAuthCookies(response: NextResponse): void {
  const secure = isSecureCookie();
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, LEGACY_SESSION_COOKIE]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }
}

/**
 * Defense-in-depth CSRF check for state-changing requests (POST/PUT/PATCH/DELETE).
 * Rejects requests whose Origin or Sec-Fetch-Site indicates a cross-site submission.
 */
export function verifySameOriginCsrf(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;

  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site" && fetchSite !== "none") {
    return false;
  }

  const origin = request.headers.get("origin");
  if (!origin) return true;

  try {
    const reqUrl = new URL(request.url);
    const originUrl = new URL(origin);
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const hostHeader = request.headers.get("host")?.trim();
    const expectedHost = forwardedHost || hostHeader || reqUrl.host;
    return originUrl.host.toLowerCase() === expectedHost.toLowerCase();
  } catch {
    return false;
  }
}

/** Accepts only internal relative paths starting with a single "/" to prevent open redirects. */
export function sanitizeNextPath(raw: string | null | undefined, fallback = "/"): string {
  const value = (raw ?? "").trim();
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  if (value === "/login" || value === "/register" || value.startsWith("/api/")) {
    return fallback;
  }
  return value;
}
