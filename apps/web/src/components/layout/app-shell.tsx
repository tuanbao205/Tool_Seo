"use client";

import { Activity, ChevronDown, Menu, PlugZap, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ROUTES } from "@/constants/routes";
import { seoApi } from "@/lib/api/seo-api";
import { activeLabels, modules, navigation } from "./app-navigation";
import styles from "./app-shell.module.css";

function BrandMark() {
  return (
    <div className={styles.brandMark} aria-label="Hupuna">
      <Activity size={24} />
    </div>
  );
}

export function AppShell({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const operations = useQuery({
    queryKey: ["operations"],
    queryFn: seoApi.getOperations,
    staleTime: 30_000,
  });
  const connectors = operations.data?.connectors ?? [];
  const configured = connectors.filter(
    (connector) => connector.state === "active",
  ).length;

  return (
    <div className={styles.shell}>
      <div
        className={`${styles.navigationShell} ${isMenuOpen ? styles.navigationOpen : ""}`}
      >
        <nav className={styles.moduleRail} aria-label="Nhóm công cụ">
          <Link href={ROUTES.OVERVIEW} className={styles.logo}>
            <BrandMark />
          </Link>
          {modules.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === ROUTES.RESEARCH
                ? pathname === ROUTES.RESEARCH || pathname === ROUTES.STRATEGY
                : pathname === item.href;
            return (
              <Link
                key={item.label}
                href={item.href}
                className={styles.moduleItem}
                data-active={active}
                title={item.label}
                onClick={() => setIsMenuOpen(false)}
              >
                <Icon size={20} />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </nav>

        <aside className={styles.toolPanel} aria-label="Công cụ SEO">
          <div className={styles.toolPanelHeader}>
            <div>
              <strong>SEO</strong>
              <small>Hupuna Intelligence</small>
            </div>
            <button
              type="button"
              aria-label="Đóng menu"
              onClick={() => setIsMenuOpen(false)}
            >
              <X size={18} />
            </button>
          </div>
          <div className={styles.project}>
            <span>BH</span>
            <div>
              <strong>Bao bì Hupuna</strong>
              <small>hupuna.com.vn</small>
            </div>
            <ChevronDown size={15} />
          </div>
          <nav className={styles.toolNavigation} aria-label="Điều hướng SEO">
            {navigation.map((group, index) => (
              <section key={group.label ?? index}>
                {group.label ? <h2>{group.label}</h2> : null}
                {group.items.map((item) => (
                  <Link
                    key={item.label}
                    href={item.href}
                    data-active={activeLabels[pathname] === item.label}
                    onClick={() => setIsMenuOpen(false)}
                  >
                    {item.label}
                    {item.badge ? <em>{item.badge}</em> : null}
                  </Link>
                ))}
              </section>
            ))}
          </nav>
          <footer className={styles.sourceStatus}>
            <PlugZap size={15} />
            <span>
              <strong>
                {configured}/{connectors.length || "—"} nguồn hoạt động
              </strong>
              <small>Operations registry</small>
            </span>
          </footer>
        </aside>
      </div>

      {isMenuOpen ? (
        <button
          type="button"
          className={styles.backdrop}
          aria-label="Đóng menu"
          onClick={() => setIsMenuOpen(false)}
        />
      ) : null}

      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <button
            type="button"
            className={styles.menuButton}
            aria-label="Mở menu"
            onClick={() => setIsMenuOpen(true)}
          >
            <Menu size={21} />
          </button>
          <label className={styles.toolSearch}>
            <Search size={17} />
            <span className="srOnly">Chuyển đến công cụ</span>
            <input placeholder="Chuyển đến công cụ…" />
          </label>
          <nav aria-label="Liên kết tài khoản">
            <Link className={styles.volumeCta} href={ROUTES.OPERATIONS}>
              Kết nối nguồn volume
            </Link>
            <Link href={ROUTES.OVERVIEW}>Trợ giúp</Link>
            <Link href={ROUTES.OVERVIEW}>Doanh nghiệp</Link>
          </nav>
          <div className={styles.profileMenu}>
            <button
              type="button"
              aria-label="Mở hồ sơ"
              aria-expanded={isProfileOpen}
              onClick={() => setIsProfileOpen((value) => !value)}
            >
              N
            </button>
            {isProfileOpen ? (
              <div className={styles.profileDropdown}>
                <strong>Nguyễn Minh Anh</strong>
                <small>Workspace owner</small>
                <Link href={ROUTES.OPERATIONS}>Quản lý tích hợp</Link>
                <Link href={ROUTES.OVERVIEW}>Thông tin tài khoản</Link>
                <button type="button" onClick={() => setIsProfileOpen(false)}>
                  Đóng
                </button>
              </div>
            ) : null}
          </div>
        </header>
        <main id="main-content" className={styles.main}>
          {children}
        </main>
      </div>
    </div>
  );
}
