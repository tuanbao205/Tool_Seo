import { InternalAuthResultSchema } from "@seo/shared";
import { NextResponse, type NextRequest } from "next/server";
import { isAuthEnabled } from "@/lib/auth/auth-config";
import { clearAuthCookies, REFRESH_COOKIE, setAuthCookies, verifySameOriginCsrf } from "@/lib/auth/auth-cookies";
import { callBackendAuth, extractErrorMessage, toPublicAuthJson } from "@/lib/auth/auth-server";

export async function POST(request: NextRequest) {
  if (!isAuthEnabled(process.env)) {
    return NextResponse.json({ code: "AUTH_DISABLED", message: "Đăng nhập chưa được bật" }, { status: 404 });
  }
  if (!verifySameOriginCsrf(request)) {
    return NextResponse.json({ code: "CSRF_REJECTED", message: "Yêu cầu không hợp lệ" }, { status: 403 });
  }

  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) {
    const res = NextResponse.json(
      { code: "SESSION_EXPIRED", message: "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại." },
      { status: 401 },
    );
    clearAuthCookies(res);
    return res;
  }

  const be = await callBackendAuth("auth/refresh", {
    method: "POST",
    body: { refreshToken },
    clientRequest: request,
  });

  if (be.status !== 200 && be.status !== 201) {
    const errRes = NextResponse.json(
      extractErrorMessage(be.data, "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại."),
      { status: be.status },
    );
    if (be.status === 401 || be.status === 403) {
      clearAuthCookies(errRes);
    }
    return errRes;
  }

  const result = InternalAuthResultSchema.parse(be.data);
  if (!result.tokens) {
    return NextResponse.json({ code: "AUTH_ERROR", message: "Không làm mới được phiên" }, { status: 500 });
  }

  const response = NextResponse.json({ ok: true, ...toPublicAuthJson(result) });
  setAuthCookies(response, result.tokens);
  return response;
}
