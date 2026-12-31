// Server-only BFF helpers: verify HttpOnly access token, transparent refresh via NestJS, and attach rotated cookies.
import {
  InternalAuthResultSchema,
  signJwt,
  verifyJwt,
  type AuthTokenPair,
  type InternalAuthResult,
} from "@seo/shared";
import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, LEGACY_SESSION_COOKIE, REFRESH_COOKIE, setAuthCookies } from "./auth-cookies";
import { verifySession as verifyLegacySession } from "./session";

export type ActiveSession = {
  userId: string;
  email: string;
  sessionId: string | null;
};

export type ResolvedSession = {
  session: ActiveSession | null;
  refreshedTokens: AuthTokenPair | null;
  shouldClearCookies: boolean;
};

type AuthEnv = Record<string, string | undefined>;

export function accessSecretOf(env: AuthEnv): string {
  return env.AUTH_ACCESS_SECRET || env.AUTH_SECRET || "";
}

export function internalSecretOf(env: AuthEnv): string {
  return env.INTERNAL_JWT_SECRET || env.AUTH_SECRET || "";
}

export async function verifyAccessCookie(
  token: string | undefined,
  env: AuthEnv,
  now = Date.now(),
): Promise<ActiveSession | null> {
  const secret = accessSecretOf(env);
  if (!token || !secret) return null;
  const payload = await verifyJwt(token, secret, now, { aud: "seo-access", typ: "access" });
  if (!payload || typeof payload.email !== "string") return null;
  return {
    userId: payload.sub,
    email: payload.email,
    sessionId: typeof payload.sid === "string" ? payload.sid : null,
  };
}

export function buildInternalBeHeaders(
  env: AuthEnv,
  clientRequest?: Request,
): Headers {
  const headers = new Headers({
    "x-api-key": env.BE_API_KEY ?? "",
    "content-type": "application/json",
  });
  if (env.CF_ACCESS_CLIENT_ID && env.CF_ACCESS_CLIENT_SECRET) {
    headers.set("CF-Access-Client-Id", env.CF_ACCESS_CLIENT_ID);
    headers.set("CF-Access-Client-Secret", env.CF_ACCESS_CLIENT_SECRET);
  }
  if (clientRequest) {
    const ua = clientRequest.headers.get("user-agent");
    if (ua) headers.set("x-client-user-agent", ua);
    const xff = clientRequest.headers.get("x-forwarded-for");
    if (xff) headers.set("x-forwarded-for", xff);
  }
  return headers;
}

export async function callBackendAuth(
  path: string,
  options: {
    method: "GET" | "POST";
    body?: unknown;
    session?: ActiveSession;
    clientRequest?: Request;
  },
  env: AuthEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{ status: number; data: unknown }> {
  const beUrl = env.BE_URL?.replace(/\/+$/, "");
  if (!beUrl || !env.BE_API_KEY) {
    return {
      status: 500,
      data: { code: "BE_NOT_CONFIGURED", message: "Thiếu cấu hình BE_URL hoặc BE_API_KEY" },
    };
  }
  const headers = buildInternalBeHeaders(env, options.clientRequest);
  if (options.session) {
    headers.set("x-user-email", options.session.email);
    const secret = internalSecretOf(env);
    if (env.AUTH_ENABLED === "true" && secret) {
      const now = Math.floor(Date.now() / 1000);
      const internalJwt = await signJwt(
        {
          sub: options.session.userId,
          email: options.session.email,
          ...(options.session.sessionId ? { sid: options.session.sessionId } : {}),
          iss: "seo-tool",
          aud: "seo-internal",
          typ: "internal",
          iat: now,
          exp: now + 300,
        },
        secret,
      );
      headers.set("Authorization", `Bearer ${internalJwt}`);
    }
  }
  try {
    const res = await fetchImpl(`${beUrl}/${path.replace(/^\/+/, "")}`, {
      method: options.method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const data: unknown = await res.json().catch(() => null);
    return { status: res.status, data };
  } catch {
    return {
      status: 502,
      data: { code: "BE_UNREACHABLE", message: "Không kết nối được máy chủ xác thực." },
    };
  }
}

/**
 * Resolves the active user session from cookies.
 * If the short-lived access token is expired/missing while a refresh token cookie exists,
 * transparently refreshes via NestJS so SSR pages, REST, SSE, and <img> stay seamless.
 */
export async function resolveSessionWithRefresh(
  request: NextRequest,
  env: AuthEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<ResolvedSession> {
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const active = await verifyAccessCookie(accessToken, env);
  if (active) {
    return { session: active, refreshedTokens: null, shouldClearCookies: false };
  }

  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    const res = await callBackendAuth(
      "auth/refresh",
      { method: "POST", body: { refreshToken }, clientRequest: request },
      env,
      fetchImpl,
    );
    if (res.status === 200 || res.status === 201) {
      const parsed = InternalAuthResultSchema.safeParse(res.data);
      if (parsed.success && parsed.data.tokens) {
        const claims = await verifyAccessCookie(parsed.data.tokens.accessToken, env);
        if (claims) {
          return {
            session: claims,
            refreshedTokens: parsed.data.tokens,
            shouldClearCookies: false,
          };
        }
      }
    }
    if (res.status === 401 || res.status === 403) {
      return { session: null, refreshedTokens: null, shouldClearCookies: true };
    }
    // Transient 5xx/network error: do not wipe user cookies.
    return { session: null, refreshedTokens: null, shouldClearCookies: false };
  }

  // Backward compatibility if a legacy seo_session cookie is still valid.
  const legacyToken = request.cookies.get(LEGACY_SESSION_COOKIE)?.value;
  if (legacyToken && env.AUTH_SECRET) {
    const legacy = await verifyLegacySession(legacyToken, env.AUTH_SECRET);
    if (legacy) {
      return {
        session: { userId: legacy.email, email: legacy.email, sessionId: null },
        refreshedTokens: null,
        shouldClearCookies: false,
      };
    }
  }

  return { session: null, refreshedTokens: null, shouldClearCookies: false };
}

/** Copies Set-Cookie headers from a refreshed token pair onto any Web Response (including SSE/binary streams). */
export function attachRefreshedCookies(
  response: Response,
  tokens: AuthTokenPair | null,
): Response {
  if (!tokens) return response;
  const carrier = new NextResponse(null);
  setAuthCookies(carrier, tokens);
  const headers = new Headers(response.headers);
  for (const value of carrier.headers.getSetCookie()) {
    headers.append("set-cookie", value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function extractErrorMessage(data: unknown, fallback: string): { code: string; message: string } {
  if (typeof data === "object" && data !== null) {
    const obj = data as Record<string, unknown>;
    const code = typeof obj.code === "string" ? obj.code : "AUTH_ERROR";
    const msg =
      typeof obj.message === "string"
        ? obj.message
        : Array.isArray(obj.message) && typeof obj.message[0] === "string"
          ? obj.message[0]
          : fallback;
    return { code, message: msg };
  }
  return { code: "AUTH_ERROR", message: fallback };
}

export function toPublicAuthJson(result: InternalAuthResult) {
  return {
    user: result.user,
    pendingApproval: result.pendingApproval,
    ...(result.message ? { message: result.message } : {}),
  };
}
