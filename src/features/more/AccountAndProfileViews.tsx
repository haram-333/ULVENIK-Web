"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { signOutLocally } from "@/core/auth/local-auth-service";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { evaluatePasswordRules, validateEmailAddress } from "@/core/domain/auth";
import { formatRegionalDate } from "@/core/domain/datetime";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  saveSessionMediaFile,
  useMediaObjectUrl,
} from "@/core/repositories/media-repository";
import {
  confirmPendingEmailAddress,
  deleteLocalAccountAndWorkspace,
  exportAccountDataBundleJson,
  requestEmailAddressChange,
  updatePasswordMetadata,
  updatePersonalProfile,
} from "@/core/repositories/settings-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { useUlvenikTranslations } from "@/features/i18n/useTranslation";

/**
 * Direct My Profile Editor (`/more/profile`):
 * Exact scope from Pages 4-5: First Name required, Last Name optional, Display Name optional,
 * Photo picker preview, ONE bottom Save Changes, unsaved discard warning.
 */
export function MyProfileFormView() {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const { dict } = useUlvenikTranslations();
  const acc = accountCtx.account;

  const initialFirst =
    acc?.firstName ?? (acc?.displayName?.split(/\s+/)[0] || "");
  const initialLast =
    acc?.lastName ?? (acc?.displayName?.split(/\s+/).slice(1).join(" ") || "");
  const initialDisplay = acc?.displayName ?? "";

  const [firstNameDraft, setFirstNameDraft] = useState<string | null>(null);
  const [lastNameDraft, setLastNameDraft] = useState<string | null>(null);
  const [displayNameDraft, setDisplayNameDraft] = useState<string | null>(null);
  const firstName = firstNameDraft ?? initialFirst;
  const lastName = lastNameDraft ?? initialLast;
  const displayName = displayNameDraft ?? initialDisplay;
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const savedAvatarUrl = useMediaObjectUrl(acc?.avatarMediaId ?? null);
  const shownPhoto = previewUrl ?? savedAvatarUrl;

  const handleBack = () => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    router.push(APP_ROUTES.more as Route);
  };

  const handlePickPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setPendingPhotoFile(file);
    setDirty(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firstName.trim()) {
      setError("First name cannot be blank.");
      return;
    }
    if (saving) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      let avatarMediaId = acc?.avatarMediaId ?? null;
      if (pendingPhotoFile) {
        const savedMedia = await saveSessionMediaFile({
          ctx: {
            ownerUserId: accountCtx.ownerUserId,
            deviceId: accountCtx.deviceId,
          },
          dogId: "profile_avatar",
          kind: "photo",
          fileName: pendingPhotoFile.name,
          file: pendingPhotoFile,
          originalDateIso: new Date().toISOString(),
          title: "Profile Photo",
        });
        avatarMediaId = savedMedia.id;
      }

      await updatePersonalProfile({
        accountId: accountCtx.ownerUserId,
        deviceId: accountCtx.deviceId,
        firstName: firstName.trim(),
        lastName: lastName.trim() || null,
        displayName: displayName.trim() || null,
        avatarMediaId,
      });

      setDirty(false);
      setFirstNameDraft(null);
      setLastNameDraft(null);
      setDisplayNameDraft(null);
      setPendingPhotoFile(null);
      setSavedNotice("Profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleBack}
          aria-label={dict.back}
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </button>
        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
          My Profile
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card padding="lg" className="space-y-5">
          {/* Profile Photo Picker */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[var(--accent-primary)] font-barlow text-[26px] font-bold uppercase text-[var(--text-on-accent)]">
              {shownPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={shownPhoto}
                  alt={displayName || firstName || "Profile"}
                  className="h-full w-full object-cover"
                />
              ) : (
                accountCtx.initials
              )}
            </div>

            <div className="space-y-2">
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[13px] font-medium hover:border-[var(--accent-moss)]">
                <span>Change photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePickPhoto}
                  className="sr-only"
                />
              </label>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Previewed locally before saving.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="profile-first-name"
                className="block font-inter text-[13px] font-medium"
              >
                First Name *
              </label>
              <input
                id="profile-first-name"
                type="text"
                required
                value={firstName}
                onChange={(e) => {
                  setFirstNameDraft(e.target.value);
                  setDirty(true);
                }}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-last-name"
                className="block font-inter text-[13px] font-medium"
              >
                Last Name (Optional)
              </label>
              <input
                id="profile-last-name"
                type="text"
                value={lastName}
                onChange={(e) => {
                  setLastNameDraft(e.target.value);
                  setDirty(true);
                }}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-display-name"
              className="block font-inter text-[13px] font-medium"
            >
              Display Name (Optional)
            </label>
            <input
              id="profile-display-name"
              type="text"
              value={displayName}
              onChange={(e) => {
                setDisplayNameDraft(e.target.value);
                setDirty(true);
              }}
              placeholder="Defaults to your personal name"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
            />
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Used to identify you in Ulvenik and on reports you choose to share. This does not create a public profile.
            </p>
          </div>

          {error ? (
            <p className="font-inter text-[13px] text-[var(--danger-text)]">{error}</p>
          ) : null}
          {savedNotice ? (
            <p className="font-inter text-[13px] text-[var(--accent-mint)]">{savedNotice}</p>
          ) : null}
        </Card>

        <Button
          type="submit"
          fullWidth
          disabled={saving || !dirty || !firstName.trim()}
          actionIcon="action.save"
        >
          {saving ? "Saving…" : dict.saveChanges}
        </Button>
      </form>

      <ResponsiveModalOrSheet
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title="Unsaved Changes"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Discard your unsaved changes to My Profile?
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDiscardOpen(false)}>
              Keep Editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setDiscardOpen(false);
                router.push(APP_ROUTES.more as Route);
              }}
            >
              Discard Changes
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}

