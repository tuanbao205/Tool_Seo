"use client";

import { AuthMeResponseSchema, type AuthUser } from "@seo/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

function initialsOf(fullName: string, email: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  if (parts.length === 1 && parts[0].length >= 2) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (email.slice(0, 2) || "HP").toUpperCase();
}

export function SidebarUser({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authEnabled, setAuthEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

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

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const box = triggerRef.current?.getBoundingClientRect();
      const menu = menuRef.current;
      if (!box || !menu) return;
      const gap = 10;
      const left = Math.min(box.right + gap, window.innerWidth - menu.offsetWidth - gap);
      const bottom = Math.max(gap, window.innerHeight - box.bottom);
      menu.style.left = `${Math.max(gap, left)}px`;
      menu.style.bottom = `${bottom}px`;
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      const node = event.target as Node;
      if (!triggerRef.current?.contains(node) && !menuRef.current?.contains(node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!authEnabled || !user) return null;

  const initials = initialsOf(user.fullName, user.email);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { accept: "application/json" },
      });
    } finally {
      setOpen(false);
      router.replace("/login");
      router.refresh();
    }
  }

  function closeAll() {
    setOpen(false);
    onNavigate?.();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Tài khoản ${user.fullName}`}
        title={`${user.fullName} (${user.email})`}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-9 w-9 items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
          open
            ? "border-accent bg-accent text-on-accent"
            : "border-line bg-accent/10 text-accent hover:border-accent/60 hover:bg-accent/15"
        }`}
      >
        {initials}
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Menu tài khoản"
            className="fixed z-[80] w-68 overflow-hidden rounded-xl border border-line bg-surface shadow-lg"
          >
            <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text">{user.fullName}</p>
                <p className="truncate text-xs text-muted">{user.email}</p>
              </div>
              <span className="shrink-0 rounded-full bg-raised px-2 py-0.5 text-xs font-medium text-muted">
                Nội bộ
              </span>
            </div>

            <div className="flex flex-col p-1.5">
              <Link
                href="/"
                role="menuitem"
                onClick={closeAll}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-text transition-colors hover:bg-raised"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="shrink-0 text-muted">
                  <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>Vào Studio Hub</span>
              </Link>

              <Link
                href="/account"
                role="menuitem"
                onClick={closeAll}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-text transition-colors hover:bg-raised"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="shrink-0 text-muted">
                  <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="12" cy="7" r="4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>Hồ sơ & tài khoản</span>
              </Link>
            </div>

            <div className="border-t border-line p-1.5">
              <button
                type="button"
                role="menuitem"
                disabled={loggingOut}
                onClick={() => void handleLogout()}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-danger transition-colors hover:bg-danger/10 disabled:opacity-50"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="shrink-0">
                  <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>{loggingOut ? "Đang đăng xuất…" : "Đăng xuất"}</span>
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
