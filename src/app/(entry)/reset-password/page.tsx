"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { evaluatePasswordRules } from "@/core/domain/auth";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import {
  AnimatedSwap,
  AnimatedText,
} from "@/design-system/motion/MotionPrimitives";
import { AuthChrome } from "@/features/auth/AuthChrome";
import { PasswordField } from "@/features/auth/PasswordField";

export default function CreateNewPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [updated, setUpdated] = useState(false);

  const report = evaluatePasswordRules(password);
  const matches = password.length > 0 && password === confirmPassword;
  const canUpdate = report.isValid && matches;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canUpdate) return;
    setUpdated(true);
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
            <AnimatedText transitionKey={updated ? "updated" : "form"}>
              {updated ? "Password Updated" : "Create New Password"}
            </AnimatedText>
          </h1>
        </div>

        <Card padding="lg">
          <AnimatedSwap
            transitionKey={updated ? "updated" : "form"}
            direction={updated ? "scale" : "back"}
          >
            {updated ? (
              <div className="space-y-4 text-center">
                <p className="font-inter text-[13px] font-light leading-[1.6] text-[var(--text-secondary)]">
                  Your new password has been validated. Sign in with your updated
                  credentials.
                </p>
                <Link
                  href={APP_ROUTES.login}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)] transition-all duration-150 hover:bg-[var(--accent-primary-hover)] active:scale-[0.98]"
                >
                  Back to Login
                </Link>
              </div>
            ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <PasswordField
                id="reset-new-pw"
                label="New Password"
                value={password}
                onChange={setPassword}
                placeholder="Enter new password"
                autoComplete="new-password"
                showStrength
              />

              <PasswordField
                id="reset-confirm-pw"
                label="Confirm Password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                placeholder="Re-enter your new password"
                autoComplete="new-password"
                error={
                  confirmPassword.length > 0 && !matches
                    ? "Passwords do not match."
                    : undefined
                }
              />

              <Button type="submit" variant="primary" fullWidth disabled={!canUpdate}>
                Update Password
              </Button>
            </form>
            )}
          </AnimatedSwap>
        </Card>
      </div>
    </AuthChrome>
  );
}