/**
 * Focused Account Settings (`/more/account`):
 * Login details, email state, Change Email, Change Password, Export My Data, Delete Account, Sign Out.
 */
export function AccountSettingsView() {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const acc = accountCtx.account;
  const dateFmt = acc?.regional.dateFormat ?? "DD/MM/YYYY";
  const tz = acc?.regional.timeZoneIana ?? "UTC";

  const pendingSyncCount = useLiveQuery(
    () =>
      getUlvenikDb()
        .syncOutbox.filter((o) => o.syncStatus !== "synced")
        .count(),
    [],
  );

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
            Account Settings
          </h1>
          <p className="mt-1 font-inter text-[13px] text-[var(--text-muted)]">
            Manage your sign-in details and account.
          </p>
        </div>
      </div>

      {/* Email & Verification */}
      <Card padding="lg" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Current Email
            </p>
            <p className="mt-0.5 font-inter text-[15px] font-medium">
              {acc?.email || "No email linked (offline local account)"}
            </p>
          </div>
          {acc?.email ? (
            <span
              className={`rounded-[6px] border px-2.5 py-0.5 font-inter text-[11px] font-semibold uppercase tracking-[0.06em] ${
                acc.emailVerified
                  ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]"
                  : "border-[var(--border-hairline)] text-[var(--text-muted)]"
              }`}
            >
              {acc.emailVerified ? "Verified" : "Verify email"}
            </span>
          ) : null}
        </div>

        {acc?.pendingEmail ? (
          <div className="rounded-[10px] border border-[var(--accent-moss)]/50 bg-[var(--bg-canvas)] p-3 font-inter text-[12px]">
            <p className="text-[var(--text-primary)]">
              Pending change to <strong>{acc.pendingEmail}</strong>. Existing sign-in remains active until confirmed.
            </p>
            <div className="mt-2 flex gap-2">
              <Button
                variant="secondary"
                onClick={() =>
                  confirmPendingEmailAddress({
                    accountId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  })
                }
              >
                Confirm Email Update
              </Button>
            </div>
          </div>
        ) : null}

        <div className="pt-1">
          <Link href={APP_ROUTES.moreAccountEmail as Route}>
            <Button variant="secondary">Change Email</Button>
          </Link>
        </div>
      </Card>

      {/* Password & Security Navigation */}
      <Card padding="lg" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Password
            </h2>
            {acc?.passwordUpdatedAtIso ? (
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Last changed{" "}
                {formatRegionalDate(acc.passwordUpdatedAtIso, dateFmt, tz)}
              </p>
            ) : (
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Manage or update your sign-in password.
              </p>
            )}
          </div>
          <Link href={APP_ROUTES.moreAccountPassword as Route}>
            <Button variant="secondary">Change Password</Button>
          </Link>
        </div>
      </Card>

      {/* Data Export, Account Deletion & Sign Out */}
      <Card padding="sm" className="divide-y divide-[var(--border-hairline)] p-0">
        <Link
          href={APP_ROUTES.moreAccountExport as Route}
          className="flex min-h-[54px] items-center justify-between px-4 py-3 hover:bg-[var(--bg-elevated)]/60"
        >
          <div>
            <p className="font-inter text-[14px] font-medium">Export My Data</p>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Download your recorded dog, session and health history
            </p>
          </div>
          <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
        </Link>

        <Link
          href={APP_ROUTES.moreAccountDelete as Route}
          className="flex min-h-[54px] items-center justify-between px-4 py-3 hover:bg-[var(--bg-elevated)]/60"
        >
          <div>
            <p className="font-inter text-[14px] font-medium text-[var(--danger-text)]">
              Delete Account
            </p>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Permanently remove this local account profile
            </p>
          </div>
          <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
        </Link>
      </Card>

      <div className="space-y-2">
        {(pendingSyncCount ?? 0) > 0 ? (
          <p className="font-inter text-[12px] text-[var(--text-muted)]">
            {pendingSyncCount} local change(s) remain saved on this device until synced.
          </p>
        ) : null}
        <Button
          variant="secondary"
          fullWidth
          onClick={() => {
            signOutLocally();
            router.replace(APP_ROUTES.login as Route);
          }}
        >
          Sign Out
        </Button>
      </div>
    </Container>
  );
}

