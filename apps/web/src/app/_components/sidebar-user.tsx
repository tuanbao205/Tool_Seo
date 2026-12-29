"use client";

import { AuthMeResponseSchema, type AuthUser } from "@seo/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function SidebarUser() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authEnabled, setAuthEnabled] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        const parsed = AuthMeResponseSchema.safeParse(await res.json().catch(() => null));
        return parsed.success ? parsed.data : null;
      })
      .then((data) => {
        if (cancelled || !data) return;
        setAuthEnabled(data.authEnabled);
        setUser(data.user);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!authEnabled || !user) return null;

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

  return (
    <div className="border-t border-line px-3 py-3">
      <div className="flex items-center justify-between gap-2 rounded-lg bg-raised/50 px-2.5 py-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-text">{user.fullName}</p>
          <p className="truncate text-xs text-muted">{user.email}</p>
        </div>
        <button
          type="button"
          disabled={loggingOut}
          onClick={() => void handleLogout()}
          className="shrink-0 rounded-md border border-line bg-surface px-2 py-1 text-xs font-medium text-muted transition-colors hover:border-danger/50 hover:text-danger disabled:opacity-50"
        >
          {loggingOut ? "Đang thoát…" : "Đăng xuất"}
        </button>
      </div>
    </div>
  );
}
