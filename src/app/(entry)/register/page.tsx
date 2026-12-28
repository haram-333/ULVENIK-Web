"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  registerWithBackend,
  signInWithAppleBackend,
  signInWithGoogleBackend,
  updateBiometricPreference,
} from "@/core/auth/local-auth-service";
import { APP_ROUTES } from "@/core/config/routes";
import {
  evaluatePasswordRules,
  validateEmailAddress,
} from "@/core/domain/auth";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { AuthChrome } from "@/features/auth/AuthChrome";
import { AuthProviderButtons } from "@/features/auth/AuthProviderButtons";
import { BiometricOfferModal } from "@/features/auth/BiometricOfferModal";
import { PasswordField } from "@/features/auth/PasswordField";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [providerNotice, setProviderNotice] = useState<string | null>(null);
  const [showBiometricOffer, setShowBiometricOffer] = useState(false);

  const pwReport = evaluatePasswordRules(password);
  const emailCheck = validateEmailAddress(email);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  const canSubmit =
    fullName.trim().length > 0 &&
    emailCheck.valid &&
    pwReport.isValid &&
    passwordsMatch &&
    agreedTerms &&
    !submitting;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canSubmit) {
      if (!emailCheck.valid) {
        setFormError(emailCheck.error ?? "Enter a valid email address.");
      } else if (!pwReport.isValid) {
        setFormError("Password does not meet all security requirements.");
      } else if (!passwordsMatch) {
        setFormError("Passwords do not match.");
      } else if (!agreedTerms) {
        setFormError("Please agree to the Terms & Conditions and Privacy Policy.");
      }
      return;
    }

    setFormError(null);
    setProviderNotice(null);
    setSubmitting(true);
    try {
      const res = await registerWithBackend({
        fullName,
        email: emailCheck.normalized,
        password,
      });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      if (res.session.emailVerified) {
        router.push(APP_ROUTES.home);
        return;
      }
      setShowBiometricOffer(true);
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
            Create Your Account
          </h1>
          <p className="mt-2 font-inter text-[13px] font-light text-[var(--text-secondary)]">
            Start building your training journey.
          </p>
        </div>

        <Card padding="lg">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <label
                htmlFor="reg-name"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={submitting}
                placeholder="Enter your full name"
                autoComplete="name"
                className="min-h-[48px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none md:text-[14px]"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="reg-email"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Email Address
              </label>
              <input
                id="reg-email"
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
              id="reg-password"
              label="Password"
              value={password}
              onChange={setPassword}
              placeholder="Create a password"
              autoComplete="new-password"
              showStrength
              disabled={submitting}
            />

            <PasswordField
              id="reg-confirm"
              label="Confirm Password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              placeholder="Re-enter your password"
              autoComplete="new-password"
              error={
                confirmPassword.length > 0 && !passwordsMatch
                  ? "Passwords do not match."
                  : undefined
              }
              disabled={submitting}
            />

            <label className="flex cursor-pointer items-start gap-3 pt-1 font-inter text-[12px] leading-[1.55] text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={agreedTerms}
                onChange={(e) => setAgreedTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--border-hairline)] accent-[var(--accent-primary)]"
              />
              <span>
                I agree to the{" "}
                <Link
                  href={APP_ROUTES.terms}
                  className="font-medium text-[var(--accent-mint)] hover:underline"
                >
                  Terms &amp; Conditions
                </Link>{" "}
                and{" "}
                <Link
                  href={APP_ROUTES.privacy}
                  className="font-medium text-[var(--accent-mint)] hover:underline"
                >
                  Privacy Policy
                </Link>
              </span>
            </label>

            {formError ? (
              <p
                key={formError}
                role="alert"
                className="ulv-reveal-down rounded-[10px] border border-[var(--danger-fill)]/50 bg-[var(--danger-fill)]/15 px-3.5 py-2.5 font-inter text-[12px] text-[var(--danger-text)]"
              >
                {formError}
              </p>
            ) : null}

            <Button type="submit" variant="primary" fullWidth disabled={!canSubmit}>
              {submitting ? "Creating account…" : "Create Account"}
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
            Already have an account?{" "}
            <Link
              href={APP_ROUTES.login}
              className="font-medium text-[var(--accent-mint)] hover:underline"
            >
              Log In
            </Link>
          </p>
        </Card>
      </div>

      <BiometricOfferModal
        open={showBiometricOffer}
        onEnable={async () => {
          await updateBiometricPreference(true);
          setShowBiometricOffer(false);
          router.push(APP_ROUTES.verifyEmail);
        }}
        onNotNow={async () => {
          await updateBiometricPreference(false);
          setShowBiometricOffer(false);
          router.push(APP_ROUTES.verifyEmail);
        }}
      />
    </AuthChrome>
  );
}
