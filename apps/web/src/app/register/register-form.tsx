"use client";

import { AuthPublicResponseSchema } from "@seo/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { field, primary } from "../_components/ui";

export function RegisterForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPendingMessage(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (cleanName.length < 2) {
      setError("Họ tên cần ít nhất 2 ký tự.");
      return;
    }
    if (password.length < 8) {
      setError("Mật khẩu cần ít nhất 8 ký tự.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setPending(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          fullName: cleanName,
          email: cleanEmail,
          password,
        }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const msg =
          typeof body === "object" && body !== null && "message" in body && typeof body.message === "string"
            ? body.message
            : "Đăng ký không thành công";
        setError(msg);
        setPending(false);
        return;
      }

      const parsed = AuthPublicResponseSchema.safeParse(body);
      if (parsed.success && parsed.data.pendingApproval) {
        setPendingMessage(
          parsed.data.message ||
            "Đăng ký thành công. Tài khoản của bạn đang chờ quản trị viên phê duyệt trước khi đăng nhập.",
        );
        setPassword("");
        setConfirmPassword("");
        setPending(false);
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setError("Không kết nối được máy chủ.");
      setPending(false);
    }
  }

  if (pendingMessage) {
    return (
      <div className="flex flex-col gap-5">
        <div role="status" className="rounded-lg border border-ok/30 bg-ok/10 px-4 py-3 text-sm text-ok">
          {pendingMessage}
        </div>
        <p className="text-sm text-muted">
          Sau khi quản trị viên kích hoạt tài khoản <strong className="font-semibold text-text">{email.trim().toLowerCase()}</strong>, bạn có thể đăng nhập để sử dụng hệ thống.
        </p>
        <Link href="/login" className={`${primary} h-11 w-full justify-center text-base`}>
          Quay lại đăng nhập
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="reg-fullname" className="text-sm font-medium text-text">
          Họ và tên
        </label>
        <input
          id="reg-fullname"
          name="fullName"
          type="text"
          autoComplete="name"
          autoFocus
          required
          minLength={2}
          maxLength={120}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="VD: Nguyễn Văn A"
          className={`${field} h-11 text-base`}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="reg-email" className="text-sm font-medium text-text">
          Email công ty
        </label>
        <input
          id="reg-email"
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={160}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="ten@hupuna.com"
          className={`${field} h-11 text-base`}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="reg-password" className="text-sm font-medium text-text">
          Mật khẩu (tối thiểu 8 ký tự)
        </label>
        <div className="relative">
          <input
            id="reg-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${field} h-11 w-full pr-16 text-base`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 px-3 text-sm font-medium text-accent hover:underline"
          >
            {showPassword ? "Ẩn" : "Hiện"}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="reg-confirm" className="text-sm font-medium text-text">
          Xác nhận mật khẩu
        </label>
        <input
          id="reg-confirm"
          name="confirmPassword"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className={`${field} h-11 text-base`}
        />
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <button type="submit" disabled={pending} className={`${primary} mt-1 h-11 w-full justify-center text-base`}>
        {pending && <span className="spinner" aria-hidden="true" />}
        {pending ? "Đang đăng ký…" : "Đăng ký"}
      </button>

      <p className="pt-1 text-center text-sm text-muted">
        Đã có tài khoản?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Đăng nhập
        </Link>
      </p>
    </form>
  );
}
