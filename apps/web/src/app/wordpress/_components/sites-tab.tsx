"use client"; // Tab 1: Manage company WordPress sites (main & satellite), bridge health, and browser credentials.

import {
  SyncSiteLinksResultSchema,
  WpSiteSchema,
  type WpSite,
  type WpSiteRole,
} from "@seo/shared";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { z } from "zod";
import { callBe, errorMessage } from "@/lib/api/be-client";
import {
  normalizeWpSiteOrigin,
  pingWpSitePublic,
  WP_ROLE_LABEL,
} from "@/lib/domain/wp-sites";
import type { WebsiteLogin } from "@/app/writing/[id]/_utils/publish/website-login";
import { checkWpPublishLogin } from "@/app/writing/[id]/_utils/publish/wp-publish";
import { Modal } from "../../_components/modal";
import { button, EmptyState, field, primary, Problem, Spinner } from "../../_components/ui";

const AnySchema = z.unknown();

type Props = {
  sites: WpSite[];
  loading: boolean;
  creds: Record<string, WebsiteLogin>;
  createOpen: boolean;
  onCloseCreate: () => void;
  onSaveCred: (login: WebsiteLogin) => void;
  onRemoveCred: (siteUrl: string) => void;
  onChanged: () => void;
  onViewSitePublishes: (siteId: string) => void;
};

type SiteFormState = {
  id: string | null;
  name: string;
  siteUrl: string;
  role: WpSiteRole;
  topic: string;
  note: string;
};

const EMPTY_FORM: SiteFormState = {
  id: null,
  name: "",
  siteUrl: "",
  role: "satellite",
  topic: "",
  note: "",
};

