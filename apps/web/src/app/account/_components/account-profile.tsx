"use client";

import { AuthMeResponseSchema, type AuthUser } from "@seo/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { button, Card, Problem, Spinner } from "../../_components/ui";
import { ExtensionTokensCard } from "./extension-tokens-card";

const STATUS_META: Record<AuthUser["status"], { label: string; className: string }> = {
  active: { label: "Đang hoạt động", className: "bg-ok/10 text-ok" },
  pending: { label: "Chờ phê duyệt", className: "bg-warn/10 text-warn" },
  disabled: { label: "Đã khóa", className: "bg-danger/10 text-danger" },
};

function initialsOf(fullName: string, email: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  if (parts.length === 1 && parts[0].length >= 2) return parts[0].slice(0, 2).toUpperCase();
  return (email.slice(0, 2) || "HP").toUpperCase();
}

function formatDateTime(value: string | null): string {
  if (!value) return "Chưa ghi nhận";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString("vi-VN");
}

export function AccountProfile() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authEnabled, setAuthEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Không tải được thông tin tài khoản.");
        const parsed = AuthMeResponseSchema.parse(await res.json());
        if (cancelled) return;
        setAuthEnabled(parsed.authEnabled);
        setUser(parsed.user);
      })
      .catch((cause) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Lỗi không xác định");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { accept: "application/json" },
      });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  if (loading) return <Spinner label="Đang tải hồ sơ tài khoản" />;
  if (error) return <Problem message={error} />;
  if (!authEnabled || !user) {
    return (
      <Card title="Trạng thái đăng nhập">
        <p className="text-sm text-muted">Chế độ đăng nhập hiện đang tắt trên hệ thống.</p>
      </Card>
    );
  }

  const statusMeta = STATUS_META[user.status];

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Thông tin cá nhân">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-line bg-accent/10 text-lg font-semibold text-accent">
            {initialsOf(user.fullName, user.email)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-base font-semibold text-text">{user.fullName}</p>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusMeta.className}`}>
                {statusMeta.label}
              </span>
            </div>
            <p className="truncate text-sm text-muted">{user.email}</p>
          </div>
        </div>

        <dl className="grid gap-3 border-t border-line pt-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">Mã tài khoản</dt>
            <dd className="mt-0.5 font-mono text-xs text-text">{user.id}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Ngày tạo tài khoản</dt>
            <dd className="mt-0.5 text-text">{formatDateTime(user.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Đăng nhập gần nhất</dt>
            <dd className="mt-0.5 text-text">{formatDateTime(user.lastLoginAt)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Cập nhật lần cuối</dt>
            <dd className="mt-0.5 text-text">{formatDateTime(user.updatedAt)}</dd>
          </div>
        </dl>
      </Card>

      <Card title="Phiên đăng nhập & Bảo mật">
        <p className="text-sm text-muted">
          Phiên làm việc của bạn được bảo vệ bằng cặp Access Token và Refresh Token lưu trong HttpOnly Cookie và tự động gia hạn an toàn trong quá trình sử dụng.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            disabled={loggingOut}
            onClick={() => void handleLogout()}
            className={`${button} text-danger hover:border-danger/50`}
          >
            {loggingOut ? "Đang đăng xuất…" : "Đăng xuất khỏi phiên này"}
          </button>
        </div>
      </Card>

      <div className="lg:col-span-2">
        <ExtensionTokensCard />
      </div>
    </div>
  );
}
