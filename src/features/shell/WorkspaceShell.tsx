"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { SyncStatusBadge } from "@/design-system/components/SyncStatusBadge";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import type { UlvenikActionKey } from "@/design-system/icons/types";
import { useUlvenikTheme } from "@/design-system/providers/ThemeProvider";

interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly actionIcon: UlvenikActionKey;
}

/**
 * Strictly ONLY the 5 canonical navigation destinations defined in Master Navigation Spec.
 * Sport & Trainer workspaces unlock contextually inside Dogs, Start Session, and More.
 */
const CANONICAL_NAV_ITEMS: readonly NavItem[] = [
  { href: APP_ROUTES.home, label: "Home", actionIcon: "nav.home" },
  { href: APP_ROUTES.dogs, label: "Dogs", actionIcon: "nav.dogs" },
  { href: APP_ROUTES.training, label: "Training", actionIcon: "nav.training" },
  { href: APP_ROUTES.timeline, label: "Timeline", actionIcon: "nav.timeline" },
  { href: APP_ROUTES.more, label: "More", actionIcon: "nav.more" },
];

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useUlvenikTheme();

  const isRouteActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop (>=1024px full sidebar) & Tablet (768-1023px compact rail) Left Navigation */}
      <aside
        aria-label="Primary Workspace Navigation"
        className="fixed inset-y-0 start-0 z-40 hidden border-e border-[var(--border-hairline)] bg-[var(--bg-deep)] md:flex md:w-[76px] md:flex-col lg:w-[244px]"
      >
        {/* Top Brand Anchor */}
        <div className="flex h-[72px] items-center justify-center border-b border-[var(--border-hairline)] px-4 lg:justify-start lg:px-6">
          <Link
            href={APP_ROUTES.home}
            className="inline-flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-mint)] rounded-sm"
            aria-label="ULVENIK Home"
          >
            <BrandLogo
              variant="mountain_svg"
              tone={resolvedTheme === "light" ? "dark" : "light"}
              width={46}
              height={22}
              priority
              className="h-[22px] w-auto"
            />
            <span className="hidden font-barlow text-[20px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-primary)] lg:inline">
              ULVENIK
            </span>
          </Link>
        </div>

        {/* 5 Canonical Nav Links */}
        <nav className="flex flex-1 flex-col gap-1.5 p-3 lg:p-4">
          {CANONICAL_NAV_ITEMS.map((item) => {
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                title={item.label}
                className={`group flex min-h-[46px] items-center justify-center gap-3.5 rounded-[12px] px-3 py-2.5 font-inter text-[14px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-mint)] lg:justify-start lg:px-4 ${
                  active
                    ? "bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <UlvenikIcon action={item.actionIcon} size={20} />
                <span className="hidden lg:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Bottom Sidebar Footer */}
        <div className="hidden border-t border-[var(--border-hairline)] p-4 lg:flex lg:flex-col lg:gap-2">
          <p className="font-barlow text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--accent-mint)]">
            Train. Record. Progress.
          </p>
          <button
            type="button"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
            className="inline-flex min-h-[38px] items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 py-1.5 font-inter text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
          >
            <span>Theme</span>
            <span className="uppercase tracking-[0.06em] text-[var(--accent-mint)]">
              {resolvedTheme}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex min-h-screen flex-col pb-[76px] md:pb-0 md:ps-[76px] lg:ps-[244px]">
        {/* Persistent Top Utility Header */}
        <header className="sticky top-0 z-30 flex h-[68px] w-full items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/92 px-6 backdrop-blur-md md:px-10">
          {/* Mobile Brand Mark */}
          <div className="flex items-center gap-3 md:hidden">
            <Link href={APP_ROUTES.home} aria-label="ULVENIK Home">
              <BrandLogo
                variant="mountain_svg"
                tone={resolvedTheme === "light" ? "dark" : "light"}
                width={52}
                height={24}
                className="h-[24px] w-auto"
              />
            </Link>
          </div>

          <div className="hidden items-center gap-3 md:flex">
            <SyncStatusBadge />
          </div>

          {/* Right Quick Actions (Search, Notifications, Avatar -> More) */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="md:hidden">
              <SyncStatusBadge />
            </div>

            <Link
              href={APP_ROUTES.search}
              aria-label="Global Search"
              title="Search (⌘K)"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
            >
              <UlvenikIcon action="action.search" size={18} />
            </Link>

            <Link
              href={APP_ROUTES.notifications}
              aria-label="Notifications"
              title="Notifications"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
            >
              <UlvenikIcon action="meta.notifications" size={18} />
            </Link>

            <Link
              href={APP_ROUTES.more}
              aria-label="Account & More Settings"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--accent-primary)] font-barlow text-[15px] font-bold uppercase tracking-wider text-[var(--text-on-accent)] transition-opacity hover:opacity-90"
            >
              U
            </Link>
          </div>
        </header>

        <main className="flex-1 py-6 md:py-8">{children}</main>
      </div>

      {/* Mobile Sticky 5-Tab Bottom Navigation Bar (<768px) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid h-[68px] grid-cols-5 border-t border-[var(--border-hairline)] bg-[var(--bg-deep)]/95 px-2 backdrop-blur-md md:hidden"
      >
        {CANONICAL_NAV_ITEMS.map((item) => {
          const active = isRouteActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-1 rounded-[10px] py-1 font-inter text-[11px] font-medium transition-colors ${
                active
                  ? "text-[var(--accent-mint)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <UlvenikIcon action={item.actionIcon} size={20} />
              <span className="leading-none">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
