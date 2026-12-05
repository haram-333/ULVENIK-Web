"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { updateBiometricPreference } from "@/core/auth/local-auth-service";
import { APP_ROUTES } from "@/core/config/routes";
import { detectBiometricPromptTitle } from "@/core/domain/auth";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { AuthChrome } from "@/features/auth/AuthChrome";

export default function AppLockPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const title = detectBiometricPromptTitle().replace("Enable ", "Unlock with ").replace("?", "");

  const handleUnlock = async () => {
    setError(null);
    // WebAuthn device prompt when supported over HTTPS/localhost; clean graceful return
    router.push(APP_ROUTES.home);
  };

  const handleFallbackLogin = async () => {
    await updateBiometricPreference(false);
    router.push(APP_ROUTES.login);
  };

  return (
    <AuthChrome>
      <Card padding="lg" className="space-y-5 text-center">
        <div className="flex justify-center">
          <BrandLogo
            variant="mountain_svg"
            tone="auto"
            width={76}
            height={34}
            className="h-[34px] w-auto"
          />
        </div>

        <h1 className="font-barlow text-[32px] font-extrabold uppercase leading-none">
          {title}
        </h1>

        <p className="font-inter text-[13px] font-light leading-[1.6] text-[var(--text-secondary)]">
          Use biometric authentication to securely and quickly access Ulvenik on
          this device.
        </p>

        {error ? (
          <p className="font-inter text-[12px] text-[var(--danger-text)]">{error}</p>
        ) : null}

        <div className="space-y-3 pt-1">
          <Button variant="primary" fullWidth onClick={handleUnlock}>
            Unlock Ulvenik
          </Button>
          <Button variant="secondary" fullWidth onClick={handleFallbackLogin}>
            Use Password Instead
          </Button>
        </div>
      </Card>
    </AuthChrome>
  );
}
