"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ONBOARDING_SEEN_KEY } from "@/core/auth/local-auth-service";
import { APP_ROUTES } from "@/core/config/routes";
import { readLocalSession } from "@/core/domain/auth";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Button } from "@/design-system/components/Button";
import { Container } from "@/design-system/components/Container";
import { ThemeSwitchPill } from "@/design-system/components/ThemeSwitchPill";

/**
 * Splash / Boot Gate (Loading_Onboarding_Sign_In PDF specification):
 * Displays approved Ulvenik logo, "Train. Record. Progress.", and "Loading Ulvenik…"
 * with no artificial delay and a clear retry option on storage failure.
 */
export default function LoadingBootPage() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  const resolveDestination = useCallback(() => {
    setFailed(false);
    try {
      const session = readLocalSession();
      if (session) {
        if (session.biometricEnabled) {
          router.replace(APP_ROUTES.lock);
          return;
        }
        router.replace(APP_ROUTES.home);
        return;
      }

      const onboardingSeen =
        typeof window !== "undefined" &&
        window.localStorage.getItem(ONBOARDING_SEEN_KEY) === "1";

      router.replace(onboardingSeen ? APP_ROUTES.welcome : APP_ROUTES.onboarding);
    } catch {
      setFailed(true);
    }
  }, [router]);

  useEffect(() => {
    const id = window.requestAnimationFrame(resolveDestination);
    return () => window.cancelAnimationFrame(id);
  }, [resolveDestination]);

  return (
    <main className="relative flex min-h-screen w-full flex-col justify-between bg-[var(--bg-editorial)] text-[var(--text-primary)]">
      <div className="flex justify-end px-4 py-4 sm:px-6 md:px-10">
        <ThemeSwitchPill />
      </div>

      <Container preset="auth" className="ulv-fade-rise flex flex-1 flex-col items-center justify-center text-center">
        <BrandLogo
          variant="stack"
          tone="auto"
          width={168}
          height={116}
          priority
          className="h-auto w-[156px]"
        />
        <p className="mt-8 w-fit border-b border-[var(--accent-primary)]/60 pb-1 font-barlow text-[13px] font-semibold uppercase tracking-[0.38em] text-[var(--accent-mint)]">
          Train. Record. Progress.
        </p>

        {failed ? (
          <div className="ulv-reveal-down mt-6 flex flex-col items-center gap-3">
            <p className="font-inter text-[13px] text-[var(--danger-text)]">
              Unable to initialise local storage.
            </p>
            <Button variant="secondary" onClick={resolveDestination}>
              Retry
            </Button>
          </div>
        ) : (
          <div className="mt-6 flex items-center gap-2.5 text-[var(--text-muted)]">
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--border-hairline)] border-t-[var(--accent-mint)]"
            />
            <p className="font-inter text-[13px] font-light">Loading Ulvenik…</p>
          </div>
        )}
      </Container>

      <div className="h-12" aria-hidden="true" />
    </main>
  );
}
