"use client"; // Reusable portal action menu ("...") for compact table rows.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { button } from "../../../_components/ui";

export type RowMenuAction =
  | { kind: "button"; label: string; onClick: () => void; disabled?: boolean; danger?: boolean; dividerBefore?: boolean }
  | { kind: "link"; label: string; href: string; external?: boolean; dividerBefore?: boolean };

type Props = {
  ariaLabel: string;
  actions: RowMenuAction[];
};

export function RowActionMenu({ ariaLabel, actions }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function updatePosition() {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuWidth = 212;
      const menuHeight = actions.length * 38 + 20;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < menuHeight + 12 && rect.top > menuHeight + 12
          ? rect.top - menuHeight - 6
          : rect.bottom + 6;
      const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12));
      setPos({ top, left });
    }

    updatePosition();

    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function onScrollOrResize() {
      setOpen(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, actions.length]);

  const itemBase =
    "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-raised disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${button} btn-sm px-2`}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true">
          <circle cx="3.25" cy="8" r="1.25" />
          <circle cx="8" cy="8" r="1.25" />
          <circle cx="12.75" cy="8" r="1.25" />
        </svg>
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: pos.top, left: pos.left }}
            className="fixed z-50 w-[212px] rounded-xl border border-line bg-surface p-1.5 shadow-lg"
          >
            {actions.map((action, idx) => (
              <div key={`${action.label}-${idx}`}>
                {action.dividerBefore && <div className="my-1 border-t border-line" />}
                {action.kind === "link" ? (
                  action.external ? (
                    <a
                      href={action.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      role="menuitem"
                      className={`${itemBase} text-text`}
                      onClick={() => setOpen(false)}
                    >
                      <span>{action.label}</span>
                      <span className="text-xs text-muted" aria-hidden="true">↗</span>
                    </a>
                  ) : (
                    <Link
                      href={action.href}
                      role="menuitem"
                      className={`${itemBase} text-text`}
                      onClick={() => setOpen(false)}
                    >
                      <span>{action.label}</span>
                    </Link>
                  )
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={action.disabled}
                    className={`${itemBase} ${action.danger ? "text-danger" : "text-text"}`}
                    onClick={() => {
                      setOpen(false);
                      action.onClick();
                    }}
                  >
                    <span>{action.label}</span>
                  </button>
                )}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
