import { AI_MODELS_HEADER } from "@seo/shared";
import { NextResponse, type NextRequest } from "next/server";
import { currentUserEmail, isAuthEnabled } from "@/lib/auth/auth-config";
import { clearAuthCookies, verifySameOriginCsrf } from "@/lib/auth/auth-cookies";
import { attachRefreshedCookies, resolveSessionWithRefresh } from "@/lib/auth/auth-server";
import { forwardToBe } from "@/lib/api/be-proxy";

/** Long enough for an article to be written while it streams. */
export const maxDuration = 300;

async function handle(request: NextRequest, context: RouteContext<"/api/be/[...path]">) {
  if (!verifySameOriginCsrf(request)) {
    return NextResponse.json({ code: "CSRF_REJECTED", message: "Yêu cầu không hợp lệ" }, { status: 403 });
  }

  let userEmail: string | null = null;
  let userId: string | null = null;
  let sessionId: string | null = null;
  let refreshedTokens = null;

  if (isAuthEnabled(process.env)) {
    const resolved = await resolveSessionWithRefresh(request, process.env);
    if (!resolved.session) {
      const res = NextResponse.json(
        { code: "SESSION_EXPIRED", message: "Bạn cần đăng nhập" },
        { status: 401 },
      );
      if (resolved.shouldClearCookies) clearAuthCookies(res);
      return res;
    }
    userEmail = resolved.session.email;
    userId = resolved.session.userId;
    sessionId = resolved.session.sessionId;
    refreshedTokens = resolved.refreshedTokens;
  } else {
    userEmail = currentUserEmail(null, process.env);
  }

  if (!userEmail) {
    return NextResponse.json({ code: "UNAUTHORIZED", message: "Bạn cần đăng nhập" }, { status: 401 });
  }

  const {
    BE_URL,
    BE_API_KEY,
    AUTH_ENABLED,
    AUTH_SECRET,
    INTERNAL_JWT_SECRET,
    CF_ACCESS_CLIENT_ID,
    CF_ACCESS_CLIENT_SECRET,
  } = process.env;
  if (!BE_URL || !BE_API_KEY) {
    return NextResponse.json({ code: "BE_NOT_CONFIGURED", message: "Thiếu BE_URL hoặc BE_API_KEY" }, { status: 500 });
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const upstream = await forwardToBe(
    {
      method: request.method,
      path: (await context.params).path,
      search: request.nextUrl.search,
      body: hasBody ? await request.arrayBuffer() : undefined,
      contentType: request.headers.get("content-type"),
      imageMime: request.headers.get("x-image-mime"),
      imagePrompt: request.headers.get("x-image-prompt"),
      userEmail,
      userId,
      sessionId,
      aiModels: request.headers.get(AI_MODELS_HEADER),
      adminPassword: request.headers.get("x-admin-password"),
      claudeModel: request.headers.get("x-claude-model"),
      signal: request.signal,
    },
    {
      BE_URL,
      BE_API_KEY,
      AUTH_ENABLED,
      AUTH_SECRET,
      INTERNAL_JWT_SECRET,
      CF_ACCESS_CLIENT_ID,
      CF_ACCESS_CLIENT_SECRET,
    },
  );

  // If Backend rejected the session as revoked/expired, clear stale browser cookies too.
  if (upstream.status === 401 && isAuthEnabled(process.env)) {
    const carrier = new NextResponse(null);
    clearAuthCookies(carrier);
    const headers = new Headers(upstream.headers);
    for (const value of carrier.headers.getSetCookie()) {
      headers.append("set-cookie", value);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
  }

  return attachRefreshedCookies(upstream, refreshedTokens);
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
