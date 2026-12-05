"use client";

import Link from "next/link";
import { useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { setNextNavigationDirection } from "@/design-system/motion/MotionPrimitives";
import { AuthChrome } from "@/features/auth/AuthChrome";
import { AuthProviderButtons } from "@/features/auth/AuthProviderButtons";

export default function WelcomePage() {
  const [providerMessage, setProviderMessage] = useState<string | null>(null);

  const handleProviderNotice = (provider: "Apple" | "Google") => {
    setProviderMessage(
      `Continue with ${provider} requires live OAuth configuration on your authentication backend. Use Create Account or Log In with email meanwhile.`,
    );
  };

  return (
    <AuthChrome
      topLogo={
        <BrandLogo
          variant="stack"
          tone="auto"
          width={150}
          height={102}
          priority
          className="h-auto w-[136px] sm:w-[144px]"
        />
      }
      footer={
        <div className="flex flex-wrap items-center justify-center gap-4 px-6 font-inter text-[12px] text-[var(--text-muted)]">
          <span className="font-barlow font-semibold uppercase tracking-[0.22em] text-[var(--accent-mint)]">
            TRAIN • RECORD • PROGRESS
          </span>
          <span aria-hidden="true">•</span>
          <Link href={APP_ROUTES.privacy} className="hover:text-[var(--text-primary)]">
            Privacy Policy
          </Link>
          <Link href={APP_ROUTES.terms} className="hover:text-[var(--text-primary)]">
            Terms &amp; Conditions
          </Link>
        </div>
      }
    >
      <div className="flex flex-col items-center text-center">
        <h1 className="font-barlow text-[42px] font-extrabold uppercase leading-[0.95] text-[var(--text-primary)] sm:text-[52px]">
          Every Session Counts.
        </h1>

        <p className="mt-3 max-w-[440px] font-inter text-[14px] font-light leading-[1.65] text-[var(--text-secondary)]">
          Your training journey, all in one place.
        </p>

        <div className="mt-8 flex w-full flex-col gap-3.5">
          <Link
            href={APP_ROUTES.register}
            onClick={() => setNextNavigationDirection("forward")}
            className="flex min-h-[48px] w-full items-center justify-center rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)] transition-all duration-150 ease-out hover:bg-[var(--accent-primary-hover)] active:scale-[0.98]"
          >
            Create Account
          </Link>
          <Link
            href={APP_ROUTES.login}
            onClick={() => setNextNavigationDirection("forward")}
            className="flex min-h-[48px] w-full items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-5 font-inter text-[14px] font-medium text-[var(--text-primary)] transition-all duration-150 ease-out hover:border-[var(--accent-moss)] hover:bg-[var(--bg-elevated)] active:scale-[0.98]"
          >
            Log In
          </Link>
        </div>

        <div className="w-full">
          <AuthProviderButtons
            dividerLabel="Or continue with"
            onAppleClick={() => handleProviderNotice("Apple")}
            onGoogleClick={() => handleProviderNotice("Google")}
          />
        </div>

        {providerMessage ? (
          <p
            key={providerMessage}
            role="status"
            className="ulv-reveal-down mt-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 py-2.5 text-left font-inter text-[12px] leading-[1.55] text-[var(--text-secondary)]"
          >
            {providerMessage}
          </p>
        ) : null}
      </div>
    </AuthChrome>
  );
}
