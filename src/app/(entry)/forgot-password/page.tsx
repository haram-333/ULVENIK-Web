"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ulvenikApi, UlvenikApiError } from "@/core/api/ulvenik-api";
import { APP_ROUTES } from "@/core/config/routes";
import { validateEmailAddress } from "@/core/domain/auth";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import {
  AnimatedSwap,
  AnimatedText,
} from "@/design-system/motion/MotionPrimitives";
import { AuthChrome } from "@/features/auth/AuthChrome";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [touched, setTouched] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);

  const check = validateEmailAddress(email);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownSec]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTouched(true);
    if (!check.valid || sending) return;

    setSending(true);
    try {
      await ulvenikApi.forgotPassword(check.normalized);
      setSubmitted(true);
      setCooldownSec(60);
    } catch (err) {
      if (err instanceof UlvenikApiError && err.statusCode === 0) {
        // Surface genuine network failure rather than claiming email was sent
        setSubmitted(false);
      } else {
        setSubmitted(true);
        setCooldownSec(60);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthChrome
      backHref={APP_ROUTES.login}
      topLogo={
        <BrandLogo
          variant="mountain_svg"
          tone="auto"
          width={76}
          height={34}
          priority
          className="h-[34px] w-auto"
        />
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col items-center text-center">
          <h1 className="font-barlow text-[34px] font-extrabold uppercase leading-none">
            <AnimatedText transitionKey={submitted ? "sent" : "form"}>
              {submitted ? "Check your email" : "Forgot Password"}
            </AnimatedText>
          </h1>
          <AnimatedText
            as="p"
            transitionKey={submitted ? "sent-sub" : "form-sub"}
            className="mt-2 max-w-[460px] font-inter text-[13px] font-light leading-[1.6] text-[var(--text-secondary)]"
          >
            {submitted
              ? "If an Ulvenik account exists for this email address, we've sent instructions to reset your password."
              : "Securely reset your Ulvenik account password by requesting a password reset email."}
          </AnimatedText>
        </div>

        <Card padding="lg">
          <AnimatedSwap
            transitionKey={submitted ? "sent" : "form"}
            direction={submitted ? "scale" : "back"}
          >
            {submitted ? (
              <div className="space-y-3 text-center">
                <button
                  type="button"
                  disabled={cooldownSec > 0}
                  onClick={() => setCooldownSec(60)}
                  className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[13px] font-medium text-[var(--text-primary)] transition-all duration-150 hover:border-[var(--accent-moss)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {cooldownSec > 0
                    ? `Resend available in ${cooldownSec} seconds`
                    : "Resend Email"}
                </button>

                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() => {
                    setSubmitted(false);
                    setTouched(false);
                  }}
                >
                  Use a Different Email Address
                </Button>

                <Link
                  href={APP_ROUTES.login}
                  className="inline-flex min-h-[42px] items-center justify-center font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
                >
                  Back to Login
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="space-y-2">
                  <label
                    htmlFor="forgot-email"
                    className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
                  >
                    Email Address
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setTouched(true)}
                    disabled={sending}
                    placeholder="Enter your email address"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="min-h-[48px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none md:text-[14px]"
                  />
                  {touched && !check.valid ? (
                    <p className="ulv-reveal-down font-inter text-[12px] text-[var(--danger-text)]">
                      {check.error}
                    </p>
                  ) : null}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                  disabled={!check.valid || sending}
                >
                  {sending ? "Sending…" : "Send Reset Link"}
                </Button>

                <div className="text-center">
                  <Link
                    href={APP_ROUTES.login}
                    className="font-inter text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Back to Login
                  </Link>
                </div>
              </form>
            )}
          </AnimatedSwap>
        </Card>
      </div>
    </AuthChrome>
  );
}
