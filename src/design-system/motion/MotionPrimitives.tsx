"use client";

import type { Route } from "next";
import Link, { type LinkProps } from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useState,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";

export type NavDirection = "forward" | "back" | "up" | "fade";
export type PageTransitionVariant = NavDirection | "horizontal";

interface NavigationHint {
  readonly dir: NavDirection;
  readonly fromPath: string;
  readonly expiresAt: number;
}

let pendingNavHint: NavigationHint | null = null;
let popstateBound = false;

export function isReducedMotionActive(): boolean {
  if (typeof window === "undefined") return false;
  return (
    document.documentElement.dataset.reduceMotion === "true" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function ensurePopstateListener(): void {
  if (typeof window === "undefined" || popstateBound) return;
  popstateBound = true;
  window.addEventListener(
    "popstate",
    () => {
      pendingNavHint = {
        dir: "back",
        fromPath: "__popstate__",
        expiresAt: Date.now() + 1500,
      };
    },
    { passive: true },
  );
}

/**
 * Hint the upcoming client route navigation direction ("back", "forward", or "up").
 * Idempotent across StrictMode double-renders and safe for SSR/hydration.
 */
export function setNextNavigationDirection(dir: NavDirection): void {
  if (typeof window === "undefined") return;
  ensurePopstateListener();
  pendingNavHint = {
    dir,
    fromPath: window.location.pathname,
    expiresAt: Date.now() + 1500,
  };
}

function resolveInitialDirection(
  fallback: NavDirection,
  currentPath: string,
): NavDirection {
  if (typeof window === "undefined") return fallback;
  ensurePopstateListener();
  if (!pendingNavHint) return fallback;
  if (Date.now() > pendingNavHint.expiresAt) return fallback;
  if (pendingNavHint.fromPath === currentPath) return fallback;
  return pendingNavHint.dir;
}

const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

const ROUTE_CLASS_BY_DIR: Record<NavDirection, string> = {
  forward: "ulv-route-forward",
  back: "ulv-route-back",
  up: "ulv-route-up",
  fade: "ulv-fade-in",
};

function PageTransitionInner({
  variant,
  routeKey,
  className = "",
  children,
}: {
  variant: NavDirection;
  routeKey: string;
  className?: string;
  children: ReactNode;
}) {
  const [direction] = useState<NavDirection>(() =>
    resolveInitialDirection(variant, routeKey),
  );

  useEffect(() => {
    if (
      pendingNavHint &&
      pendingNavHint.fromPath !== routeKey &&
      Date.now() <= pendingNavHint.expiresAt
    ) {
      pendingNavHint = null;
    }
  }, [routeKey]);

  return (
    <div
      data-transition-dir={direction}
      className={`${ROUTE_CLASS_BY_DIR[direction]} ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Pure-GPU CSS route transition starting from frame 0 with zero JS blur/re-layout jank
 * and zero sticky-position interference once settled.
 */
export function PageTransition({
  transitionKey,
  variant = "forward",
  className = "",
  children,
}: {
  transitionKey?: string;
  variant?: PageTransitionVariant;
  className?: string;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const effectiveKey = transitionKey ?? pathname;
  const resolvedFallback: NavDirection =
    variant === "horizontal" ? "forward" : variant;

  return (
    <div className={`w-full overflow-x-clip ${className}`}>
      <PageTransitionInner
        key={effectiveKey}
        routeKey={effectiveKey}
        variant={resolvedFallback}
      >
        {children}
      </PageTransitionInner>
    </div>
  );
}

export type SwapDirection = "forward" | "back" | "rise" | "fade" | "scale";

const SWAP_CLASS_BY_DIR: Record<SwapDirection, string> = {
  forward: "ulv-step-forward",
  back: "ulv-step-back",
  rise: "ulv-fade-rise",
  fade: "ulv-fade-in",
  scale: "ulv-scale-confirm",
};

/**
 * Crisp GPU transition wrapper for tabs, view toggles, and confirmation screens.
 */
export function AnimatedSwap({
  transitionKey,
  direction = "rise",
  className = "",
  children,
}: {
  transitionKey: string | number;
  direction?: SwapDirection;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div key={String(transitionKey)} className={`${SWAP_CLASS_BY_DIR[direction]} ${className}`}>
      {children}
    </div>
  );
}

/**
 * Crisp subtle opacity + nudge transition when meaningful text/status changes occur.
 */
export function AnimatedText({
  transitionKey,
  as = "span",
  className = "",
  children,
}: {
  transitionKey: string | number;
  as?: "span" | "p" | "div";
  className?: string;
  children: ReactNode;
}) {
  if (as === "p") {
    return (
      <p key={String(transitionKey)} className={`ulv-text-change ${className}`}>
        {children}
      </p>
    );
  }
  if (as === "div") {
    return (
      <div key={String(transitionKey)} className={`ulv-text-change ${className}`}>
        {children}
      </div>
    );
  }
  return (
    <span key={String(transitionKey)} className={`ulv-text-change ${className}`}>
      {children}
    </span>
  );
}

/**
 * Clean GPU masked slide-up headline reveal without blur/font-snap artifacts.
 */
export function KineticHeadline({
  text,
  transitionKey,
  as = "h1",
  className = "",
}: {
  text: string;
  transitionKey?: string | number;
  as?: "h1" | "h2";
  className?: string;
}) {
  const Tag = as;
  return (
    <Tag key={String(transitionKey ?? text)} className={`ulv-fade-rise ${className}`}>
      {text}
    </Tag>
  );
}

/**
 * Lightweight display wrapper for numeric KPI metrics without distracting 0-flash jitter.
 */
export function AnimatedNumber({
  value,
  suffix = "",
  className = "",
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  return (
    <span className={className}>
      {value}
      {suffix}
    </span>
  );
}

/**
 * Interruptible CSS-composited sliding indicator pill/underline bar across tab/segmented lists.
 */
export function useSlidingIndicator(
  containerRef: React.RefObject<HTMLElement | null>,
  indicatorRef: React.RefObject<HTMLElement | null>,
  activeKey: string | number,
  deps: readonly unknown[] = [],
) {
  useIsoLayoutEffect(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator) return;

    const activeEl = container.querySelector<HTMLElement>(
      `[data-sliding-item="${CSS.escape(String(activeKey))}"]`,
    );
    if (!activeEl) {
      indicator.style.opacity = "0";
      return;
    }

    const left = activeEl.offsetLeft;
    const width = activeEl.offsetWidth;

    if (indicator.dataset.ready !== "1") {
      indicator.style.transition = "none";
      indicator.style.width = `${width}px`;
      indicator.style.transform = `translate3d(${left}px, 0, 0)`;
      indicator.style.opacity = "1";
      indicator.dataset.ready = "1";
      void indicator.offsetWidth;
      indicator.style.transition = "";
      return;
    }

    indicator.style.opacity = "1";
    indicator.style.width = `${width}px`;
    indicator.style.transform = `translate3d(${left}px, 0, 0)`;
  }, [activeKey, ...deps]);
}

export function SkeletonBlock({
  className = "h-12 w-full rounded-[12px]",
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={`ulv-skeleton rounded-[12px] ${className}`}
      {...rest}
    />
  );
}

/**
 * Client Link wrapper usable from Server Components to hint directional route transitions.
 */
export function DirectionLink<T extends string = string>({
  direction = "forward",
  onClick,
  href,
  children,
  ...rest
}: Omit<LinkProps<T>, "href"> & {
  href: Route;
  direction?: NavDirection;
  className?: string;
  "aria-label"?: string;
  children: ReactNode;
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <Link
      href={href}
      onClick={(e) => {
        setNextNavigationDirection(direction);
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}
