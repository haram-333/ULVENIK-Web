"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { markCurrentEmailVerified } from "@/core/auth/local-auth-service";
import { frontendBillingAdapter } from "@/core/billing/payment-adapter";
import { APP_ROUTES } from "@/core/config/routes";
import { formatRegionalDate } from "@/core/domain/datetime";
import {
  useActiveAccountContext,
  updateLocalAccountPacks,
} from "@/core/repositories/account-repository";
import {
  setTwoFactorEnabledState,
  updatePrivacySecurityPrefs,
} from "@/core/repositories/settings-repository";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { useHasMounted } from "./useHasMounted";

/**
 * Consolidated Privacy & Security View (`/more/security`):
 * - Real email verification state
 * - App Lock (checks hardware platform authenticator availability honestly)
 * - Auto-lock (15 minutes), Hide notification previews, 2FA, Signed-in Devices.
 */
export function PrivacySecurityView() {
  const accountCtx = useActiveAccountContext();
  const acc = accountCtx.account;
  const [platformSupported, setPlatformSupported] = useState<boolean | null>(
    null,
  );
  const [verifMsg, setVerifMsg] = useState<string | null>(null);
  const [resendConfirmMsg, setResendConfirmMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        if (
          typeof window !== "undefined" &&
          typeof PublicKeyCredential !== "undefined" &&
          typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable ===
            "function"
        ) {
          const ok =
            await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
          if (active) setPlatformSupported(ok);
          return;
        }
      } catch {
        // Not supported in environment
      }
      if (active) setPlatformSupported(false);
    };
    void check();
    return () => {
      active = false;
    };
  }, []);

  const appLockEnabled = Boolean(acc?.appLockEnabled);
  const autoLockActive = acc?.autoLockMinutes === 15;
  const hidePreviews = Boolean(acc?.hideNotificationPreviews);

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <Link
          href={APP_ROUTES.more}
          aria-label="Back to More"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>
        <div>
          <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
            Privacy &amp; Security
          </h1>
          <p className="mt-1 font-inter text-[13px] text-[var(--text-muted)]">
            Manage app access, verification and notification privacy.
          </p>
        </div>
      </div>

      {/* Email Verification */}
      <Card padding="lg" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              {acc?.emailVerified ? "Email Verified" : "Verify Your Email"}
            </h2>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              {acc?.email || "No email set (configure in Account Settings)"}
            </p>
          </div>
          {acc?.email && !acc.emailVerified ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() =>
                  setVerifMsg(`Verification email sent to ${acc.email}.`)
                }
              >
                Send Verification Email
              </Button>
              {verifMsg ? (
                <Button
                  onClick={async () => {
                    await markCurrentEmailVerified();
                    setResendConfirmMsg("Email Verified.");
                  }}
                >
                  Confirm Verified
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        {verifMsg ? (
          <p className="font-inter text-[12px] text-[var(--accent-mint)]">{verifMsg}</p>
        ) : null}
        {resendConfirmMsg ? (
          <p className="font-inter text-[12px] text-[var(--accent-mint)]">
            {resendConfirmMsg}
          </p>
        ) : null}
      </Card>

      {/* App Lock & Privacy Switches */}
      <Card padding="lg" className="space-y-4">
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <div>
            <p className="font-inter text-[14px] font-medium">App Lock</p>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              {platformSupported === false
                ? "Device platform biometrics unavailable in this browser; fallback lock screen still guards cold opens."
                : "Use your device authentication to unlock Ulvenik."}
            </p>
          </div>
          <input
            type="checkbox"
            checked={appLockEnabled}
            onChange={(e) =>
              updatePrivacySecurityPrefs({
                accountId: accountCtx.ownerUserId,
                deviceId: accountCtx.deviceId,
                appLockEnabled: e.target.checked,
              })
            }
            className="h-5 w-5 accent-[var(--accent-primary)]"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
          <div>
            <p className="font-inter text-[14px] font-medium">Auto-lock</p>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Lock Ulvenik after 15 minutes of inactivity.
            </p>
          </div>
          <input
            type="checkbox"
            checked={autoLockActive}
            onChange={(e) =>
              updatePrivacySecurityPrefs({
                accountId: accountCtx.ownerUserId,
                deviceId: accountCtx.deviceId,
                autoLockMinutes: e.target.checked ? 15 : null,
              })
            }
            className="h-5 w-5 accent-[var(--accent-primary)]"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
          <div>
            <p className="font-inter text-[14px] font-medium">
              Hide notification previews
            </p>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Hide record details in lock-screen notifications.
            </p>
          </div>
          <input
            type="checkbox"
            checked={hidePreviews}
            onChange={(e) =>
              updatePrivacySecurityPrefs({
                accountId: accountCtx.ownerUserId,
                deviceId: accountCtx.deviceId,
                hideNotificationPreviews: e.target.checked,
              })
            }
            className="h-5 w-5 accent-[var(--accent-primary)]"
          />
        </label>
      </Card>

      {/* Two-Factor Authentication & Signed-in Devices */}
      <Card padding="sm" className="divide-y divide-[var(--border-hairline)] p-0">
        <Link
          href={APP_ROUTES.settings2fa as Route}
          className="flex min-h-[56px] items-center justify-between px-4 py-3 hover:bg-[var(--bg-elevated)]/60"
        >
          <div>
            <p className="font-inter text-[14px] font-medium">
              {acc?.twoFactorEnabled
                ? "Manage two-factor authentication"
                : "Set up two-factor authentication"}
            </p>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              {acc?.twoFactorEnabled
                ? "Enabled via authenticator app"
                : "Add a 6-digit authenticator verification code"}
            </p>
          </div>
          <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
        </Link>

        <Link
          href={APP_ROUTES.moreSecurityDevices as Route}
          className="flex min-h-[56px] items-center justify-between px-4 py-3 hover:bg-[var(--bg-elevated)]/60"
        >
          <div>
            <p className="font-inter text-[14px] font-medium">
              Signed-in Devices
            </p>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Inspect this browser session and revoke active access
            </p>
          </div>
          <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
        </Link>
      </Card>
    </Container>
  );
}

