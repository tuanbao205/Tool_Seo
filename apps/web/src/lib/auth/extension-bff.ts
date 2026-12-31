// BFF helper for Chrome Extension endpoints authenticated solely via Scoped Bearer Tokens (no Web cookies).
import type { ExtensionTokenScope } from "@seo/shared";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { forwardToBe } from "@/lib/api/be-proxy";

const VerifiedSchema = z.object({
  tokenId: z.string(),
  userId: z.string(),
  userEmail: z.string(),
  scopes: z.array(z.enum(["content_sources:read", "content_sources:write"])),
  label: z.string(),
});

export type VerifiedExtActor = z.infer<typeof VerifiedSchema>;

/** Builds strict CORS headers allowing only chrome-extension:// origins (never wildcard with credentials). */
export function extensionCorsHeaders(request: NextRequest): Headers {
  const headers = new Headers();
  const origin = request.headers.get("origin")?.trim() ?? "";
  if (
    origin.startsWith("chrome-extension://") ||
    origin.startsWith("http://localhost") ||
    origin.startsWith("http://127.0.0.1")
  ) {
    headers.set("access-control-allow-origin", origin);
    headers.set("vary", "Origin");
  }
  headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
  headers.set("access-control-allow-headers", "Authorization, Content-Type, Idempotency-Key");
  headers.set("access-control-max-age", "600");
  return headers;
}

export function extensionPreflight(request: NextRequest): NextResponse {
  return new NextResponse(null, { status: 204, headers: extensionCorsHeaders(request) });
}

export function extensionJson(
  request: NextRequest,
  body: unknown,
  status = 200,
): NextResponse {
  return NextResponse.json(body, { status, headers: extensionCorsHeaders(request) });
}

function getBeEnv() {
  const {
    BE_URL,
    BE_API_KEY,
    AUTH_ENABLED,
    AUTH_SECRET,
    INTERNAL_JWT_SECRET,
    CF_ACCESS_CLIENT_ID,
    CF_ACCESS_CLIENT_SECRET,
  } = process.env;
  if (!BE_URL || !BE_API_KEY) return null;
  return {
    BE_URL,
    BE_API_KEY,
    AUTH_ENABLED,
    AUTH_SECRET,
    INTERNAL_JWT_SECRET,
    CF_ACCESS_CLIENT_ID,
    CF_ACCESS_CLIENT_SECRET,
  };
}

/** Verifies the Extension Bearer token with NestJS and checks the required scope. */
export async function authenticateExtensionRequest(
  request: NextRequest,
  requiredScope?: ExtensionTokenScope,
): Promise<{ actor: VerifiedExtActor } | { error: NextResponse }> {
  const env = getBeEnv();
  if (!env) {
    return { error: extensionJson(request, { code: "BE_NOT_CONFIGURED", message: "Thiếu cấu hình BE" }, 500) };
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { error: extensionJson(request, { code: "UNAUTHORIZED", message: "Thiếu Extension token." }, 401) };
  }

  const headers: Record<string, string> = {
    "x-api-key": env.BE_API_KEY,
    "content-type": "application/json",
  };
  if (env.CF_ACCESS_CLIENT_ID && env.CF_ACCESS_CLIENT_SECRET) {
    headers["CF-Access-Client-Id"] = env.CF_ACCESS_CLIENT_ID;
    headers["CF-Access-Client-Secret"] = env.CF_ACCESS_CLIENT_SECRET;
  }

  let verifyRes: Response;
  try {
    verifyRes = await fetch(`${env.BE_URL.replace(/\/+$/, "")}/auth/extension-tokens/verify`, {
      method: "POST",
      headers,
      body: JSON.stringify({ token }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { error: extensionJson(request, { code: "BE_UNREACHABLE", message: "Không kết nối được máy chủ." }, 502) };
  }

  if (!verifyRes.ok) {
    return {
      error: extensionJson(
        request,
        { code: "INVALID_EXTENSION_TOKEN", message: "Extension token không hợp lệ hoặc đã bị thu hồi." },
        401,
      ),
    };
  }

  const parsed = VerifiedSchema.safeParse(await verifyRes.json().catch(() => null));
  if (!parsed.success) {
    return { error: extensionJson(request, { code: "INVALID_EXTENSION_TOKEN", message: "Xác thực thất bại." }, 401) };
  }

  if (requiredScope && !parsed.data.scopes.includes(requiredScope)) {
    return {
      error: extensionJson(request, { code: "FORBIDDEN_SCOPE", message: "Token không có quyền thực hiện thao tác này." }, 403),
    };
  }

  return { actor: parsed.data };
}

/** Forwards an authenticated Extension request to NestJS using Internal JWT + x-api-key. */
export async function forwardExtensionToBe(
  request: NextRequest,
  actor: VerifiedExtActor,
  path: string[],
  body?: ArrayBuffer,
): Promise<Response> {
  const env = getBeEnv();
  if (!env) {
    return extensionJson(request, { code: "BE_NOT_CONFIGURED", message: "Thiếu cấu hình BE" }, 500);
  }

  const upstream = await forwardToBe(
    {
      method: request.method,
      path,
      search: request.nextUrl.search,
      body,
      contentType: request.headers.get("content-type"),
      userEmail: actor.userEmail,
      userId: actor.userId,
      sessionId: null,
      signal: request.signal,
    },
    env,
  );

  const cors = extensionCorsHeaders(request);
  const outHeaders = new Headers(upstream.headers);
  cors.forEach((value, key) => outHeaders.set(key, value));

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders,
  });
}
