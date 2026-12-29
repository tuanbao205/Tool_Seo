import { Suspense } from "react";
import { RegisterForm } from "./register-form";

export default function RegisterPage() {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-page p-6">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-line bg-surface">
        <div className="border-b border-line px-8 py-7">
          <p className="text-2xl font-semibold tracking-tight">
            Hupuna <span className="font-normal not-italic text-muted">SEO</span>
          </p>
          <p className="mt-1 text-sm text-muted">Công cụ SEO nội bộ cho team marketing</p>
        </div>
        <div className="px-8 py-8">
          <h1 className="mb-2 text-xl font-semibold text-text">Đăng ký tài khoản</h1>
          <p className="mb-6 text-sm text-muted">
            Tạo tài khoản mới để sử dụng công cụ. Tài khoản sẽ cần quản trị viên duyệt trước khi đăng nhập.
          </p>
          <Suspense>
            <RegisterForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
