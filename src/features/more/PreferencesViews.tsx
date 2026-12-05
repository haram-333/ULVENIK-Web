"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  BodyMeasurementUnit,
  DateFormatPattern,
  DistanceUnit,
  LiquidVolumeUnit,
  NotificationSettings,
  RegionalPreferences,
  ShortDistanceUnit,
  TemperatureUnit,
  WeightUnit,
} from "@/core/db/schema";
import { formatRegionalDate } from "@/core/domain/datetime";
import {
  SUPPORTED_COUNTRIES,
  SUPPORTED_LANGUAGES,
  computeTimezoneOffsetLabel,
  getLocaleDefaultsForCountry,
  getSupportedTimeZones,
  resolveLanguageOption,
} from "@/core/domain/regional";
import {
  convertTemperature,
  formatDistanceDisplay,
  formatWeightDisplay,
} from "@/core/domain/units";
import { hasTrainerPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  acknowledgeLocalSyncOutbox,
  clearTemporaryDeviceCacheSafely,
  resetNotificationSettingsToDefaults,
  saveNotificationSettings,
  saveRegionalPreferences,
  saveStorageSyncPrefs,
} from "@/core/repositories/settings-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { SyncStatusBadge } from "@/design-system/components/SyncStatusBadge";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { useUlvenikTheme } from "@/design-system/providers/ThemeProvider";
import type {
  TextSizeScale,
  ThemePreference,
} from "@/design-system/tokens/theme";
import { useUlvenikTranslations } from "@/features/i18n/useTranslation";
import { useHasMounted } from "./useHasMounted";

