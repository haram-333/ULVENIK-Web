"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import {
  useActiveAccountContext,
  useUnreadNotificationCount,
} from "@/core/repositories/account-repository";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { SyncStatusBadge } from "@/design-system/components/SyncStatusBadge";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import type { UlvenikActionKey } from "@/design-system/icons/types";
import {
  PageTransition,
  setNextNavigationDirection,
  useSlidingIndicator,
} from "@/design-system/motion/MotionPrimitives";
import { useUlvenikTheme } from "@/design-system/providers/ThemeProvider";
import { useUlvenikTranslations } from "@/features/i18n/useTranslation";

type WorkspaceNavHref =
  | typeof APP_ROUTES.home
  | typeof APP_ROUTES.dogs
  | typeof APP_ROUTES.training
  | typeof APP_ROUTES.timeline
  | typeof APP_ROUTES.more;

interface NavItem {
  readonly href: WorkspaceNavHref;
  readonly label: string;
  readonly actionIcon: UlvenikActionKey;
}

/**
 * Strictly ONLY the 5 canonical navigation tabs from the PDF specifications:
 * Home | Dogs | Training | Timeline | More.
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
  const router = useRouter();
  const { resolvedTheme, setTheme } = useUlvenikTheme();
  const { dict } = useUlvenikTranslations();
  const accountCtx = useActiveAccountContext();
  const unreadCount = useUnreadNotificationCount(accountCtx.ownerUserId);

  const navLabelByHref: Record<WorkspaceNavHref, string> = {
    [APP_ROUTES.home]: dict.navHome,
    [APP_ROUTES.dogs]: dict.navDogs,
    [APP_ROUTES.training]: dict.navTraining,
    [APP_ROUTES.timeline]: dict.navTimeline,
    [APP_ROUTES.more]: dict.navMore,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        router.push(APP_ROUTES.search);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);

  const isRouteActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);
  const mobileNavRef = useRef<HTMLElement | null>(null);
  const mobileNavIndicatorRef = useRef<HTMLSpanElement | null>(null);
  const activeMobileNavHref =
    CANONICAL_NAV_ITEMS.find((item) => isRouteActive(item.href))?.href ?? "";
  useSlidingIndicator(
    mobileNavRef,
    mobileNavIndicatorRef,
    activeMobileNavHref,
    [pathname],
  );

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop (>=1024px sidebar) & Tablet (768-1023px compact rail) */}
      <aside
        aria-label="Primary Workspace Navigation"
        className="fixed inset-y-0 start-0 z-40 hidden border-e border-[var(--border-hairline)] bg-[var(--bg-deep)] md:flex md:w-[76px] md:flex-col lg:w-[244px]"
      >
        <div className="flex h-[68px] items-center justify-center border-b border-[var(--border-hairline)] px-4 lg:justify-start lg:px-6">
          <Link
            href={APP_ROUTES.home}
            className="inline-flex items-center gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-mint)]"
            aria-label="ULVENIK Home"
          >
            <BrandLogo
              variant="mountain_svg"
              tone={resolvedTheme === "light" ? "dark" : "light"}
              width={44}
              height={20}
              priority
              className="h-[20px] w-auto"
            />
            <span className="hidden font-barlow text-[20px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-primary)] lg:inline">
              ULVENIK
            </span>
          </Link>
        </div>

        <nav className="flex flex-1 flex-col gap-1.5 p-3 lg:p-4">
          {CANONICAL_NAV_ITEMS.map((item) => {
            const active = isRouteActive(item.href);
            const label = navLabelByHref[item.href];
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={() => setNextNavigationDirection("up")}
                aria-current={active ? "page" : undefined}
                title={label}
                className={`group flex min-h-[46px] items-center justify-center gap-3.5 rounded-[12px] px-3 py-2.5 font-inter text-[14px] font-medium transition-all duration-200 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-mint)] lg:justify-start lg:px-4 ${
                  active
                    ? "bg-[var(--accent-primary)] text-[var(--text-on-accent)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <UlvenikIcon action={item.actionIcon} size={20} />
                <span className="hidden lg:inline">{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden border-t border-[var(--border-hairline)] p-4 lg:flex lg:flex-col lg:gap-2">
          <p className="font-barlow text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--accent-mint)]">
            Train. Record. Progress.
          </p>
          <button
            type="button"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
            className="inline-flex min-h-[40px] items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 py-1.5 font-inter text-[12px] font-medium text-[var(--text-secondary)] transition-all duration-150 hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)] active:scale-[0.97]"
          >
            <span>Theme</span>
            <span className="uppercase tracking-[0.06em] text-[var(--accent-mint)]">
              {resolvedTheme}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex min-h-screen min-w-0 flex-col pb-[112px] md:pb-8 md:ps-[76px] lg:ps-[244px]">
        <header className="sticky top-0 z-30 flex h-[68px] w-full items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/92 px-4 backdrop-blur-md sm:px-6 md:px-10 lg:px-12">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden md:hidden">
            <Link
              href={APP_ROUTES.home}
              aria-label="ULVENIK Home"
              className="inline-flex min-w-0 max-w-full items-center"
            >
              <BrandLogo
                variant="wordmark"
                tone={resolvedTheme === "light" ? "dark" : "light"}
                width={96}
                height={24}
                priority
                className="h-[18px] w-auto max-w-[125px] object-left sm:h-[22px] sm:max-w-[155px]"
              />
            </Link>
          </div>

          <div className="hidden items-center gap-3 md:flex">
            <SyncStatusBadge />
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <div className="md:hidden">
              <SyncStatusBadge compactOnMobile />
            </div>

            <Link
              href={APP_ROUTES.search}
              onClick={() => setNextNavigationDirection("forward")}
              aria-label="Search"
              title="Search"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)] transition-all duration-150 hover:border-[var(--accent-moss)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.95]"
            >
              <UlvenikIcon action="action.search" size={18} />
            </Link>

            <Link
              href={APP_ROUTES.notifications}
              onClick={() => setNextNavigationDirection("forward")}
              aria-label="Notifications"
              title="Notifications"
              className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)] transition-all duration-150 hover:border-[var(--accent-moss)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.95]"
            >
              <UlvenikIcon action="meta.notifications" size={18} />
              {unreadCount > 0 ? (
                <span
                  aria-label={`${unreadCount} unread notifications`}
                  className="ulv-scale-confirm absolute end-2 top-2 h-2 w-2 rounded-full bg-[var(--accent-mint)]"
                />
              ) : null}
            </Link>

            <Link
              href={APP_ROUTES.more}
              onClick={() => setNextNavigationDirection("up")}
              aria-label="Account"
              title={accountCtx.displayName || "Account"}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--accent-primary)] font-barlow text-[15px] font-bold uppercase tracking-wider text-[var(--text-on-accent)] transition-all duration-150 hover:opacity-90 active:scale-[0.95]"
            >
              {accountCtx.initials}
            </Link>
          </div>
        </header>

        <main className="min-w-0 flex-1 py-6 md:py-8">
          <PageTransition variant="forward">{children}</PageTransition>
        </main>
      </div>

      {/* Mobile Sticky 5-Tab Bottom Navigation Bar (<768px) */}
      <nav
        ref={mobileNavRef}
        aria-label="Mobile Bottom Navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid h-[68px] grid-cols-5 border-t border-[var(--border-hairline)] bg-[var(--bg-deep)]/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <span
          ref={mobileNavIndicatorRef}
          aria-hidden="true"
          className="ulv-sliding-indicator pointer-events-none absolute top-0 start-0 h-[2.5px] rounded-full bg-[var(--accent-mint)] opacity-0"
        />
        {CANONICAL_NAV_ITEMS.map((item) => {
          const active = isRouteActive(item.href);
          const label = navLabelByHref[item.href];
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              data-sliding-item={item.href}
              onClick={() => setNextNavigationDirection("up")}
              aria-current={active ? "page" : undefined}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-[10px] px-1 py-1 font-inter text-[11px] font-medium transition-all duration-150 active:scale-[0.94] ${
                active
                  ? "text-[var(--accent-mint)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <UlvenikIcon action={item.actionIcon} size={20} />
              <span className="max-w-full truncate leading-none">
                {label}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
