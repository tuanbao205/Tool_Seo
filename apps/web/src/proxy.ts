import { NextResponse, type NextRequest } from "next/server";
import { isAuthEnabled } from "@/lib/auth/auth-config";
import { ACCESS_COOKIE, clearAuthCookies, LEGACY_SESSION_COOKIE, REFRESH_COOKIE, setAuthCookies } from "@/lib/auth/auth-cookies";
import { resolveSessionWithRefresh } from "@/lib/auth/auth-server";

export async function proxy(request: NextRequest) {
  if (!isAuthEnabled(process.env)) return NextResponse.next();

  // /api/be/* handles full session validation, transparent refresh, and cookie rotation itself
  // so a single request never triggers two overlapping refreshes.
  if (request.nextUrl.pathname.startsWith("/api/be/")) {
    const hasAnyCookie = Boolean(
      request.cookies.get(ACCESS_COOKIE)?.value ||
        request.cookies.get(REFRESH_COOKIE)?.value ||
        request.cookies.get(LEGACY_SESSION_COOKIE)?.value,
    );
    if (!hasAnyCookie) {
      return NextResponse.json(
        { code: "SESSION_EXPIRED", message: "Bạn cần đăng nhập" },
        { status: 401 },
      );
    }
    return NextResponse.next();
  }

  const resolved = await resolveSessionWithRefresh(request, process.env);
  if (resolved.session) {
    const response = NextResponse.next();
    if (resolved.refreshedTokens) {
      setAuthCookies(response, resolved.refreshedTokens);
    }
    return response;
  }

  if (request.nextUrl.pathname.startsWith("/api/")) {
    const res = NextResponse.json(
      { code: "SESSION_EXPIRED", message: "Bạn cần đăng nhập" },
      { status: 401 },
    );
    if (resolved.shouldClearCookies) clearAuthCookies(res);
    return res;
  }

  const loginUrl = new URL("/login", request.url);
  const nextPath = request.nextUrl.pathname + request.nextUrl.search;
  if (nextPath && nextPath !== "/" && nextPath !== "/login" && nextPath !== "/register") {
    loginUrl.searchParams.set("next", nextPath);
  }
  const redirect = NextResponse.redirect(loginUrl);
  if (resolved.shouldClearCookies) clearAuthCookies(redirect);
  return redirect;
}

export const config = {
  matcher: ["/((?!login|register|api/|_next/|.*\\..*).*)", "/api/((?!auth/|extension/).*)"],
};
