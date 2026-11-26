"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ADMIN_ROUTES, APP_ROUTES } from "@/core/config/routes";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { SyncStatusBadge } from "@/design-system/components/SyncStatusBadge";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import type { UlvenikIconName } from "@/design-system/icons/types";
import { useUlvenikTheme } from "@/design-system/providers/ThemeProvider";

interface AdminNavItem {
  readonly href: string;
  readonly label: string;
  readonly icon: UlvenikIconName;
}

const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { href: ADMIN_ROUTES.dashboard, label: "System Overview", icon: "progress" },
  { href: ADMIN_ROUTES.users, label: "Users & Packs", icon: "dogs" },
  { href: ADMIN_ROUTES.support, label: "Support & Bugs", icon: "health" },
  { href: ADMIN_ROUTES.featureRequests, label: "Feature Requests", icon: "goals" },
  { href: ADMIN_ROUTES.featureFlags, label: "Feature Flags", icon: "skills" },
  { href: ADMIN_ROUTES.releases, label: "Releases & Help", icon: "training" },
  { href: ADMIN_ROUTES.monitoring, label: "Monitoring & Sync", icon: "training_time" },
  { href: ADMIN_ROUTES.auditLogs, label: "Audit Log", icon: "history" },
];

/**
 * Strictly isolated Administrative Portal Shell (Backend Architecture Parts 4, 5, 7, 8).
 * Lives under src/admin/ + src/app/admin/ so zero admin code leaks into customer bundles.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme } = useUlvenikTheme();

  const isActive = (href: string) =>
    href === ADMIN_ROUTES.dashboard
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Admin Sidebar (>=768px) */}
      <aside
        aria-label="Administrative Portal Navigation"
        className="fixed inset-y-0 start-0 z-40 hidden w-[256px] flex-col border-e border-[var(--border-hairline)] bg-[var(--bg-deep)] md:flex"
      >
        <div className="flex h-[72px] items-center justify-between border-b border-[var(--border-hairline)] px-5">
          <Link
            href={ADMIN_ROUTES.dashboard}
            className="inline-flex items-center gap-2.5"
          >
            <BrandLogo
              variant="mountain_svg"
              tone={resolvedTheme === "light" ? "dark" : "light"}
              width={40}
              height={18}
              className="h-[18px] w-auto"
            />
            <div>
              <p className="font-barlow text-[17px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-primary)] leading-none">
                ULVENIK
              </p>
              <p className="mt-0.5 font-barlow text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--accent-mint)] leading-none">
                Admin Portal
              </p>
            </div>
          </Link>
        </div>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
          {ADMIN_NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[42px] items-center gap-3 rounded-[10px] px-3.5 py-2 font-inter text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <UlvenikIcon name={item.icon} size={18} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--border-hairline)] p-4">
          <Link
            href={APP_ROUTES.home}
            className="flex min-h-[40px] items-center justify-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
          >
            <UlvenikIcon name="back" size={16} />
            <span>Back to Workspace</span>
          </Link>
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <div className="flex min-h-screen flex-col md:ps-[256px]">
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/92 px-6 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <span className="rounded-md border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/15 px-2.5 py-1 font-barlow text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-mint)]">
              Administration Service
            </span>
            <span className="hidden font-inter text-[12px] text-[var(--text-muted)] sm:inline">
              Isolated Route Chunk • Read-Only Audit Boundary
            </span>
          </div>

          <div className="flex items-center gap-3">
            <SyncStatusBadge />
            <Link
              href={APP_ROUTES.home}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 py-1.5 font-inter text-[12px] text-[var(--text-secondary)] md:hidden"
            >
              <UlvenikIcon name="back" size={14} />
              <span>Workspace</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 py-6 md:py-8">{children}</main>
      </div>
    </div>
  );
}
