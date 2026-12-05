"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ADMIN_ROUTES, APP_ROUTES } from "@/core/config/routes";
import { canAccessAdminPortal } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { SyncStatusBadge } from "@/design-system/components/SyncStatusBadge";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import type { UlvenikIconName } from "@/design-system/icons/types";
import {
  PageTransition,
  setNextNavigationDirection,
} from "@/design-system/motion/MotionPrimitives";
import { useUlvenikTheme } from "@/design-system/providers/ThemeProvider";

type AdminNavHref = (typeof ADMIN_ROUTES)[keyof typeof ADMIN_ROUTES];

interface AdminNavItem {
  readonly href: AdminNavHref;
  readonly label: string;
  readonly icon: UlvenikIconName;
}

const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { href: ADMIN_ROUTES.dashboard, label: "System Overview", icon: "progress" },
  { href: ADMIN_ROUTES.users, label: "Users & Packs", icon: "dogs" },
  { href: ADMIN_ROUTES.support, label: "Support Tickets", icon: "health" },
  { href: ADMIN_ROUTES.bugs, label: "Bug Reports", icon: "exercises" },
  { href: ADMIN_ROUTES.featureRequests, label: "Feature Requests", icon: "goals" },
  { href: ADMIN_ROUTES.featureFlags, label: "Feature Flags", icon: "skills" },
  { href: ADMIN_ROUTES.releases, label: "Releases & Help", icon: "training" },
  { href: ADMIN_ROUTES.monitoring, label: "Monitoring & Sync", icon: "training_time" },
  { href: ADMIN_ROUTES.auditLogs, label: "Audit Log", icon: "history" },
];

/**
 * Isolated Administrative Portal Shell (Backend Architecture Parts 4, 5, 7, 8).
 * Includes full responsive mobile drawer navigation (<768px) + persistent desktop sidebar (>=768px).
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme } = useUlvenikTheme();
  const accountCtx = useActiveAccountContext();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const currentRole = accountCtx.account?.role ?? "user";
  const hasAccess = canAccessAdminPortal(currentRole);

  const isActive = (href: string) =>
    href === ADMIN_ROUTES.dashboard
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const navContent = (onNavigate?: () => void) => (
    <>
      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
        {ADMIN_NAV_ITEMS.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => {
                setNextNavigationDirection("up");
                onNavigate?.();
              }}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[44px] items-center gap-3 rounded-[10px] px-3.5 py-2 font-inter text-[13px] font-medium transition-all duration-150 active:scale-[0.97] ${
                active
                  ? "bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              }`}
            >
              <UlvenikIcon name={item.icon} size={18} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-[var(--border-hairline)] p-4">
        <Link
          href={APP_ROUTES.home}
          onClick={onNavigate}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
        >
          <UlvenikIcon name="back" size={16} />
          <span>Back to App</span>
        </Link>
      </div>
    </>
  );

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop / Tablet Sidebar (>=768px) */}
      <aside
        aria-label="Administrative Portal Navigation"
        className="fixed inset-y-0 start-0 z-40 hidden w-[256px] flex-col border-e border-[var(--border-hairline)] bg-[var(--bg-deep)] md:flex"
      >
        <div className="flex h-[68px] items-center border-b border-[var(--border-hairline)] px-5">
          <Link
            href={ADMIN_ROUTES.dashboard}
            className="inline-flex items-center gap-2.5"
          >
            <BrandLogo
              variant="mountain_svg"
              tone={resolvedTheme === "light" ? "dark" : "light"}
              width={40}
              height={18}
              priority
              className="h-[18px] w-auto"
            />
            <div>
              <p className="font-barlow text-[17px] font-extrabold uppercase leading-none tracking-[0.1em] text-[var(--text-primary)]">
                ULVENIK
              </p>
              <p className="mt-0.5 font-barlow text-[11px] font-semibold uppercase leading-none tracking-[0.2em] text-[var(--accent-mint)]">
                Admin Portal
              </p>
            </div>
          </Link>
        </div>

        {navContent()}
      </aside>

      {/* Mobile Slide-Over Admin Navigation (<768px) */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation menu"
        >
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="ulv-backdrop-in fixed inset-0 bg-black/60 backdrop-blur-xs"
          />
          <div className="ulv-drawer-in relative z-10 flex h-full w-[272px] max-w-[82vw] flex-col border-e border-[var(--border-hairline)] bg-[var(--bg-deep)]">
            <div className="flex h-[68px] items-center justify-between border-b border-[var(--border-hairline)] px-5">
              <span className="font-barlow text-[16px] font-extrabold uppercase tracking-[0.14em] text-[var(--text-primary)]">
                Admin Menu
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-all duration-150 hover:border-[var(--accent-moss)] active:scale-[0.94]"
                aria-label="Close menu"
              >
                <UlvenikIcon name="back" size={18} />
              </button>
            </div>
            {navContent(() => setMobileMenuOpen(false))}
          </div>
        </div>
      ) : null}

      {/* Main Admin Content */}
      <div className="flex min-h-screen min-w-0 flex-col md:ps-[256px]">
        <header className="sticky top-0 z-30 flex h-[68px] w-full items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/92 px-4 backdrop-blur-md sm:px-6 md:px-10 lg:px-12">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open admin menu"
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] md:hidden"
            >
              <UlvenikIcon name="list_view" size={18} />
            </button>
            <span className="truncate rounded-md border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/15 px-2.5 py-1 font-barlow text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-mint)]">
              Administration Service
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2.5 py-1 font-inter text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-secondary)] sm:inline-flex">
              {hasAccess ? `Role: ${currentRole}` : `Restricted (${currentRole})`}
            </span>
            <SyncStatusBadge compactOnMobile />
          </div>
        </header>

        <main className="min-w-0 flex-1 py-6 md:py-8">
          <PageTransition variant="up">{children}</PageTransition>
        </main>
      </div>
    </div>
  );
}
