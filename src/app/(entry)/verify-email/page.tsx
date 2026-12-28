"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  refreshVerificationBackend,
  resendVerificationBackend,
} from "@/core/auth/local-auth-service";
import { APP_ROUTES } from "@/core/config/routes";
import { readLocalSession } from "@/core/domain/auth";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { AnimatedText } from "@/design-system/motion/MotionPrimitives";
import { AuthChrome } from "@/features/auth/AuthChrome";

export default function VerifyEmailPage() {
  const router = useRouter();
  const [email] = useState<string>(
    () => readLocalSession()?.email ?? "your email address",
  );
  const [cooldownSec, setCooldownSec] = useState(60);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownSec]);

  const handleCheckVerification = async () => {
    const res = await refreshVerificationBackend();
    if (!res.verified) {
      setStatusMessage(
        res.error ??
          "Your email is not verified yet. Please click the verification link in your inbox first.",
      );
      return;
    }
    setVerified(true);
    setStatusMessage("Email verified. Continuing to your workspace…");
    window.setTimeout(() => {
      router.push(APP_ROUTES.home);
    }, 350);
  };

  const handleResend = async () => {
    if (cooldownSec > 0) return;
    setCooldownSec(60);
    const res = await resendVerificationBackend();
    setStatusMessage(res.message);
  };

  return (
    <AuthChrome backHref={APP_ROUTES.register}>
      <Card padding="lg" className="space-y-5 text-center">
        <p className="mx-auto w-fit border-b border-[var(--accent-primary)]/60 pb-1 font-barlow text-[12px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-mint)]">
          <AnimatedText transitionKey={verified ? "verified" : "waiting"}>
            {verified ? "Verified" : "Waiting for Verification"}
          </AnimatedText>
        </p>

        <h1 className="font-barlow text-[32px] font-extrabold uppercase leading-none">
          Verify Email Address
        </h1>

        <p className="font-inter text-[13px] font-light leading-[1.65] text-[var(--text-secondary)]">
          We&apos;ve sent a verification email to{" "}
          <span className="font-medium text-[var(--text-primary)]">{email}</span>.
          Check both your inbox and spam folder.
        </p>

        {statusMessage ? (
          <p
            key={statusMessage}
            role="status"
            className="ulv-reveal-down rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[12px] text-[var(--text-secondary)]"
          >
            {statusMessage}
          </p>
        ) : null}

        <div className="space-y-3 pt-1">
          <a
            href="mailto:"
            className="flex min-h-[48px] w-full items-center justify-center rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)] transition-all duration-150 hover:bg-[var(--accent-primary-hover)] active:scale-[0.98]"
          >
            Open Email App
          </a>

          <Button variant="secondary" fullWidth onClick={handleCheckVerification}>
            I&apos;ve Verified My Email
          </Button>

          <button
            type="button"
            disabled={cooldownSec > 0}
            onClick={handleResend}
            className="flex min-h-[44px] w-full items-center justify-center rounded-[12px] border border-[var(--border-hairline)] px-4 font-inter text-[13px] font-medium text-[var(--text-secondary)] transition-all duration-150 hover:text-[var(--text-primary)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cooldownSec > 0
              ? `Resend Verification Email (${cooldownSec}s)`
              : "Resend Verification Email"}
          </button>

          <button
            type="button"
            onClick={() => router.push(APP_ROUTES.register)}
            className="inline-flex min-h-[40px] items-center justify-center font-inter text-[12px] font-medium text-[var(--accent-mint)] hover:underline"
          >
            Use a Different Email Address
          </button>
        </div>
      </Card>
    </AuthChrome>
  );
}