function formatTime(iso: string | null): string {
  if (!iso) return "Chưa kiểm tra";
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

type SiteActionMenuProps = {
  site: WpSite;
  connected: boolean;
  syncingLinks: boolean;
  onSyncLinks: () => void;
  onEdit: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onDelete: () => void;
};

function SiteActionMenu({
  site,
  connected,
  syncingLinks,
  onSyncLinks,
  onEdit,
  onConnect,
  onDisconnect,
  onDelete,
}: SiteActionMenuProps) {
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
      const menuWidth = 208;
      const menuHeight = connected ? 272 : 240;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < menuHeight + 12 && rect.top > menuHeight + 12
          ? rect.top - menuHeight - 6
          : rect.bottom + 6;
      const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12));
      setPos({ top, left });
    }

    updatePosition();

    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handleCloseOnScroll() {
      setOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleCloseOnScroll, true);
    window.addEventListener("resize", handleCloseOnScroll);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleCloseOnScroll, true);
      window.removeEventListener("resize", handleCloseOnScroll);
    };
  }, [open, connected]);

  const itemClass =
    "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-text transition-colors hover:bg-raised";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${button} btn-sm px-2`}
        aria-label={`Thao tác khác cho ${site.name}`}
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
            aria-label={`Menu thao tác ${site.name}`}
            style={{ top: pos.top, left: pos.left }}
            className="fixed z-50 w-52 rounded-xl border border-line bg-surface p-1.5 shadow-lg"
          >
            <a
              role="menuitem"
              href={`${site.siteUrl}/wp-admin/`}
              target="_blank"
              rel="noopener noreferrer"
              className={itemClass}
              onClick={() => setOpen(false)}
            >
              <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M6.5 3.5H3.5v9h9v-3" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Mở WP Admin
            </a>
            <a
              role="menuitem"
              href={`${site.siteUrl}/wp-admin/options-general.php?page=hupuna-seo-bridge`}
              target="_blank"
              rel="noopener noreferrer"
              className={itemClass}
              onClick={() => setOpen(false)}
            >
              <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <circle cx="8" cy="8" r="2.2" />
                <path d="M8 2.2v1.6M8 12.2v1.6M2.2 8h1.6M12.2 8h1.6M3.9 3.9l1.1 1.1M11 11l1.1 1.1M12.1 3.9 11 5M5 11l-1.1 1.1" strokeLinecap="round" />
              </svg>
              Cài đặt Bridge
            </a>
            <button
              type="button"
              role="menuitem"
              disabled={syncingLinks}
              className={`${itemClass} disabled:opacity-50`}
              onClick={() => {
                setOpen(false);
                onSyncLinks();
              }}
            >
              <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M13 8a5 5 0 0 1-8.5 3.5M3 8a5 5 0 0 1 8.5-3.5" strokeLinecap="round" />
                <path d="M11.5 2.5v2.3H9.2M4.5 13.5v-2.3h2.3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {syncingLinks ? "Đang đồng bộ link…" : "Đồng bộ kho link"}
            </button>

            <div className="my-1 border-t border-line" />

            <button
              type="button"
              role="menuitem"
              className={itemClass}
              onClick={() => {
                setOpen(false);
                onEdit();
              }}
            >
              <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M11.3 2.7a1.5 1.5 0 0 1 2.1 2.1L6 12.2 3 13l.8-3 7.5-7.3Z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Sửa thông tin
            </button>
            <button
              type="button"
              role="menuitem"
              className={itemClass}
              onClick={() => {
                setOpen(false);
                onConnect();
              }}
            >
              <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M6.5 9.5 9.5 6.5M5.3 7.2 3.8 8.7a2.5 2.5 0 1 0 3.5 3.5l1.5-1.5M10.7 8.8l1.5-1.5a2.5 2.5 0 1 0-3.5-3.5L7.2 5.3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {connected ? "Đổi tài khoản" : "Kết nối tài khoản"}
            </button>
            {connected && (
              <button
                type="button"
                role="menuitem"
                className={itemClass}
                onClick={() => {
                  setOpen(false);
                  onDisconnect();
                }}
              >
                <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M3 3l10 10M6.2 9.8l-1.7 1.7a2.2 2.2 0 0 1-3.1-3.1l1.7-1.7M9.8 6.2l1.7-1.7a2.2 2.2 0 0 1 3.1 3.1l-1.7 1.7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Ngắt kết nối
              </button>
            )}

            <div className="my-1 border-t border-line" />

            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger transition-colors hover:bg-raised"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Xóa website
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}

export function SitesTab({
  sites,
  loading,
  creds,
  createOpen,
  onCloseCreate,
  onSaveCred,
  onRemoveCred,
  onChanged,
  onViewSitePublishes,
}: Props) {
  const [roleFilter, setRoleFilter] = useState<"all" | WpSiteRole>("all");
  const [query, setQuery] = useState("");
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [checkingAll, setCheckingAll] = useState(false);
  const [syncingLinksId, setSyncingLinksId] = useState<string | null>(null);
  const [syncingAllLinks, setSyncingAllLinks] = useState(false);
  const [syncLinksProgress, setSyncLinksProgress] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [editingModal, setEditingModal] = useState<SiteFormState | null>(null);
  const [createDraft, setCreateDraft] = useState<SiteFormState>(EMPTY_FORM);
  const siteModal = editingModal ?? (createOpen ? createDraft : null);
  const setSiteModal = (next: SiteFormState | null) => {
    if (next === null) {
      setEditingModal(null);
      setCreateDraft(EMPTY_FORM);
      onCloseCreate();
    } else if (editingModal) {
      setEditingModal(next);
    } else {
      setCreateDraft(next);
    }
  };
  const [savingSite, setSavingSite] = useState(false);
  const [siteModalError, setSiteModalError] = useState<string | null>(null);

  const [connectSite, setConnectSite] = useState<WpSite | null>(null);
  const [credUser, setCredUser] = useState("");
  const [credPass, setCredPass] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const [deletingSite, setDeletingSite] = useState<WpSite | null>(null);
  const [deleting, setDeleting] = useState(false);

  const mainCount = sites.filter((s) => s.role === "main").length;
  const satelliteCount = sites.length - mainCount;

  const filtered = sites.filter((site) => {
    if (roleFilter !== "all" && site.role !== roleFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      site.name.toLowerCase().includes(q) ||
      site.siteUrl.toLowerCase().includes(q) ||
      site.topic.toLowerCase().includes(q) ||
      site.note.toLowerCase().includes(q)
    );
  });

  async function persistSiteCheck(site: WpSite) {
    const ping = await pingWpSitePublic(site.siteUrl);
    await callBe(WpSiteSchema, `wordpress/sites/${site.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pluginVersion: ping.pluginActive ? ping.version || "1.0.0" : null,
        rankMath: ping.pluginActive ? ping.rankMath : null,
        forceDraft: ping.pluginActive ? ping.forceDraft : null,
        defaultCategory: ping.pluginActive ? ping.defaultCategory : null,
        lastCheckedAt: new Date().toISOString(),
      }),
    });
    return ping;
  }

  async function handleCheckOne(site: WpSite) {
    setCheckingId(site.id);
    setActionError(null);
    setStatusMessage(null);
    try {
      const ping = await persistSiteCheck(site);
      setStatusMessage(
        ping.pluginActive
          ? `${site.name}: Bridge ${ping.version || "đang bật"}${ping.rankMath ? ", hỗ trợ Rank Math" : ""}.`
          : `${site.name}: Chưa phát hiện plugin Hupuna SEO Tool Bridge.`,
      );
      onChanged();
    } catch (cause) {
      setActionError(errorMessage(cause));
    } finally {
      setCheckingId(null);
    }
  }

  async function handleCheckAll() {
    if (sites.length === 0) return;
    setCheckingAll(true);
    setActionError(null);
    setStatusMessage(null);
    let okCount = 0;
    let failCount = 0;
    for (const site of sites) {
      try {
        await persistSiteCheck(site);
        okCount += 1;
      } catch {
        failCount += 1;
      }
    }
    onChanged();
    setStatusMessage(
      failCount === 0
        ? `Đã kiểm tra xong ${okCount} website.`
        : `Đã kiểm tra ${okCount}/${sites.length} website (${failCount} website không phản hồi CORS hoặc đang tắt Bridge).`,
    );
    setCheckingAll(false);
  }

  async function handleSyncSiteLinks(site: WpSite) {
    setSyncingLinksId(site.id);
    setActionError(null);
    setStatusMessage(null);
    try {
      const res = await callBe(
        SyncSiteLinksResultSchema,
        `wordpress/sites/${encodeURIComponent(site.id)}/sync-links`,
        { method: "POST" },
      );
      setStatusMessage(
        res.usedMainCatalog
          ? `${site.name}: Đang dùng chung kho Catalog chính (${res.total} link).`
          : `${site.name}: Đã đồng bộ ${res.total} link (${res.posts} bài, ${res.pages} trang, ${res.products} sản phẩm).`,
      );
      onChanged();
    } catch (cause) {
      setActionError(errorMessage(cause));
    } finally {
      setSyncingLinksId(null);
    }
  }

  async function handleSyncAllLinks() {
    if (sites.length === 0) return;
    setSyncingAllLinks(true);
    setActionError(null);
    setStatusMessage(null);
    let synced = 0;
    let totalLinks = 0;
    const failedNames: string[] = [];

    try {
      for (let i = 0; i < sites.length; i += 1) {
        const site = sites[i];
        setSyncLinksProgress(`Đang đồng bộ (${i + 1}/${sites.length}): ${site.name}…`);
        try {
          const res = await callBe(
            SyncSiteLinksResultSchema,
            `wordpress/sites/${encodeURIComponent(site.id)}/sync-links`,
            { method: "POST" },
          );
          synced += 1;
          totalLinks += res.total;
        } catch {
          failedNames.push(site.name);
        }
      }
      onChanged();
      setStatusMessage(
        failedNames.length === 0
          ? `Đã đồng bộ kho link cho ${synced} website (${totalLinks.toLocaleString("vi-VN")} link nội bộ sẵn sàng).`
          : `Đã đồng bộ ${synced}/${sites.length} website (${totalLinks.toLocaleString("vi-VN")} link). Không đọc được: ${failedNames.join(", ")}.`,
      );
    } finally {
      setSyncingAllLinks(false);
      setSyncLinksProgress("");
    }
  }

  async function handleSaveSite(event: React.FormEvent) {
    event.preventDefault();
    if (!siteModal) return;
    setSavingSite(true);
    setSiteModalError(null);
    try {
      const cleanUrl = normalizeWpSiteOrigin(siteModal.siteUrl);
      const payload = {
        name: siteModal.name.trim(),
        siteUrl: cleanUrl,
        role: siteModal.role,
        topic: siteModal.topic.trim(),
        note: siteModal.note.trim(),
      };
      const saved = siteModal.id
        ? await callBe(WpSiteSchema, `wordpress/sites/${siteModal.id}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await callBe(WpSiteSchema, "wordpress/sites", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
          });
      setSiteModal(null);
      onChanged();
      // Silently ping newly added site to populate Bridge & Rank Math status
      void persistSiteCheck(saved)
        .then(() => onChanged())
        .catch(() => undefined);
    } catch (cause) {
      setSiteModalError(errorMessage(cause));
    } finally {
      setSavingSite(false);
    }
  }

  async function handleConnectSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!connectSite) return;
    setConnecting(true);
    setConnectError(null);
    try {
      const login: WebsiteLogin = {
        siteUrl: normalizeWpSiteOrigin(connectSite.siteUrl),
        user: credUser.trim(),
        password: credPass.trim(),
      };
      const status = await checkWpPublishLogin(login);
      onSaveCred(login);
      // Save latest Bridge status to DB as well
      await callBe(WpSiteSchema, `wordpress/sites/${connectSite.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          pluginVersion: status.pluginActive ? status.version || "1.1.0" : null,
          rankMath: status.pluginActive ? status.rankMath : null,
          forceDraft: status.pluginActive ? status.forceDraft : null,
          defaultCategory: status.pluginActive ? status.defaultCategory : null,
          lastCheckedAt: new Date().toISOString(),
        }),
      }).catch(() => undefined);
      setStatusMessage(`Đã kết nối ${connectSite.name} bằng tài khoản ${status.userName}.`);
      setConnectSite(null);
      setCredPass("");
      onChanged();
    } catch (cause) {
      setConnectError(errorMessage(cause));
    } finally {
      setConnecting(false);
    }
  }

  async function handleDeleteSite() {
    if (!deletingSite) return;
    setDeleting(true);
    setActionError(null);
    try {
      await callBe(AnySchema, `wordpress/sites/${deletingSite.id}`, { method: "DELETE" });
      setDeletingSite(null);
      onChanged();
    } catch (cause) {
      setActionError(errorMessage(cause));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="card flex flex-col gap-4" aria-label="Danh sách website WordPress">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <input
            type="search"
            className={`${field} max-w-xs`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm tên site, tên miền, chủ đề…"
            aria-label="Tìm kiếm website"
          />
          <div className="segmented" role="group" aria-label="Lọc loại website">
            {(
              [
                ["all", `Tất cả (${sites.length})`],
                ["main", `Web chính (${mainCount})`],
                ["satellite", `Vệ tinh (${satelliteCount})`],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={roleFilter === value}
                onClick={() => setRoleFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={button}
            disabled={syncingAllLinks || sites.length === 0}
            onClick={() => void handleSyncAllLinks()}
          >
            {syncingAllLinks ? syncLinksProgress || "Đang đồng bộ kho link…" : "Đồng bộ kho link"}
          </button>
          <button
            type="button"
            className={button}
            disabled={checkingAll || sites.length === 0}
            onClick={() => void handleCheckAll()}
          >
            {checkingAll ? "Đang kiểm tra…" : "Kiểm tra tất cả"}
          </button>
        </div>
      </div>

      {statusMessage && (
        <p role="status" className="rounded-lg bg-ok/8 px-3 py-2 text-sm text-ok">
          {statusMessage}
        </p>
      )}
      {actionError && <Problem message={actionError} />}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted">
          <Spinner label="Đang tải danh sách website" />
          <span>Đang tải danh sách website…</span>
        </div>
      ) : sites.length === 0 ? (
        <EmptyState
          title="Chưa có website WordPress nào"
          description="Bấm Thêm website ở góc trên để thêm web chính (hupuna.com) và các trang vệ tinh (xopnobochang.com…)."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Không có website phù hợp bộ lọc"
          description="Thử đổi từ khóa tìm kiếm hoặc chọn lại Tất cả."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr>
                <th className="whitespace-nowrap">Website</th>
                <th className="whitespace-nowrap">Chủ đề</th>
                <th className="whitespace-nowrap">Trạng thái</th>
                <th className="whitespace-nowrap">Kết nối</th>
                <th className="whitespace-nowrap text-right">Bài đã đẩy</th>
                <th className="whitespace-nowrap text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((site) => {
                const origin = site.siteUrl.toLowerCase();
                const cred = creds[origin] ?? null;
                const host = (() => {
                  try {
                    return new URL(site.siteUrl).hostname;
                  } catch {
                    return site.siteUrl;
                  }
                })();
                const isBusy = checkingId === site.id || checkingAll;
                const statusDotClass = site.pluginVersion
                  ? "bg-ok"
                  : site.lastCheckedAt
                    ? "bg-warn"
                    : "bg-muted";

                return (
                  <tr key={site.id}>
                    <td className="min-w-[210px] align-middle">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/wordpress/${site.id}`}
                            className="font-semibold text-text hover:text-accent hover:underline"
                            title="Mở trang quản lý bài viết và điểm SEO của website này"
                          >
                            {site.name}
                          </Link>
                          <span className="shrink-0 rounded bg-raised px-1.5 py-0.5 text-xs text-muted">
                            {WP_ROLE_LABEL[site.role]}
                          </span>
                        </div>
                        <a
                          href={site.siteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-fit text-xs text-accent hover:underline"
                        >
                          {host}
                        </a>
                        {site.note && (
                          <p className="line-clamp-1 max-w-[240px] text-xs text-muted" title={site.note}>
                            {site.note}
                          </p>
                        )}
                      </div>
                    </td>

                    <td className="max-w-[260px] align-middle text-sm text-text">
                      {site.topic ? (
                        <p className="line-clamp-2 text-sm text-text" title={site.topic}>
                          {site.topic}
                        </p>
                      ) : (
                        <span className="text-xs text-muted">Chưa ghi</span>
                      )}
                    </td>

                    <td className="min-w-[200px] align-middle">
                      <div className="flex flex-col gap-0.5 text-xs">
                        <span className="inline-flex items-center gap-1.5">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass}`} aria-hidden="true" />
                          {site.pluginVersion ? (
                            <span className="font-medium text-ok">
                              Bridge v{site.pluginVersion}
                              {site.rankMath ? " · Rank Math" : ""}
                            </span>
                          ) : site.lastCheckedAt ? (
                            <span className="font-medium text-warn">Chưa có Bridge</span>
                          ) : (
                            <span className="text-muted">Chưa kiểm tra</span>
                          )}
                        </span>
                        <span className="pl-3.5 text-muted">
                          {site.forceDraft ? "Ép nháp · " : ""}
                          {site.linkCount > 0
                            ? `${site.linkCount} link`
                            : site.linksSyncedAt
                              ? "0 link"
                              : "Chưa đồng bộ link"}
                          {" · "}
                          {formatTime(site.lastCheckedAt)}
                        </span>
                      </div>
                    </td>

                    <td className="min-w-[155px] align-middle">
                      {cred ? (
                        <div className="flex flex-col gap-0.5 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-medium text-ok">
                            <span className="h-2 w-2 shrink-0 rounded-full bg-ok" aria-hidden="true" />
                            <span className="truncate max-w-[130px]" title={cred.user}>
                              {cred.user}
                            </span>
                          </span>
                          <div className="flex items-center gap-2 pl-3.5">
                            <button
                              type="button"
                              className="text-link text-xs"
                              onClick={() => {
                                setConnectError(null);
                                setCredUser(cred.user);
                                setCredPass("");
                                setConnectSite(site);
                              }}
                            >
                              Đổi
                            </button>
                            <span className="text-muted" aria-hidden="true">·</span>
                            <button
                              type="button"
                              className="text-xs text-muted hover:text-danger"
                              onClick={() => onRemoveCred(site.siteUrl)}
                            >
                              Ngắt
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className={`${button} btn-sm whitespace-nowrap`}
                            onClick={() => {
                              setConnectError(null);
                              setCredUser("");
                              setCredPass("");
                              setConnectSite(site);
                            }}
                          >
                            Kết nối
                          </button>
                        </div>
                      )}
                    </td>

                    <td className="whitespace-nowrap align-middle text-right tabular-nums">
                      <Link
                        href={`/wordpress/${site.id}`}
                        className="text-link font-semibold tabular-nums"
                        title="Mở trang quản lý bài viết của website này"
                      >
                        {site.publishedCount}
                      </Link>
                    </td>

                    <td className="whitespace-nowrap align-middle text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          className={`${button} btn-sm whitespace-nowrap`}
                          disabled={isBusy}
                          onClick={() => void handleCheckOne(site)}
                        >
                          {checkingId === site.id ? "Đang kiểm tra…" : "Kiểm tra"}
                        </button>
                        <SiteActionMenu
                          site={site}
                          connected={Boolean(cred)}
                          syncingLinks={syncingLinksId === site.id || syncingAllLinks}
                          onSyncLinks={() => void handleSyncSiteLinks(site)}
                          onEdit={() => {
                            setSiteModalError(null);
                            setEditingModal({
                              id: site.id,
                              name: site.name,
                              siteUrl: site.siteUrl,
                              role: site.role,
                              topic: site.topic,
                              note: site.note,
                            });
                          }}
                          onConnect={() => {
                            setConnectError(null);
                            setCredUser(cred?.user ?? "");
                            setCredPass("");
                            setConnectSite(site);
                          }}
                          onDisconnect={() => onRemoveCred(site.siteUrl)}
                          onDelete={() => setDeletingSite(site)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {siteModal && (
        <Modal
          title={siteModal.id ? "Sửa thông tin website" : "Thêm website WordPress"}
          description="Danh sách website lưu chung cho cả đội ngũ. Mật khẩu ứng dụng sẽ kết nối riêng ở từng máy."
          onClose={() => !savingSite && setSiteModal(null)}
        >
          <form className="mt-4 flex flex-col gap-3" onSubmit={(e) => void handleSaveSite(e)}>
            <label className="flex flex-col gap-1 text-sm">
              Tên website
              <input
                className={field}
                value={siteModal.name}
                onChange={(e) => setSiteModal({ ...siteModal, name: e.target.value })}
                placeholder="VD: Xốp nổ bọc hàng"
                required
              />
            </label>

            <label className="flex flex-col gap-1 text-sm">
              Địa chỉ website (HTTPS)
              <input
                className={field}
                type="url"
                value={siteModal.siteUrl}
                onChange={(e) => setSiteModal({ ...siteModal, siteUrl: e.target.value })}
                placeholder="https://xopnobochang.com"
                required
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                Vai trò website
                <select
                  className={field}
                  value={siteModal.role}
                  onChange={(e) => setSiteModal({ ...siteModal, role: e.target.value as WpSiteRole })}
                >
                  <option value="main">Web chính</option>
                  <option value="satellite">Vệ tinh</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-sm">
                Chủ đề / nhóm hàng phụ trách
                <input
                  className={field}
                  value={siteModal.topic}
                  onChange={(e) => setSiteModal({ ...siteModal, topic: e.target.value })}
                  placeholder="VD: Xốp nổ, màng PE"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-sm">
              Ghi chú cho đội ngũ
              <textarea
                className={field}
                rows={2}
                value={siteModal.note}
                onChange={(e) => setSiteModal({ ...siteModal, note: e.target.value })}
                placeholder="VD: Chỉ đẩy bài blog kiến thức, không đẩy bài giá sỉ"
              />
            </label>

            {siteModalError && <Problem message={siteModalError} />}

            <div className="mt-2 flex justify-end gap-2">
              <button type="button" className={button} disabled={savingSite} onClick={() => setSiteModal(null)}>
                Hủy
              </button>
              <button type="submit" className={primary} disabled={savingSite}>
                {savingSite ? "Đang lưu…" : siteModal.id ? "Lưu thay đổi" : "Thêm website"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {connectSite && (
        <Modal
          title={`Kết nối ${connectSite.name}`}
          description="Mật khẩu ứng dụng chỉ lưu trên trình duyệt máy này, không gửi về máy chủ của tool."
          onClose={() => !connecting && setConnectSite(null)}
        >
          <form className="mt-4 flex flex-col gap-3" onSubmit={(e) => void handleConnectSubmit(e)}>
            <ol className="flex list-decimal flex-col gap-1 rounded-lg bg-raised p-3 pl-7 text-xs text-muted">
              <li>
                Đảm bảo đã cài và bật plugin <code className="font-mono text-text">hupuna-seo-bridge.zip</code> trên{" "}
                <strong className="font-semibold text-text">{new URL(connectSite.siteUrl).hostname}</strong>.
              </li>
              <li>
                <a
                  href={`${connectSite.siteUrl}/wp-admin/authorize-application.php?app_name=Tool+SEO`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent hover:underline"
                >
                  Mở trang tạo Mật khẩu ứng dụng trên WordPress
                </a>{" "}
                (hoặc vào <em>Tài khoản / Hồ sơ / Mật khẩu ứng dụng</em>) rồi dán chuỗi 24 ký tự vào ô dưới.
              </li>
            </ol>

            <label className="flex flex-col gap-1 text-sm">
              Tên đăng nhập WordPress
              <input
                className={field}
                value={credUser}
                onChange={(e) => setCredUser(e.target.value)}
                autoComplete="off"
                required
              />
            </label>

            <label className="flex flex-col gap-1 text-sm">
              Mật khẩu ứng dụng (24 ký tự)
              <input
                className={field}
                type="password"
                value={credPass}
                onChange={(e) => setCredPass(e.target.value)}
                autoComplete="new-password"
                placeholder="xxxx xxxx xxxx xxxx xxxx xxxx"
                required
              />
            </label>

            {connectError && <Problem message={connectError} />}

            <div className="mt-2 flex justify-end gap-2">
              <button type="button" className={button} disabled={connecting} onClick={() => setConnectSite(null)}>
                Hủy
              </button>
              <button type="submit" className={primary} disabled={connecting}>
                {connecting ? "Đang kiểm tra…" : "Lưu kết nối"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deletingSite && (
        <Modal
          title={`Xóa ${deletingSite.name}?`}
          description="Website sẽ bị gỡ khỏi danh sách quản lý. Các bản ghi lịch sử bài đã đẩy trước đây vẫn được giữ lại để tra cứu."
          onClose={() => !deleting && setDeletingSite(null)}
        >
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={button} disabled={deleting} onClick={() => setDeletingSite(null)}>
              Hủy
            </button>
            <button
              type="button"
              className={`${button} text-danger`}
              disabled={deleting}
              onClick={() => void handleDeleteSite()}
            >
              {deleting ? "Đang xóa…" : "Xác nhận xóa"}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