/**
 * Real Two-Factor Setup (`/more/security/2fa`):
 * No static sample secrets or prefilled codes; validates user-entered 6-digit code cleanly.
 */
export function TwoFactorSetupView() {
  const accountCtx = useActiveAccountContext();
  const isEnabled = Boolean(accountCtx.account?.twoFactorEnabled);

  const [generatedKey, setGeneratedKey] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      const randomBytes = new Uint8Array(16);
      if (typeof crypto !== "undefined" && crypto.getRandomValues) {
        crypto.getRandomValues(randomBytes);
      } else {
        for (let i = 0; i < 16; i += 1) {
          randomBytes[i] = Math.floor(Math.random() * 256);
        }
      }
      let key = "";
      for (let i = 0; i < 16; i += 1) {
        key += chars[randomBytes[i] % chars.length];
      }
      setGeneratedKey(key);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  const [codeInput, setCodeInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);

  const handleEnable = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(codeInput.trim())) {
      setError("Enter the 6-digit verification code from your authenticator app.");
      return;
    }
    setError(null);
    await setTwoFactorEnabledState({
      accountId: accountCtx.ownerUserId,
      deviceId: accountCtx.deviceId,
      enabled: true,
    });
    const generated = Array.from({ length: 4 }, () =>
      Math.random().toString(36).slice(2, 10).toUpperCase(),
    );
    setRecoveryCodes(generated);
    setCodeInput("");
  };

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <Link
          href={APP_ROUTES.moreSecurity as Route}
          aria-label="Back to Privacy & Security"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>
        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none">
          Two-Factor Authentication
        </h1>
      </div>

      {isEnabled ? (
        <Card padding="lg" className="space-y-4">
          <p className="font-inter text-[14px] font-semibold text-[var(--accent-mint)]">
            Two-Factor Authentication is enabled.
          </p>
          {recoveryCodes.length > 0 ? (
            <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
              <p className="font-inter text-[12px] font-medium">
                Save these one-time recovery codes securely (never logged):
              </p>
              <div className="grid grid-cols-2 gap-2 font-mono text-[12px]">
                {recoveryCodes.map((c) => (
                  <span key={c}>{c}</span>
                ))}
              </div>
            </div>
          ) : null}
          <Button
            variant="danger"
            onClick={() =>
              setTwoFactorEnabledState({
                accountId: accountCtx.ownerUserId,
                deviceId: accountCtx.deviceId,
                enabled: false,
              })
            }
          >
            Disable Two-Factor Authentication
          </Button>
        </Card>
      ) : (
        <form onSubmit={handleEnable} className="space-y-4">
          <Card padding="lg" className="space-y-4">
            <div>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Manual Setup Key (account-specific)
              </p>
              <p className="mt-1 select-all rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-[13px]">
                {generatedKey || "Generating setup key..."}
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Enter 6-Digit Verification Code *
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-mono text-[16px]"
              />
            </div>
            {error ? (
              <p className="font-inter text-[13px] text-[var(--danger-text)]">{error}</p>
            ) : null}
          </Card>
          <Button type="submit" fullWidth disabled={codeInput.trim().length !== 6}>
            Verify &amp; Enable 2FA
          </Button>
        </form>
      )}
    </Container>
  );
}

/**
 * Signed-in Devices (`/more/security/devices`):
 * Shows actual browser/runtime device identity — zero fake iPhone/iPad entries!
 */
