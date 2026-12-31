import { AuthMeResponseSchema } from "@seo/shared";
import { NextResponse, type NextRequest } from "next/server";
import { isAuthEnabled } from "@/lib/auth/auth-config";
import { clearAuthCookies, setAuthCookies } from "@/lib/auth/auth-cookies";
import { callBackendAuth, resolveSessionWithRefresh } from "@/lib/auth/auth-server";

export async function GET(request: NextRequest) {
  if (!isAuthEnabled(process.env)) {
    return NextResponse.json(
      AuthMeResponseSchema.parse({ authEnabled: false, user: null }),
    );
  }

  const resolved = await resolveSessionWithRefresh(request, process.env);
  if (!resolved.session) {
    const res = NextResponse.json(
      { code: "SESSION_EXPIRED", message: "Bạn cần đăng nhập" },
      { status: 401 },
    );
    if (resolved.shouldClearCookies) clearAuthCookies(res);
    return res;
  }

  const be = await callBackendAuth("auth/me", {
    method: "GET",
    session: resolved.session,
    clientRequest: request,
  });

  if (be.status !== 200) {
    const res = NextResponse.json(
      { code: "SESSION_EXPIRED", message: "Phiên đăng nhập không còn hợp lệ" },
      { status: be.status === 401 || be.status === 403 ? 401 : be.status },
    );
    if (be.status === 401 || be.status === 403) clearAuthCookies(res);
    return res;
  }

  const parsed = AuthMeResponseSchema.parse(be.data);
  const response = NextResponse.json(parsed);
  if (resolved.refreshedTokens) {
    setAuthCookies(response, resolved.refreshedTokens);
  }
  return response;
}