function SettingsHeader({
  eyebrow,
  title,
  backHref = APP_ROUTES.more,
}: {
  eyebrow: string;
  title: string;
  backHref?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <Link
        href={backHref as Route}
        aria-label="Back"
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] transition-colors hover:border-[var(--accent-moss)]"
      >
        <UlvenikIcon action="action.back" size={18} />
      </Link>
      <div>
        <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-mint)]">
          {eyebrow}
        </p>
        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
          {title}
        </h1>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="font-inter text-[14px] font-medium text-[var(--text-primary)]">
          {label}
        </p>
        {description ? (
          <p className="mt-0.5 font-inter text-[12px] leading-[1.45] text-[var(--text-muted)]">
            {description}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onToggle(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
        } ${
          checked
            ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]"
            : "border-[var(--border-hairline)] bg-[var(--bg-elevated)]"
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-6 rtl:-translate-x-6" : "translate-x-1 rtl:-translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

function formatBytesReadable(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

// ─── Appearance & Accessibility ───────────────────────────────────────────────

const HAPTIC_STORAGE_KEY = "ulvenik.haptic.enabled";

export function AppearanceSettingsView() {
  const {
    preferences,
    resolvedTheme,
    setTheme,
    setTextSize,
    setReduceMotion,
    resetAppearance,
  } = useUlvenikTheme();
  const { dict } = useUlvenikTranslations();

  const mounted = useHasMounted();
  const [notice, setNotice] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [hapticOverride, setHapticOverride] = useState<boolean | null>(null);
  const supportsVibration =
    mounted &&
    typeof navigator !== "undefined" &&
    typeof navigator.vibrate === "function";
  const hapticEnabled =
    hapticOverride ??
    (mounted &&
      typeof window !== "undefined" &&
      window.localStorage.getItem(HAPTIC_STORAGE_KEY) === "true");

  const showBriefConfirm = (msg: string) => {
    setNotice(msg);
  };

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 2200);
    return () => window.clearTimeout(id);
  }, [notice]);

  const themeOptions: ReadonlyArray<{
    readonly value: ThemePreference;
    readonly label: string;
    readonly hint: string;
  }> = [
    { value: "system", label: "Use Device Setting", hint: "Follows OS appearance" },
    { value: "dark", label: "Dark", hint: "High-contrast slate workspace" },
    { value: "light", label: "Light", hint: "Clean daylight workspace" },
  ];

  const textSizeOptions: ReadonlyArray<{
    readonly value: TextSizeScale;
    readonly label: string;
  }> = [
    { value: "small", label: "Small" },
    { value: "standard", label: "Standard" },
    { value: "large", label: "Large" },
    { value: "extraLarge", label: "Extra Large" },
  ];

  const handleToggleHaptics = (next: boolean) => {
    if (!supportsVibration) return;
    setHapticOverride(next);
    window.localStorage.setItem(HAPTIC_STORAGE_KEY, String(next));
    if (next) {
      navigator.vibrate?.(12);
    }
    showBriefConfirm(next ? "Touch feedback enabled." : "Touch feedback disabled.");
  };

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <SettingsHeader eyebrow={dict.groupSettings} title={dict.appearanceTitle} />

      {notice ? (
        <Card padding="md" className="border-[var(--accent-mint)]/50 bg-[var(--bg-section)]">
          <p className="font-inter text-[13px] text-[var(--accent-mint)]">{notice}</p>
        </Card>
      ) : null}

      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Theme
          </h2>
          <span className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 font-inter text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-secondary)]">
            Active: {resolvedTheme}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {themeOptions.map((opt) => {
            const active = preferences.theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setTheme(opt.value);
                  showBriefConfirm(`Theme set to ${opt.label}.`);
                }}
                aria-pressed={active}
                className={`rounded-[12px] border p-3.5 text-start transition-colors ${
                  active
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                    : "border-[var(--border-hairline)] bg-[var(--bg-section)] hover:border-[var(--accent-moss)]"
                }`}
              >
                <p className="font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                  {opt.label}
                </p>
                <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                  {opt.hint}
                </p>
              </button>
            );
          })}
        </div>
      </Card>

      <Card padding="lg" className="space-y-4">
        <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
          Text Size
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {textSizeOptions.map((opt) => {
            const active = preferences.textSize === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setTextSize(opt.value);
                  showBriefConfirm(`Text size set to ${opt.label}.`);
                }}
                aria-pressed={active}
                className={`min-h-[44px] rounded-[12px] border px-3 py-2 font-inter text-[13px] font-medium transition-colors ${
                  active
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </Card>

      <Card padding="lg" className="divide-y divide-[var(--border-hairline)]">
        <ToggleRow
          label="Reduce Animations"
          description="Minimizes page transitions, sliding highlights, and motion cues."
          checked={preferences.reduceMotion}
          onToggle={(next) => {
            setReduceMotion(next);
            showBriefConfirm(
              next ? "Animations reduced." : "Standard animations restored.",
            );
          }}
        />
        <ToggleRow
          label="Touch Feedback"
          description={
            supportsVibration
              ? "Subtle haptic tap feedback on supported mobile browsers."
              : "Touch feedback isn't available on this device or browser."
          }
          checked={supportsVibration && hapticEnabled}
          disabled={!supportsVibration}
          onToggle={handleToggleHaptics}
        />
      </Card>

      <div className="flex justify-end">
        <Button
          type="button"
          variant="secondary"
          onClick={() => setResetOpen(true)}
        >
          {dict.resetDefaults}
        </Button>
      </div>

      <ResponsiveModalOrSheet
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset Appearance & Accessibility"
      >
        <p className="mb-3 font-inter text-[13px] text-[var(--text-secondary)]">
          Only theme, text size, motion, and touch feedback reset. Your regional settings, notifications, and training records remain untouched.
        </p>
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setResetOpen(false)}>
            {dict.cancel}
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              resetAppearance();
              setHapticOverride(false);
              if (typeof window !== "undefined") {
                window.localStorage.removeItem(HAPTIC_STORAGE_KEY);
              }
              setResetOpen(false);
              showBriefConfirm("Appearance settings reset to defaults.");
            }}
          >
            {dict.resetDefaults}
          </Button>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}

// ─── Notification Settings ────────────────────────────────────────────────────

export function NotificationSettingsView() {
  const mounted = useHasMounted();
  const accountCtx = useActiveAccountContext();
  const { dict } = useUlvenikTranslations();
  const acc = accountCtx.account;
  const trainerActive = hasTrainerPack(accountCtx.entitlements);

  const [permissionOverride, setPermissionOverride] = useState<string | null>(
    null,
  );
  const permissionState =
    permissionOverride ??
    (mounted && typeof Notification !== "undefined"
      ? Notification.permission
      : "unsupported");
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  const ns: NotificationSettings = acc?.notificationSettings ?? {
    enabled: true,
    trainingReminders: true,
    scReminders: true,
    healthReminders: true,
    medicationReminders: true,
    vaccinationReminders: true,
    vetReminders: true,
    weightReminders: true,
    supplementReminders: true,
    goalReminders: true,
    competitionReminders: true,
    memoriesReminders: false,
    trainerUpdates: true,
    productNewsEmail: false,
    soundMode: "device",
    appIconBadge: true,
    quietHoursEnabled: false,
    quietHoursStart: "22:00",
    quietHoursEnd: "07:00",
  };

  const patchNotification = async (patch: Partial<NotificationSettings>) => {
    setError(null);
    setSavedNotice(null);
    try {
      await saveNotificationSettings({
        accountId: acc?.id ?? accountCtx.ownerUserId,
        deviceId: accountCtx.deviceId,
        patch,
      });
      setSavedNotice("Notification preferences updated.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save notification setting.",
      );
    }
  };

  const requestBrowserPermission = async () => {
    if (typeof Notification === "undefined") return;
    try {
      const result = await Notification.requestPermission();
      setPermissionOverride(result);
    } catch {
      setPermissionOverride("denied");
    }
  };

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <SettingsHeader eyebrow={dict.groupSettings} title={dict.notificationsTitle} />

      {permissionState === "denied" ? (
        <Card padding="md" className="border-[var(--status-warning)]/60 bg-[var(--bg-section)] space-y-1.5">
          <p className="font-inter text-[13px] font-semibold text-[var(--status-warning)]">
            Browser notification permission is blocked
          </p>
          <p className="font-inter text-[12px] text-[var(--text-secondary)]">
            In-app reminders and your Notifications Inbox still work normally. To allow OS alerts again, enable notifications for this site in your browser site settings.
          </p>
        </Card>
      ) : permissionState === "default" ? (
        <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
              Browser notification permission not yet granted
            </p>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Grant permission if you want desktop or mobile browser alerts when reminders trigger.
            </p>
          </div>
          <Button
            type="button"
            className="min-h-[38px] px-4 py-1.5 text-[13px]"
            onClick={requestBrowserPermission}
          >
            Allow Notifications
          </Button>
        </Card>
      ) : null}

      {error ? (
        <Card padding="md" className="border-[var(--status-danger)]/60">
          <p className="font-inter text-[13px] text-[var(--status-danger)]">{error}</p>
        </Card>
      ) : null}
      {savedNotice ? (
        <Card padding="md" className="border-[var(--accent-mint)]/40">
          <p className="font-inter text-[13px] text-[var(--accent-mint)]">{savedNotice}</p>
        </Card>
      ) : null}

      <Card padding="lg" className="divide-y divide-[var(--border-hairline)]">
        <ToggleRow
          label="Push Notifications"
          description="Master toggle for training, health, goal, and competition reminders."
          checked={ns.enabled}
          onToggle={(next) => patchNotification({ enabled: next })}
        />
      </Card>

      <Card padding="lg" className="divide-y divide-[var(--border-hairline)]">
        <h2 className="pb-2 font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
          Training &amp; Performance
        </h2>
        <ToggleRow
          label="Training Reminders"
          checked={ns.enabled && ns.trainingReminders}
          disabled={!ns.enabled}
          onToggle={(next) => patchNotification({ trainingReminders: next })}
        />
        <ToggleRow
          label="S&amp;C Reminders"
          checked={ns.enabled && (ns.scReminders ?? true)}
          disabled={!ns.enabled}
          onToggle={(next) => patchNotification({ scReminders: next })}
        />
        <ToggleRow
          label="Goal Reminders &amp; Achievements"
          checked={ns.enabled && ns.goalReminders}
          disabled={!ns.enabled}
          onToggle={(next) => patchNotification({ goalReminders: next })}
        />
        <ToggleRow
          label="Competition Reminders"
          checked={ns.enabled && ns.competitionReminders}
          disabled={!ns.enabled}
          onToggle={(next) => patchNotification({ competitionReminders: next })}
        />
        <ToggleRow
          label="Memories"
          description="Anniversaries and milestones in your Timeline."
          checked={ns.enabled && (ns.memoriesReminders ?? false)}
          disabled={!ns.enabled}
          onToggle={(next) => patchNotification({ memoriesReminders: next })}
        />
        {trainerActive ? (
          <ToggleRow
            label="Trainer Updates"
            description="Client notes, shared reports, and homework activity."
            checked={ns.enabled && (ns.trainerUpdates ?? true)}
            disabled={!ns.enabled}
            onToggle={(next) => patchNotification({ trainerUpdates: next })}
          />
        ) : null}
      </Card>

      <Card padding="lg" className="divide-y divide-[var(--border-hairline)]">
        <h2 className="pb-2 font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
          Health &amp; Care
        </h2>
        <ToggleRow
          label="Medication"
          checked={ns.enabled && (ns.medicationReminders ?? true)}
          disabled={!ns.enabled}
          onToggle={(next) => patchNotification({ medicationReminders: next })}
        />
        <ToggleRow
          label="Vaccination"
          checked={ns.enabled && (ns.vaccinationReminders ?? true)}
          disabled={!ns.enabled}
          onToggle={(next) => patchNotification({ vaccinationReminders: next })}
        />
        <ToggleRow
          label="Vet Appointments"
          checked={ns.enabled && (ns.vetReminders ?? true)}
          disabled={!ns.enabled}
          onToggle={(next) => patchNotification({ vetReminders: next })}
        />
        <ToggleRow
          label="Weight Checks"
          checked={ns.enabled && (ns.weightReminders ?? true)}
          disabled={!ns.enabled}
          onToggle={(next) => patchNotification({ weightReminders: next })}
        />
        <ToggleRow
          label="Supplements"
          checked={ns.enabled && (ns.supplementReminders ?? true)}
          disabled={!ns.enabled}
          onToggle={(next) => patchNotification({ supplementReminders: next })}
        />
      </Card>

      <Card padding="lg" className="space-y-4">
        <ToggleRow
          label="Quiet Hours"
          description="Silence reminder alerts across overnight hours (for example 22:00 to 07:00)."
          checked={ns.quietHoursEnabled}
          onToggle={(next) => patchNotification({ quietHoursEnabled: next })}
        />
        {ns.quietHoursEnabled ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="quiet-start"
                className="mb-1 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
              >
                Start Time
              </label>
              <input
                id="quiet-start"
                type="time"
                value={ns.quietHoursStart}
                onChange={(e) =>
                  patchNotification({ quietHoursStart: e.target.value })
                }
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="quiet-end"
                className="mb-1 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
              >
                End Time
              </label>
              <input
                id="quiet-end"
                type="time"
                value={ns.quietHoursEnd}
                onChange={(e) =>
                  patchNotification({ quietHoursEnd: e.target.value })
                }
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
              />
            </div>
          </div>
        ) : null}
      </Card>

      <Card padding="lg" className="space-y-4 divide-y divide-[var(--border-hairline)]">
        <div className="space-y-2 pb-2">
          <p className="font-inter text-[14px] font-medium text-[var(--text-primary)]">
            Sound Mode
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: "device", label: "Use Device Sound" },
                { value: "silent", label: "Silent" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => patchNotification({ soundMode: opt.value })}
                aria-pressed={(ns.soundMode ?? "device") === opt.value}
                className={`min-h-[42px] rounded-[10px] border px-3 font-inter text-[13px] font-medium ${
                  (ns.soundMode ?? "device") === opt.value
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <ToggleRow
          label="App Icon Badge"
          description="Show unread count indicator inside workspace header."
          checked={ns.appIconBadge ?? true}
          onToggle={(next) => patchNotification({ appIconBadge: next })}
        />
        <ToggleRow
          label="Product News &amp; Email Updates"
          description="Optional release updates sent to your verified account email."
          checked={ns.productNewsEmail ?? false}
          onToggle={(next) => patchNotification({ productNewsEmail: next })}
        />
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={APP_ROUTES.notifications}>
          <Button variant="secondary">Open Notifications Inbox</Button>
        </Link>
        <Button variant="secondary" onClick={() => setResetOpen(true)}>
          {dict.resetDefaults}
        </Button>
      </div>

      <ResponsiveModalOrSheet
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset Notification Settings"
      >
        <p className="mb-3 font-inter text-[13px] text-[var(--text-secondary)]">
          Restore all notification categories, sound mode, and Quiet Hours to Ulvenik defaults?
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setResetOpen(false)}>
            {dict.cancel}
          </Button>
          <Button
            variant="primary"
            onClick={async () => {
              await resetNotificationSettingsToDefaults({
                accountId: acc?.id ?? accountCtx.ownerUserId,
                deviceId: accountCtx.deviceId,
              });
              setResetOpen(false);
              setSavedNotice("Notification settings restored to defaults.");
            }}
          >
            {dict.resetDefaults}
          </Button>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}

// ─── Regional Preferences (Country, Language, Time Zone, Formats & Units) ─────

export function RegionalPreferencesView() {
  const accountCtx = useActiveAccountContext();
  const { dict, languageCode } = useUlvenikTranslations();
  const language = resolveLanguageOption(languageCode);
  const acc = accountCtx.account;

  const regional: RegionalPreferences = acc?.regional ?? {
    countryCode: "GB",
    languageCode: "en-GB",
    useDeviceLanguage: false,
    dateFormat: "DD/MM/YYYY",
    timeFormat: "24h",
    weekStartsOn: "monday",
    timeZoneIana: "Europe/London",
    useDeviceTimeZone: true,
    measurementSystem: "metric",
    weightUnit: "kg",
    distanceUnit: "km",
    temperatureUnit: "c",
    bodyUnit: "cm",
    shortDistanceUnit: "m",
    volumeUnit: "ml",
  };

  const mounted = useHasMounted();
  const [countryQuery, setCountryQuery] = useState("");
  const [tzQuery, setTzQuery] = useState("");
  const [countrySwitchPrompt, setCountrySwitchPrompt] = useState<string | null>(
    null,
  );
  const [notice, setNotice] = useState<string | null>(null);

  const detectedDeviceTz = useMemo(() => {
    if (!mounted) return "UTC";
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  }, [mounted]);

  const allTimeZones = useMemo(
    () => (mounted ? getSupportedTimeZones() : []),
    [mounted],
  );

  const filteredCountries = useMemo(() => {
    const q = countryQuery.trim().toLowerCase();
    if (!q) return SUPPORTED_COUNTRIES;
    return SUPPORTED_COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q),
    );
  }, [countryQuery]);

  const filteredTimeZones = useMemo(() => {
    const q = tzQuery.trim().toLowerCase();
    if (!q) return allTimeZones.slice(0, 60);
    return allTimeZones
      .filter((tz) => tz.toLowerCase().includes(q))
      .slice(0, 80);
  }, [allTimeZones, tzQuery]);

  const patchRegional = async (
    patch: Partial<RegionalPreferences>,
    message?: string,
  ) => {
    await saveRegionalPreferences({
      accountId: acc?.id ?? accountCtx.ownerUserId,
      deviceId: accountCtx.deviceId,
      patch,
    });
    if (message) setNotice(message);
  };

  const activeCountry =
    SUPPORTED_COUNTRIES.find((c) => c.code === regional.countryCode) ??
    SUPPORTED_COUNTRIES.find((c) => c.code === "GB")!;

  const activeTimeZone = regional.useDeviceTimeZone
    ? detectedDeviceTz
    : regional.timeZoneIana;
  const tzOffsetLabel = mounted
    ? computeTimezoneOffsetLabel(activeTimeZone)
    : "UTC +00:00";

  const sampleBodyUnit: BodyMeasurementUnit = regional.bodyUnit ?? "cm";
  const sampleShortDistUnit: ShortDistanceUnit =
    regional.shortDistanceUnit ?? "m";
  const sampleVolumeUnit: LiquidVolumeUnit = regional.volumeUnit ?? "ml";

  const bodyExample =
    sampleBodyUnit === "in" ? `${(62 / 2.54).toFixed(1)} in` : "62 cm";
  const shortDistExample =
    sampleShortDistUnit === "ft" ? `${(20 * 3.28084).toFixed(1)} ft` : "20 m";
  const volumeExample =
    sampleVolumeUnit === "fl_oz"
      ? `${(250 / 29.5735).toFixed(1)} fl oz`
      : "250 ml";
  const tempExample =
    regional.temperatureUnit === "f"
      ? `${Number(convertTemperature(20, "c", "f").toFixed(1))} °F`
      : "20 °C";

  return (
    <Container preset="units" className="space-y-6 pb-12">
      <SettingsHeader eyebrow={dict.groupSettings} title={dict.regionalTitle} />

      <Card padding="md" className="border-[var(--accent-moss)]/40 bg-[var(--bg-section)]">
        <p className="font-inter text-[12px] text-[var(--text-secondary)]">
          {dict.untranslatedNote} Changing dates, time zones, or units never rewrites saved workout numbers or timestamps.
        </p>
      </Card>

      {notice ? (
        <Card padding="md" className="border-[var(--accent-mint)]/45">
          <p className="font-inter text-[13px] text-[var(--accent-mint)]">{notice}</p>
        </Card>
      ) : null}

      {/* Country */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Country or Region
          </h2>
          <span className="font-inter text-[12px] font-medium text-[var(--accent-mint)]">
            {activeCountry.name} ({activeCountry.code})
          </span>
        </div>

        <input
          type="search"
          aria-label="Search country or region"
          value={countryQuery}
          onChange={(e) => setCountryQuery(e.target.value)}
          placeholder="Search country or ISO code..."
          className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none"
        />

        <div className="grid max-h-[210px] grid-cols-1 gap-1.5 overflow-y-auto pe-1 sm:grid-cols-2">
          {filteredCountries.map((c) => {
            const active = c.code === regional.countryCode;
            return (
              <button
                key={c.code}
                type="button"
                onClick={async () => {
                  await patchRegional(
                    { countryCode: c.code },
                    `Country set to ${c.name}.`,
                  );
                  setCountrySwitchPrompt(c.code);
                }}
                aria-pressed={active}
                className={`flex min-h-[40px] items-center justify-between rounded-[10px] border px-3 text-start font-inter text-[13px] transition-colors ${
                  active
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)] hover:border-[var(--accent-moss)]"
                }`}
              >
                <span className="truncate font-medium">{c.name}</span>
                <span className="ms-2 shrink-0 text-[11px] text-[var(--text-muted)]">
                  {c.code}
                </span>
              </button>
            );
          })}
        </div>

        {countrySwitchPrompt ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2.5">
            <p className="font-inter text-[12px] text-[var(--text-secondary)]">
              Apply default date, time, and units for {activeCountry.name}? Language remains independent.
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                className="min-h-[36px] px-3.5 py-1.5 text-[12px]"
                variant="secondary"
                onClick={() => setCountrySwitchPrompt(null)}
              >
                Keep Current
              </Button>
              <Button
                type="button"
                className="min-h-[36px] px-3.5 py-1.5 text-[12px]"
                onClick={async () => {
                  await patchRegional(
                    getLocaleDefaultsForCountry(countrySwitchPrompt),
                    `Applied regional defaults for ${activeCountry.name}.`,
                  );
                  setCountrySwitchPrompt(null);
                }}
              >
                Apply Defaults
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      {/* Language (Independent) */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Language
          </h2>
          <span className="font-inter text-[12px] text-[var(--accent-mint)]">
            {language.nativeName} {language.isRtl ? "(RTL)" : ""}
          </span>
        </div>

        <ToggleRow
          label="Use Device Language"
          description="Follows your browser or operating system language when supported."
          checked={Boolean(regional.useDeviceLanguage)}
          onToggle={async (next) => {
            if (next && typeof navigator !== "undefined") {
              const detected = resolveLanguageOption(navigator.language);
              await patchRegional(
                { useDeviceLanguage: true, languageCode: detected.code },
                `Language synchronized to browser (${detected.nativeName}).`,
              );
            } else {
              await patchRegional({ useDeviceLanguage: false });
            }
          }}
        />

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active =
              !regional.useDeviceLanguage &&
              resolveLanguageOption(regional.languageCode).code === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() =>
                  patchRegional(
                    { languageCode: lang.code, useDeviceLanguage: false },
                    `App language set to ${lang.nativeName}.`,
                  )
                }
                aria-pressed={active}
                className={`rounded-[12px] border px-3.5 py-2.5 text-start transition-colors ${
                  active
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18"
                    : "border-[var(--border-hairline)] bg-[var(--bg-section)] hover:border-[var(--accent-moss)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                    {lang.nativeName}
                  </span>
                  {lang.isRtl ? (
                    <span className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-inter text-[10px] font-semibold uppercase text-[var(--accent-mint)]">
                      RTL
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 font-inter text-[11px] text-[var(--text-muted)]">
                  {lang.englishName}
                </p>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Date, Time & Time Zone */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Date, Time &amp; Time Zone
          </h2>
          <span className="font-inter text-[12px] font-medium text-[var(--accent-mint)]">
            {activeTimeZone} ({tzOffsetLabel})
          </span>
        </div>

        <ToggleRow
          label="Use Device Time Zone"
          description={`Automatically tracks ${detectedDeviceTz} (${computeTimezoneOffsetLabel(detectedDeviceTz)}).`}
          checked={regional.useDeviceTimeZone ?? true}
          onToggle={(next) =>
            patchRegional(
              {
                useDeviceTimeZone: next,
                timeZoneIana: next ? detectedDeviceTz : regional.timeZoneIana,
              },
              next
                ? `Using device time zone (${detectedDeviceTz}).`
                : "Manual time zone selection enabled.",
            )
          }
        />

        {!regional.useDeviceTimeZone ? (
          <div className="space-y-2.5">
            <input
              type="search"
              aria-label="Search time zone"
              value={tzQuery}
              onChange={(e) => setTzQuery(e.target.value)}
              placeholder="Search IANA time zone (e.g. Europe/London, America/New_York)..."
              className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none"
            />
            <div className="grid max-h-[190px] grid-cols-1 gap-1.5 overflow-y-auto pe-1 sm:grid-cols-2">
              {filteredTimeZones.map((tz) => {
                const active = regional.timeZoneIana === tz;
                return (
                  <button
                    key={tz}
                    type="button"
                    onClick={() =>
                      patchRegional(
                        { timeZoneIana: tz, useDeviceTimeZone: false },
                        `Time zone set to ${tz}.`,
                      )
                    }
                    aria-pressed={active}
                    className={`flex min-h-[38px] items-center justify-between rounded-[10px] border px-3 text-start font-inter text-[12px] ${
                      active
                        ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)] hover:border-[var(--accent-moss)]"
                    }`}
                  >
                    <span className="truncate font-medium">{tz}</span>
                    <span className="ms-2 shrink-0 text-[var(--text-muted)]">
                      {computeTimezoneOffsetLabel(tz)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-3">
          <div>
            <p className="mb-1.5 font-inter text-[12px] font-medium text-[var(--text-secondary)]">
              Date Format
            </p>
            <div className="space-y-1.5">
              {(
                [
                  { value: "DD/MM/YYYY", example: "29/11/2026" },
                  { value: "MM/DD/YYYY", example: "11/29/2026" },
                  { value: "YYYY-MM-DD", example: "2026-11-29" },
                ] as ReadonlyArray<{ value: DateFormatPattern; example: string }>
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => patchRegional({ dateFormat: opt.value })}
                  aria-pressed={regional.dateFormat === opt.value}
                  className={`flex min-h-[38px] w-full items-center justify-between rounded-[10px] border px-3 font-inter text-[12px] ${
                    regional.dateFormat === opt.value
                      ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)]"
                  }`}
                >
                  <span>{opt.value}</span>
                  <span className="opacity-80">{opt.example}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-inter text-[12px] font-medium text-[var(--text-secondary)]">
              Time Format
            </p>
            <div className="space-y-1.5">
              {(
                [
                  { value: "24h", label: "24-Hour (14:30)" },
                  { value: "12h", label: "12-Hour (2:30 PM)" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => patchRegional({ timeFormat: opt.value })}
                  aria-pressed={regional.timeFormat === opt.value}
                  className={`min-h-[38px] w-full rounded-[10px] border px-3 text-start font-inter text-[12px] ${
                    regional.timeFormat === opt.value
                      ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-inter text-[12px] font-medium text-[var(--text-secondary)]">
              Week Starts On
            </p>
            <div className="space-y-1.5">
              {(
                [
                  { value: "monday", label: "Monday" },
                  { value: "sunday", label: "Sunday" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => patchRegional({ weekStartsOn: opt.value })}
                  aria-pressed={(regional.weekStartsOn ?? "monday") === opt.value}
                  className={`min-h-[38px] w-full rounded-[10px] border px-3 text-start font-inter text-[12px] ${
                    (regional.weekStartsOn ?? "monday") === opt.value
                      ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Measurement Units */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Measurement Units
          </h2>
          <span className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 font-inter text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
            {regional.measurementSystem ?? "metric"}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Button
            type="button"
            variant={regional.measurementSystem === "metric" ? "primary" : "secondary"}
            onClick={() =>
              patchRegional(
                {
                  measurementSystem: "metric",
                  weightUnit: "kg",
                  distanceUnit: "km",
                  bodyUnit: "cm",
                  shortDistanceUnit: "m",
                  volumeUnit: "ml",
                  temperatureUnit: "c",
                },
                "Switched units to Metric.",
              )
            }
          >
            Metric
          </Button>
          <Button
            type="button"
            variant={regional.measurementSystem === "imperial" ? "primary" : "secondary"}
            onClick={() =>
              patchRegional(
                {
                  measurementSystem: "imperial",
                  weightUnit: "lb",
                  distanceUnit: "mi",
                  bodyUnit: "in",
                  shortDistanceUnit: "ft",
                  volumeUnit: "fl_oz",
                  temperatureUnit: "f",
                },
                "Switched units to Imperial.",
              )
            }
          >
            Imperial
          </Button>
          <Button
            type="button"
            variant={regional.measurementSystem === "custom" ? "primary" : "secondary"}
            onClick={() =>
              patchRegional({ measurementSystem: "custom" })
            }
          >
            Custom
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              {
                label: "Weight (Dogs & Loads)",
                options: [
                  { value: "kg", label: "Kilograms (kg)" },
                  { value: "lb", label: "Pounds (lb)" },
                ],
                value: regional.weightUnit,
                onSelect: (v: string) =>
                  patchRegional({
                    weightUnit: v as WeightUnit,
                    measurementSystem: undefined,
                  }),
              },
              {
                label: "Run & Trail Distance",
                options: [
                  { value: "km", label: "Kilometres (km)" },
                  { value: "mi", label: "Miles (mi)" },
                ],
                value: regional.distanceUnit,
                onSelect: (v: string) =>
                  patchRegional({
                    distanceUnit: v as DistanceUnit,
                    measurementSystem: undefined,
                  }),
              },
              {
                label: "Height & Body Length",
                options: [
                  { value: "cm", label: "Centimetres (cm)" },
                  { value: "in", label: "Inches (in)" },
                ],
                value: sampleBodyUnit,
                onSelect: (v: string) =>
                  patchRegional({
                    bodyUnit: v as BodyMeasurementUnit,
                    measurementSystem: undefined,
                  }),
              },
              {
                label: "Short Course Distance",
                options: [
                  { value: "m", label: "Metres (m)" },
                  { value: "ft", label: "Feet (ft)" },
                ],
                value: sampleShortDistUnit,
                onSelect: (v: string) =>
                  patchRegional({
                    shortDistanceUnit: v as ShortDistanceUnit,
                    measurementSystem: undefined,
                  }),
              },
              {
                label: "Liquid Volume",
                options: [
                  { value: "ml", label: "Millilitres (ml)" },
                  { value: "fl_oz", label: "Fluid Ounces (fl oz)" },
                ],
                value: sampleVolumeUnit,
                onSelect: (v: string) =>
                  patchRegional({
                    volumeUnit: v as LiquidVolumeUnit,
                    measurementSystem: undefined,
                  }),
              },
              {
                label: "Temperature",
                options: [
                  { value: "c", label: "Celsius (°C)" },
                  { value: "f", label: "Fahrenheit (°F)" },
                ],
                value: regional.temperatureUnit,
                onSelect: (v: string) =>
                  patchRegional({
                    temperatureUnit: v as TemperatureUnit,
                    measurementSystem: undefined,
                  }),
              },
            ] as const
          ).map((group) => (
            <div
              key={group.label}
              className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] p-3"
            >
              <p className="mb-2 font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                {group.label}
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {group.options.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => group.onSelect(opt.value)}
                    aria-pressed={group.value === opt.value}
                    className={`min-h-[36px] rounded-[8px] border px-2 font-inter text-[12px] font-medium ${
                      group.value === opt.value
                        ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4">
          <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-mint)]">
            Example Values Preview
          </p>
          <p className="mt-1.5 font-inter text-[13px] text-[var(--text-primary)]">
            Weight:{" "}
            <strong>{formatWeightDisplay(28, "kg", regional.weightUnit)}</strong>{" "}
            · Distance:{" "}
            <strong>
              {formatDistanceDisplay(5, "km", regional.distanceUnit, 1)}
            </strong>{" "}
            · Height: <strong>{bodyExample}</strong> · Short:{" "}
            <strong>{shortDistExample}</strong> · Water:{" "}
            <strong>{volumeExample}</strong> · Temp: <strong>{tempExample}</strong>
          </p>
        </div>
      </Card>
    </Container>
  );
}

// ─── Storage & Sync ───────────────────────────────────────────────────────────

export function StorageAndSyncView() {
  const mounted = useHasMounted();
  const accountCtx = useActiveAccountContext();
  const { dict } = useUlvenikTranslations();
  const acc = accountCtx.account;

  const [onlineOverride, setOnlineOverride] = useState<boolean | null>(null);
  const isOnline =
    onlineOverride ??
    (mounted && typeof navigator !== "undefined" ? navigator.onLine : true);
  const [quotaEstimate, setQuotaEstimate] = useState<{
    usageBytes: number;
    quotaBytes: number;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [removeOfflineOpen, setRemoveOfflineOpen] = useState(false);
  const [clearCacheOpen, setClearCacheOpen] = useState(false);

  useEffect(() => {
    const onOnline = () => setOnlineOverride(true);
    const onOffline = () => setOnlineOverride(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    if (navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          setQuotaEstimate({
            usageBytes: est.usage ?? 0,
            quotaBytes: est.quota ?? 0,
          });
        })
        .catch(() => {});
    }
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const storageStats = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [blobs, pendingOutbox, drafts, activeMedia] = await Promise.all([
      db.mediaBlobs.toArray(),
      db.syncOutbox.filter((o) => o.syncStatus !== "synced").count(),
      db.formDrafts.count(),
      db.mediaItems.filter((m) => !m.isDeleted).count(),
    ]);
    let mediaBytes = 0;
    for (const item of blobs) {
      mediaBytes += item.blob?.size ?? 0;
    }
    return {
      mediaBytes,
      blobCount: blobs.length,
      pendingOutbox,
      drafts,
      activeMedia,
    };
  }, []);

  const prefs = acc?.storageSyncPrefs ?? {
    automaticSync: true,
    mobileDataSync: false,
    wifiOnlyLargeVideos: true,
    keepContentOffline: false,
    offlineCategories: {
      dogs: true,
      training: true,
      sc: true,
      health: true,
      goals: true,
      photos: false,
      videos: false,
      documents: true,
    },
    lastDownloadedAtIso: null,
  };

  const patchStorage = async (patch: Parameters<typeof saveStorageSyncPrefs>[0]["patch"]) => {
    await saveStorageSyncPrefs({
      accountId: acc?.id ?? accountCtx.ownerUserId,
      deviceId: accountCtx.deviceId,
      patch,
    });
  };

  const handleSyncNow = async () => {
    const res = await acknowledgeLocalSyncOutbox({
      accountId: acc?.id ?? accountCtx.ownerUserId,
      deviceId: accountCtx.deviceId,
      isOnline,
    });
    if (res.status === "offline") {
      setStatusMessage("You are currently offline. Pending changes remain queued locally.");
    } else {
      setStatusMessage(
        res.syncedCount > 0
          ? `Synchronized ${res.syncedCount} queued record change(s).`
          : "All local changes are up to date.",
      );
    }
  };

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <SettingsHeader eyebrow={dict.groupSettings} title={dict.storageTitle} />

      {statusMessage ? (
        <Card padding="md" className="border-[var(--accent-mint)]/50">
          <p className="font-inter text-[13px] text-[var(--accent-mint)]">
            {statusMessage}
          </p>
        </Card>
      ) : null}

      {/* Backup & Sync */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Backup &amp; Sync
            </h2>
            <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
              Pending changes: {storageStats?.pendingOutbox ?? 0} · Last synced:{" "}
              {acc?.lastSyncedAtIso
                ? formatRegionalDate(
                    acc.lastSyncedAtIso,
                    acc.regional.dateFormat,
                    acc.regional.timeZoneIana || "UTC",
                  )
                : "Local session active"}
            </p>
          </div>
          <SyncStatusBadge />
        </div>

        <div className="divide-y divide-[var(--border-hairline)]">
          <ToggleRow
            label="Automatic Sync"
            description="Sync queued journal updates automatically whenever connected."
            checked={prefs.automaticSync}
            onToggle={(next) => patchStorage({ automaticSync: next })}
          />
          <ToggleRow
            label="Use Mobile Data"
            description="Allow syncing on cellular connections when Wi-Fi is unavailable."
            checked={prefs.mobileDataSync}
            onToggle={(next) => patchStorage({ mobileDataSync: next })}
          />
          <ToggleRow
            label="Upload Large Videos on Wi-Fi Only"
            description="Prevents high mobile data usage for video attachments."
            checked={prefs.wifiOnlyLargeVideos}
            onToggle={(next) => patchStorage({ wifiOnlyLargeVideos: next })}
          />
        </div>

        <div className="flex justify-end">
          <Button type="button" onClick={handleSyncNow}>
            {isOnline ? "Sync Now" : "Offline — Queued Locally"}
          </Button>
        </div>
      </Card>

      {/* Offline Access */}
      <Card padding="lg" className="space-y-4">
        <ToggleRow
          label="Keep Content Offline"
          description="Retain selected records and documents directly in browser IndexedDB for offline training."
          checked={prefs.keepContentOffline}
          onToggle={(next) =>
            patchStorage({
              keepContentOffline: next,
              lastDownloadedAtIso: next ? new Date().toISOString() : prefs.lastDownloadedAtIso,
            })
          }
        />

        <div className="grid grid-cols-1 gap-x-6 divide-y divide-[var(--border-hairline)] sm:grid-cols-2 sm:divide-y-0">
          {(
            [
              { key: "dogs", label: "Dog Profiles" },
              { key: "training", label: "Training Records" },
              { key: "sc", label: "S&C Records" },
              { key: "health", label: "Health Records" },
              { key: "goals", label: "Goals" },
              { key: "documents", label: "Certificates & Documents" },
              { key: "photos", label: "Photos" },
              { key: "videos", label: "Videos" },
            ] as const
          ).map((cat) => (
            <ToggleRow
              key={cat.key}
              label={cat.label}
              checked={prefs.offlineCategories[cat.key]}
              onToggle={(next) =>
                patchStorage({
                  offlineCategories: {
                    ...prefs.offlineCategories,
                    [cat.key]: next,
                  },
                })
              }
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
          <span className="font-inter text-[12px] text-[var(--text-muted)]">
            {prefs.lastDownloadedAtIso
              ? `Offline package updated ${formatRegionalDate(
                  prefs.lastDownloadedAtIso,
                  acc?.regional.dateFormat ?? "DD/MM/YYYY",
                  acc?.regional.timeZoneIana || "UTC",
                )}`
              : "Offline data stored locally in IndexedDB"}
          </span>
          <Button
            type="button"
            variant="secondary"
            className="min-h-[36px] px-3.5 py-1.5 text-[12px]"
            onClick={() => setRemoveOfflineOpen(true)}
          >
            Remove Offline Copies
          </Button>
        </div>
      </Card>

      {/* Device Storage Breakdown */}
      <Card padding="lg" className="space-y-4">
        <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
          Local Storage Usage
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] p-3.5">
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Stored Media Blobs
            </p>
            <p className="mt-1 font-barlow text-[24px] font-bold">
              {formatBytesReadable(storageStats?.mediaBytes ?? 0)}
            </p>
            <p className="font-inter text-[11px] text-[var(--text-secondary)]">
              {storageStats?.blobCount ?? 0} file(s) · {storageStats?.activeMedia ?? 0} item(s)
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] p-3.5">
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Temporary Drafts
            </p>
            <p className="mt-1 font-barlow text-[24px] font-bold">
              {storageStats?.drafts ?? 0}
            </p>
            <p className="font-inter text-[11px] text-[var(--text-secondary)]">
              Safe to clear cleanly
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] p-3.5">
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Browser Storage Quota
            </p>
            <p className="mt-1 font-barlow text-[24px] font-bold">
              {quotaEstimate
                ? formatBytesReadable(quotaEstimate.usageBytes)
                : "Available"}
            </p>
            <p className="font-inter text-[11px] text-[var(--text-secondary)]">
              {quotaEstimate && quotaEstimate.quotaBytes > 0
                ? `of ${formatBytesReadable(quotaEstimate.quotaBytes)} quota`
                : "Managed by browser"}
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setClearCacheOpen(true)}
          >
            Clear Temporary Files
          </Button>
        </div>
      </Card>

      <ResponsiveModalOrSheet
        open={removeOfflineOpen}
        onClose={() => setRemoveOfflineOpen(false)}
        title="Remove Offline Copies"
      >
        <p className="mb-3 font-inter text-[13px] text-[var(--text-secondary)]">
          Disables offline caching on this device. Unsaved drafts, pending sync items, and original workspace records remain protected.
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setRemoveOfflineOpen(false)}>
            {dict.cancel}
          </Button>
          <Button
            variant="primary"
            onClick={async () => {
              await patchStorage({
                keepContentOffline: false,
                lastDownloadedAtIso: null,
              });
              setRemoveOfflineOpen(false);
              setStatusMessage(
                "Offline download pinning removed. Pending sync changes and originals were preserved.",
              );
            }}
          >
            Remove Offline Copies
          </Button>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={clearCacheOpen}
        onClose={() => setClearCacheOpen(false)}
        title="Clear Temporary Files"
      >
        <p className="mb-3 font-inter text-[13px] text-[var(--text-secondary)]">
          Clears cached form drafts only. Original photos, videos, PDFs, and unsent sync records are never removed.
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setClearCacheOpen(false)}>
            {dict.cancel}
          </Button>
          <Button
            variant="primary"
            onClick={async () => {
              const res = await clearTemporaryDeviceCacheSafely();
              setClearCacheOpen(false);
              setStatusMessage(
                `Cleared ${res.clearedDraftCount} temporary draft(s). Preserved ${res.preservedOriginalsCount} media item(s).`,
              );
            }}
          >
            Clear Temporary Files
          </Button>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
