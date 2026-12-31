import { InternalAuthResultSchema, RegisterRequestSchema } from "@seo/shared";
import { NextResponse } from "next/server";
import { isAuthEnabled } from "@/lib/auth/auth-config";
import { setAuthCookies, verifySameOriginCsrf } from "@/lib/auth/auth-cookies";
import { callBackendAuth, extractErrorMessage, toPublicAuthJson } from "@/lib/auth/auth-server";

export async function POST(request: Request) {
  if (!isAuthEnabled(process.env)) {
    return NextResponse.json({ code: "AUTH_DISABLED", message: "Đăng nhập chưa được bật" }, { status: 404 });
  }
  if (!verifySameOriginCsrf(request)) {
    return NextResponse.json({ code: "CSRF_REJECTED", message: "Yêu cầu không hợp lệ" }, { status: 403 });
  }

  const raw: unknown = await request.json().catch(() => null);
  const parsed = RegisterRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 },
    );
  }

  const res = await callBackendAuth("auth/register", {
    method: "POST",
    body: parsed.data,
    clientRequest: request,
  });

  if (res.status !== 200 && res.status !== 201) {
    return NextResponse.json(extractErrorMessage(res.data, "Đăng ký không thành công"), { status: res.status });
  }

  const result = InternalAuthResultSchema.parse(res.data);
  const response = NextResponse.json(toPublicAuthJson(result), { status: 201 });
  if (result.tokens) {
    setAuthCookies(response, result.tokens);
  }
  return response;
}