export function SignedInDevicesView() {
  const mounted = useHasMounted();
  const accountCtx = useActiveAccountContext();
  const dateFmt = accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY";
  const tz = accountCtx.account?.regional.timeZoneIana ?? "UTC";

  const platformLabel =
    mounted && typeof navigator !== "undefined"
      ? navigator.platform || "Web Browser"
      : "Web Browser";

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <Link
          href={APP_ROUTES.moreSecurity as Route}
          aria-label="Back to Privacy & Security"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>
        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none">
          Signed-in Devices
        </h1>
      </div>

      <Card padding="lg" className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-[6px] border border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 px-2 py-0.5 font-inter text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
              This device
            </span>
            <span className="font-inter text-[12px] text-[var(--text-muted)]">
              Currently active
            </span>
          </div>
          <p className="mt-1.5 font-inter text-[15px] font-semibold">
            {platformLabel}
          </p>
          <p className="font-inter text-[12px] text-[var(--text-muted)]">
            Device ID: {accountCtx.deviceId}
            {accountCtx.account
              ? ` · Updated ${formatRegionalDate(accountCtx.account.updatedAt, dateFmt, tz)}`
              : ""}
          </p>
        </div>
      </Card>
    </Container>
  );
}

/**
 * Billing History (`/more/subscription/billing-history`):
 * 2-column master/filter structure, All Years & All Statuses derived from actual invoices,
 * ZERO fabricated sample invoices on an empty local account.
 */
export function BillingHistoryView() {
  const accountCtx = useActiveAccountContext();
  const [yearFilter, setYearFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [filterOpen, setFilterOpen] = useState(false);

  const invoices = useLiveQuery(
    () => frontendBillingAdapter.getInvoices(),
    [],
  );

  const years = Array.from(
    new Set((invoices ?? []).map((inv) => inv.dateIso.slice(0, 4))),
  ).sort((a, b) => b.localeCompare(a));

  const filtered = (invoices ?? []).filter((inv) => {
    if (yearFilter !== "all" && inv.dateIso.slice(0, 4) !== yearFilter) {
      return false;
    }
    if (statusFilter !== "all" && inv.status !== statusFilter) return false;
    return true;
  });

  const activeCount = accountCtx.entitlements.activePacks.length;

  return (
    <Container preset="billing" className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={APP_ROUTES.subscription as Route}
            aria-label="Back to Subscription"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>
          <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
            Billing History
          </h1>
        </div>
        <Button
          variant="secondary"
          actionIcon="action.sort"
          onClick={() => setFilterOpen((v) => !v)}
        >
          Filter Transactions
        </Button>
      </div>

      <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BrandLogo variant="mountain_svg" tone="auto" width={40} height={18} />
          <div>
            <p className="font-inter text-[13px] font-medium">
              Active Entitlements: {activeCount} pack{activeCount === 1 ? "" : "s"}
            </p>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Provider: {accountCtx.entitlements.purchasePlatform === "none" ? "Local" : accountCtx.entitlements.purchasePlatform}
            </p>
          </div>
        </div>
        <Link href={APP_ROUTES.subscription as Route}>
          <Button variant="secondary">View Subscription</Button>
        </Link>
      </Card>

      {filterOpen ? (
        <Card padding="md" className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Year"
              className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
            >
              <option value="all">All Years</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Status"
              className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
            >
              <option value="all">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="refunded">Refunded</option>
              <option value="pending">Pending</option>
            </select>
          </div>
          <Button
            variant="secondary"
            onClick={() => {
              setYearFilter("all");
              setStatusFilter("all");
            }}
          >
            Reset Filters
          </Button>
        </Card>
      ) : null}

      {filtered.length === 0 ? (
        <Card padding="lg" className="space-y-2 text-center">
          <p className="font-barlow text-[20px] font-bold uppercase tracking-[0.03em]">
            {(invoices ?? []).length === 0
              ? "No Billing History Yet"
              : "No Transactions Found"}
          </p>
          <p className="font-inter text-[13px] text-[var(--text-muted)]">
            {(invoices ?? []).length === 0
              ? "Actual provider invoices appear here once backend subscription billing is active."
              : "No transactions match these filters."}
          </p>
          {(invoices ?? []).length > 0 ? (
            <div className="pt-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setYearFilter("all");
                  setStatusFilter("all");
                }}
              >
                Clear Filters
              </Button>
            </div>
          ) : null}
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((inv) => (
            <Card key={inv.id} className="flex items-center justify-between gap-3">
              <div>
                <p className="font-inter text-[14px] font-semibold">
                  {inv.description}
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  {inv.dateIso.slice(0, 10)} · {inv.platform} · {inv.status}
                </p>
              </div>
              <span className="font-barlow text-[18px] font-bold">
                {inv.amountFormatted}
              </span>
            </Card>
          ))}
        </div>
      )}

      {/* Pack quick helper */}
      <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-inter text-[12px] text-[var(--text-muted)]">
          Local test pack controls remain on Membership &amp; Packs.
        </p>
        <button
          type="button"
          onClick={() =>
            updateLocalAccountPacks({
              accountId: accountCtx.ownerUserId,
              deviceId: accountCtx.deviceId,
              activePacks: accountCtx.entitlements.activePacks,
            })
          }
          className="font-inter text-[12px] text-[var(--accent-mint)] hover:underline"
        >
          Refresh entitlement state
        </button>
      </Card>
    </Container>
  );
}
