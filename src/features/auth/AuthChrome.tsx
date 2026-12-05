"use client";

import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Container } from "@/design-system/components/Container";
import { ThemeSwitchPill } from "@/design-system/components/ThemeSwitchPill";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import {
  PageTransition,
  setNextNavigationDirection,
} from "@/design-system/motion/MotionPrimitives";

export interface AuthChromeProps {
  backHref?: Route;
  onBackClick?: () => void;
  showWatermark?: boolean;
  topLogo?: ReactNode;
  rightAction?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Shared authentication & onboarding layout matching Log In, Create Account & Welcome PDFs:
 * - No bottom navigation bar
 * - Top-left optional Back arrow + top-center brand logo + top-right accessible Theme switcher
 * - Subtle centered oversized mountain/wolf logo watermark behind content
 */
export function AuthChrome({
  backHref,
  onBackClick,
  showWatermark = true,
  topLogo,
  rightAction,
  children,
  footer,
}: AuthChromeProps) {
  return (
    <div className="relative flex min-h-screen w-full flex-col justify-between overflow-x-clip bg-[var(--bg-editorial)] text-[var(--text-primary)]">
      {showWatermark ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
        >
          <BrandLogo
            variant="mountain_svg"
            tone="auto"
            width={620}
            height={280}
            className="h-auto w-[min(86vw,560px)] opacity-[0.045]"
          />
        </div>
      ) : null}

      {/* Top Auth Header */}
      <header className="relative z-10 grid w-full grid-cols-[1fr_auto] items-center gap-3 px-4 py-4 sm:grid-cols-3 sm:px-6 sm:pt-6 md:px-10">
        <div className="flex min-w-0 items-center justify-start">
          {onBackClick ? (
            <button
              type="button"
              onClick={onBackClick}
              aria-label="Back"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] transition-all duration-150 ease-out hover:border-[var(--accent-moss)] hover:bg-[var(--bg-elevated)] active:scale-[0.95]"
            >
              <UlvenikIcon action="action.back" size={18} />
            </button>
          ) : backHref ? (
            <Link
              href={backHref}
              onClick={() => setNextNavigationDirection("back")}
              aria-label="Back"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] transition-all duration-150 ease-out hover:border-[var(--accent-moss)] hover:bg-[var(--bg-elevated)] active:scale-[0.95]"
            >
              <UlvenikIcon action="action.back" size={18} />
            </Link>
          ) : (
            <span className="inline-block h-10 w-10" aria-hidden="true" />
          )}
        </div>

        <div className="hidden items-center justify-center sm:flex">
          {topLogo}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2.5">
          {rightAction}
          <ThemeSwitchPill />
        </div>
      </header>

      {/* Mobile Top-Center Brand Logo (anchored cleanly near top under header controls) */}
      {topLogo ? (
        <div className="relative z-10 flex justify-center px-4 pb-2 pt-2 sm:hidden">
          {topLogo}
        </div>
      ) : null}

      {/* Main Content */}
      <main className="relative z-10 flex flex-1 flex-col justify-center pb-8 pt-2">
        <PageTransition variant="horizontal">
          <Container preset="auth">{children}</Container>
        </PageTransition>
      </main>

      {footer ? (
        <footer className="relative z-10 pb-8 pt-4">{footer}</footer>
      ) : (
        <div className="h-6" aria-hidden="true" />
      )}
    </div>
  );
}