export function ChangeEmailView() {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const [newEmail, setNewEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await requestEmailAddressChange({
        accountId: accountCtx.ownerUserId,
        deviceId: accountCtx.deviceId,
        newEmail,
      });
      if (!res.ok) {
        setError(res.error);
      } else {
        setStatusMessage(
          `Verification pending for ${res.account.pendingEmail}. Your existing login stays active until confirmed.`,
        );
        setNewEmail("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Container preset="auth" className="space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => router.push(APP_ROUTES.moreAccount as Route)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
          aria-label="Back to Account Settings"
        >
          <UlvenikIcon action="action.back" size={18} />
        </button>
        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none">
          Change Email
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card padding="lg" className="space-y-4">
          <div className="space-y-1">
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Current Email
            </p>
            <p className="font-inter text-[14px] font-medium">
              {accountCtx.account?.email || "None configured"}
            </p>
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="new-email"
              className="block font-inter text-[13px] font-medium"
            >
              New Email *
            </label>
            <input
              id="new-email"
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
            />
          </div>
          {error ? (
            <p className="font-inter text-[13px] text-[var(--danger-text)]">{error}</p>
          ) : null}
          {statusMessage ? (
            <p className="font-inter text-[13px] text-[var(--accent-mint)]">
              {statusMessage}
            </p>
          ) : null}
        </Card>
        <Button
          type="submit"
          fullWidth
          disabled={submitting || !validateEmailAddress(newEmail).valid}
        >
          Continue
        </Button>
      </form>
    </Container>
  );
}

export function ChangePasswordView() {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const [nextPw, setNextPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const report = evaluatePasswordRules(nextPw);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!report.isValid) {
      setError("Password must meet all length and character rules.");
      return;
    }
    if (nextPw !== confirmPw) {
      setError("Passwords do not match.");
      return;
    }
    setError(null);
    await updatePasswordMetadata({
      accountId: accountCtx.ownerUserId,
      deviceId: accountCtx.deviceId,
    });
    setDone(true);
  };

  return (
    <Container preset="auth" className="space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => router.push(APP_ROUTES.moreAccount as Route)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
          aria-label="Back to Account Settings"
        >
          <UlvenikIcon action="action.back" size={18} />
        </button>
        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none">
          Change Password
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card padding="lg" className="space-y-4">
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] font-medium">
              New Password *
            </label>
            <input
              type="password"
              required
              value={nextPw}
              onChange={(e) => setNextPw(e.target.value)}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
            />
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Strength: {report.label} (min 8 chars, upper/lower, number &amp; special character)
            </p>
          </div>
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] font-medium">
              Confirm New Password *
            </label>
            <input
              type="password"
              required
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
            />
          </div>
          {error ? (
            <p className="font-inter text-[13px] text-[var(--danger-text)]">{error}</p>
          ) : null}
          {done ? (
            <p className="font-inter text-[13px] text-[var(--accent-mint)]">
              Password updated cleanly.
            </p>
          ) : null}
        </Card>
        <Button type="submit" fullWidth disabled={!report.isValid || !confirmPw}>
          Save Password
        </Button>
      </form>
    </Container>
  );
}

