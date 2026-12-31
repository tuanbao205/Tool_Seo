import { NextResponse, type NextRequest } from "next/server";
import { isAuthEnabled } from "@/lib/auth/auth-config";
import { ACCESS_COOKIE, clearAuthCookies, REFRESH_COOKIE, verifySameOriginCsrf } from "@/lib/auth/auth-cookies";
import { callBackendAuth, verifyAccessCookie } from "@/lib/auth/auth-server";

export async function POST(request: NextRequest) {
  if (!verifySameOriginCsrf(request)) {
    return NextResponse.json({ code: "CSRF_REJECTED", message: "Yêu cầu không hợp lệ" }, { status: 403 });
  }

  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const active = await verifyAccessCookie(accessToken, process.env);

  if (isAuthEnabled(process.env) && (refreshToken || active?.sessionId)) {
    await callBackendAuth("auth/logout", {
      method: "POST",
      body: {
        ...(refreshToken ? { refreshToken } : {}),
        ...(active?.sessionId ? { sessionId: active.sessionId } : {}),
      },
      clientRequest: request,
    }).catch(() => undefined);
  }

  const wantsJson = request.headers.get("accept")?.includes("application/json");
  const response = wantsJson
    ? NextResponse.json({ ok: true })
    : NextResponse.redirect(new URL("/login", request.url), 303);
  clearAuthCookies(response);
  return response;
}
