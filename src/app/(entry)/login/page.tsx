"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  signInWithAppleBackend,
  signInWithEmailBackend,
  signInWithGoogleBackend,
  updateBiometricPreference,
} from "@/core/auth/local-auth-service";
import { APP_ROUTES } from "@/core/config/routes";
import { validateEmailAddress } from "@/core/domain/auth";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { AuthChrome } from "@/features/auth/AuthChrome";
import { AuthProviderButtons } from "@/features/auth/AuthProviderButtons";
import { BiometricOfferModal } from "@/features/auth/BiometricOfferModal";
import { PasswordField } from "@/features/auth/PasswordField";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [providerNotice, setProviderNotice] = useState<string | null>(null);
  const [showBiometricOffer, setShowBiometricOffer] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setProviderNotice(null);

    const check = validateEmailAddress(email);
    if (!check.valid) {
      setFormError(check.error ?? "Enter a valid email address.");
      return;
    }
    if (!password) {
      setFormError("Please enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await signInWithEmailBackend({ email: check.normalized, password });
      if (!res.ok) {
        if (res.code === "EMAIL_NOT_VERIFIED") {
          router.push(APP_ROUTES.verifyEmail);
          return;
        }
        setFormError(res.error);
        return;
      }

      if (!res.session.emailVerified) {
        router.push(APP_ROUTES.verifyEmail);
        return;
      }
      if (!res.session.biometricOffered) {
        setShowBiometricOffer(true);
        return;
      }
      router.push(APP_ROUTES.home);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthChrome
      backHref={APP_ROUTES.welcome}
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
          <h1 className="font-barlow text-[36px] font-extrabold uppercase leading-none text-[var(--text-primary)]">
            Welcome back
          </h1>
          <p className="mt-2 font-inter text-[13px] font-light text-[var(--text-secondary)]">
            Sign in to your Ulvenik account
          </p>
        </div>

        <Card padding="lg">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <label
                htmlFor="login-email"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                placeholder="Enter your email address"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                className="min-h-[48px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none md:text-[14px]"
              />
            </div>

            <PasswordField
              id="login-password"
              label="Password"
              value={password}
              onChange={setPassword}
              placeholder="Enter your password"
              autoComplete="current-password"
              disabled={submitting}
            />

            <div className="flex justify-end">
              <Link
                href={APP_ROUTES.forgotPassword}
                className="font-inter text-[12px] font-medium text-[var(--accent-mint)] hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            {formError ? (
              <p
                key={formError}
                role="alert"
                className="ulv-reveal-down rounded-[10px] border border-[var(--danger-fill)]/50 bg-[var(--danger-fill)]/15 px-3.5 py-2.5 font-inter text-[12px] text-[var(--danger-text)]"
              >
                {formError}
              </p>
            ) : null}

            <Button type="submit" variant="primary" fullWidth disabled={submitting}>
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <AuthProviderButtons
            dividerLabel="or"
            disabled={submitting}
            onAppleClick={async () => {
              setFormError(null);
              setProviderNotice(null);
              setSubmitting(true);
              try {
                const res = await signInWithAppleBackend();
                if (!res.ok) {
                  setFormError(res.error);
                  return;
                }
                router.push(APP_ROUTES.home);
              } finally {
                setSubmitting(false);
              }
            }}
            onGoogleClick={async () => {
              setFormError(null);
              setProviderNotice(null);
              setSubmitting(true);
              try {
                const res = await signInWithGoogleBackend();
                if (!res.ok) {
                  setFormError(res.error);
                  return;
                }
                router.push(APP_ROUTES.home);
              } finally {
                setSubmitting(false);
              }
            }}
          />

          {providerNotice ? (
            <p
              key={providerNotice}
              role="status"
              className="ulv-reveal-down mt-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[12px] text-[var(--text-secondary)]"
            >
              {providerNotice}
            </p>
          ) : null}

          <p className="mt-6 text-center font-inter text-[13px] text-[var(--text-secondary)]">
            New to Ulvenik?{" "}
            <Link
              href={APP_ROUTES.register}
              className="font-medium text-[var(--accent-mint)] hover:underline"
            >
              Create an account
            </Link>
          </p>
        </Card>
      </div>

      <BiometricOfferModal
        open={showBiometricOffer}
        onEnable={async () => {
          await updateBiometricPreference(true);
          setShowBiometricOffer(false);
          router.push(APP_ROUTES.home);
        }}
        onNotNow={async () => {
          await updateBiometricPreference(false);
          setShowBiometricOffer(false);
          router.push(APP_ROUTES.home);
        }}
      />
    </AuthChrome>
  );
}
