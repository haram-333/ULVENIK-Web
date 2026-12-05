"use client";

import { detectBiometricPromptTitle } from "@/core/domain/auth";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";

export interface BiometricOfferModalProps {
  open: boolean;
  onEnable: () => void;
  onNotNow: () => void;
}

/**
 * First-time sign-in prompt offering optional local biometric/passkey unlock
 * (Log In & Create Account PDFs).
 */
export function BiometricOfferModal({
  open,
  onEnable,
  onNotNow,
}: BiometricOfferModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="biometric-offer-title"
      className="ulv-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <Card padding="lg" className="ulv-modal-in w-full max-w-[540px] space-y-5">
        <h2
          id="biometric-offer-title"
          className="font-barlow text-[26px] font-extrabold uppercase leading-tight text-[var(--text-primary)]"
        >
          {detectBiometricPromptTitle()}
        </h2>
        <p className="font-inter text-[13px] font-light leading-[1.6] text-[var(--text-secondary)]">
          Use biometric authentication to securely and quickly access Ulvenik on
          this device.
        </p>

        <div className="flex flex-col gap-2.5 pt-2 sm:flex-row-reverse">
          <Button variant="primary" onClick={onEnable} fullWidth>
            Enable
          </Button>
          <Button variant="secondary" onClick={onNotNow} fullWidth>
            Not Now
          </Button>
        </div>
      </Card>
    </div>
  );
}