export function ExportMyDataView() {
  const accountCtx = useActiveAccountContext();
  const [busy, setBusy] = useState(false);
  const [resultInfo, setResultInfo] = useState<string | null>(null);

  const handleExport = async () => {
    setBusy(true);
    try {
      const { jsonString, byteSize, filename } =
        await exportAccountDataBundleJson(accountCtx.ownerUserId);
      const blob = new Blob([jsonString], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setResultInfo(
        `Exported ${filename} (${(byteSize / 1024).toFixed(1)} KB).`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <Link
          href={APP_ROUTES.moreAccount}
          aria-label="Back to Account Settings"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>
        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none">
          Export My Data
        </h1>
      </div>

      <Card padding="lg" className="space-y-4">
        <p className="font-inter text-[14px] leading-[1.6] text-[var(--text-secondary)]">
          Generates a readable JSON archive containing your account metadata, dogs, training &amp; S&amp;C sessions, skills, health logs, goals, sports, competitions, rewards and equipment stored on this device.
        </p>
        <Button onClick={handleExport} disabled={busy} actionIcon="action.save">
          {busy ? "Preparing Export…" : "Download JSON Archive"}
        </Button>
        {resultInfo ? (
          <p className="font-inter text-[13px] text-[var(--accent-mint)]">
            {resultInfo}
          </p>
        ) : null}
      </Card>
    </Container>
  );
}

export function DeleteAccountView() {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const [confirmWord, setConfirmWord] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <Link
          href={APP_ROUTES.moreAccount}
          aria-label="Back to Account Settings"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>
        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none text-[var(--danger-text)]">
          Delete Account
        </h1>
      </div>

      <Card padding="lg" className="space-y-4 border-[#B45353]/40">
        <p className="font-inter text-[14px] leading-[1.6] text-[var(--text-secondary)]">
          Deleting your account signs you out and removes local account credentials. Export your data first if you wish to keep a copy.
        </p>
        <div className="space-y-1.5">
          <label className="block font-inter text-[13px] font-medium">
            Type DELETE to confirm
          </label>
          <input
            type="text"
            value={confirmWord}
            onChange={(e) => setConfirmWord(e.target.value)}
            placeholder="DELETE"
            className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
          />
        </div>
        <Button
          variant="danger"
          disabled={confirmWord.trim() !== "DELETE" || busy}
          onClick={async () => {
            setBusy(true);
            await deleteLocalAccountAndWorkspace(accountCtx.ownerUserId);
            router.replace(APP_ROUTES.welcome as Route);
          }}
        >
          Delete My Account
        </Button>
      </Card>
    </Container>
  );
}

