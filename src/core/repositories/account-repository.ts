"use client";

import { useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { AccountRecord } from "@/core/db/schema";
import { readLocalSession } from "@/core/domain/auth";
import {
  DEFAULT_CORE_ENTITLEMENTS,
  type EntitlementState,
  type PackEntitlement,
} from "@/core/permissions/rbac";
import { commitLocalEntityMutation, createBaseFields } from "@/core/sync/sync-engine";

export interface ActiveUserContext {
  readonly ownerUserId: string;
  readonly deviceId: string;
  readonly displayName: string;
  readonly firstName: string;
  readonly initials: string;
  readonly entitlements: EntitlementState;
  readonly account: AccountRecord | null;
}

const DEFAULT_LOCAL_ACCOUNT_ID = "local-owner";

export function extractFirstNameAndInitials(displayName?: string | null): {
  firstName: string;
  initials: string;
} {
  const clean = (displayName ?? "").trim();
  if (!clean) return { firstName: "", initials: "U" };
  const parts = clean.split(/\s+/);
  const firstName = parts[0] ?? "";
  const initials =
    parts.length >= 2
      ? `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase()
      : `${parts[0].slice(0, 2)}`.toUpperCase();
  return { firstName, initials: initials || "U" };
}

export async function getActiveUserContext(): Promise<ActiveUserContext> {
  const session = typeof window !== "undefined" ? readLocalSession() : null;
  const sessionAccountId = session?.accountId ?? null;
  const db = getUlvenikDb();

  let account: AccountRecord | undefined;
  if (sessionAccountId) {
    account = await db.accounts.get(sessionAccountId);
  }
  if (!account) {
    account = await db.accounts.filter((a) => !a.isDeleted).first();
  }

  const displayName = account?.displayName ?? session?.displayName ?? "";
  const { firstName, initials } = extractFirstNameAndInitials(displayName);

  return {
    ownerUserId: account?.id ?? sessionAccountId ?? DEFAULT_LOCAL_ACCOUNT_ID,
    deviceId: "web-browser-primary",
    displayName,
    firstName,
    initials,
    entitlements: account?.entitlements ?? DEFAULT_CORE_ENTITLEMENTS,
    account: account ?? null,
  };
}

const subscribeHydration = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

export function useActiveAccountContext(): ActiveUserContext {
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    getClientHydrated,
    getServerHydrated,
  );
  const session = hydrated ? readLocalSession() : null;
  const sessionAccountId = session?.accountId ?? null;

  const account = useLiveQuery(async () => {
    if (!hydrated) return null;
    const db = getUlvenikDb();
    if (sessionAccountId) {
      const found = await db.accounts.get(sessionAccountId);
      if (found && !found.isDeleted) return found;
    }
    const first = await db.accounts.filter((a) => !a.isDeleted).first();
    return first ?? null;
  }, [hydrated, sessionAccountId]);

  const displayName = account?.displayName ?? session?.displayName ?? "";
  const { firstName, initials } = extractFirstNameAndInitials(displayName);

  return {
    ownerUserId: account?.id ?? sessionAccountId ?? DEFAULT_LOCAL_ACCOUNT_ID,
    deviceId: "web-browser-primary",
    displayName,
    firstName,
    initials,
    entitlements: account?.entitlements ?? DEFAULT_CORE_ENTITLEMENTS,
    account: account ?? null,
  };
}

export function useUnreadNotificationCount(ownerUserId: string): number {
  const count = useLiveQuery(async () => {
    const db = getUlvenikDb();
    return db.notifications
      .where("ownerUserId")
      .equals(ownerUserId)
      .filter((n) => !n.isDeleted && !n.isRead)
      .count();
  }, [ownerUserId]);

  return count ?? 0;
}

export async function ensureLocalAccountRecord(params?: {
  readonly accountId?: string;
  readonly deviceId?: string;
}): Promise<AccountRecord> {
  const db = getUlvenikDb();
  const targetId = params?.accountId ?? DEFAULT_LOCAL_ACCOUNT_ID;
  const deviceId = params?.deviceId ?? "web-browser-primary";

  let existing = await db.accounts.get(targetId);
  if (!existing) {
    existing = await db.accounts.filter((a) => !a.isDeleted).first();
  }
  if (existing && !existing.isDeleted) {
    return existing;
  }

  const nowIso = new Date().toISOString();
  const created: AccountRecord = {
    ...createBaseFields({ ownerUserId: targetId, deviceId }, nowIso, targetId),
    firstName: null,
    lastName: null,
    displayName: "",
    email: "",
    pendingEmail: null,
    emailVerified: false,
    twoFactorEnabled: false,
    twoFactorEnabledAtIso: null,
    passwordUpdatedAtIso: null,
    appLockEnabled: false,
    autoLockMinutes: null,
    hideNotificationPreviews: false,
    lastSyncedAtIso: null,
    startScreen: "home",
    calendarDefaultView: "month",
    storageSyncPrefs: {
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
    },
    role: "user",
    entitlements: DEFAULT_CORE_ENTITLEMENTS,
    regional: {
      countryCode: "GB",
      languageCode: "en-GB",
      useDeviceLanguage: false,
      dateFormat: "DD/MM/YYYY",
      timeFormat: "24h",
      weekStartsOn: "monday",
      timeZoneIana:
        Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/London",
      useDeviceTimeZone: true,
      measurementSystem: "metric",
      weightUnit: "kg",
      distanceUnit: "km",
      temperatureUnit: "c",
      bodyUnit: "cm",
      shortDistanceUnit: "m",
      volumeUnit: "ml",
      durationDisplay: "compact",
    },
    notificationSettings: {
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
    },
  };

  return commitLocalEntityMutation(
    db.accounts,
    "account",
    created,
    "create",
    1,
  );
}

export async function updateLocalAccountPacks(params: {
  readonly accountId: string;
  readonly deviceId: string;
  readonly activePacks: readonly PackEntitlement[];
  readonly subscriptionStatus?: EntitlementState["subscriptionStatus"];
  readonly billingCycle?: EntitlementState["billingCycle"];
}): Promise<AccountRecord | null> {
  const db = getUlvenikDb();
  const existing = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });

  const uniquePacks: PackEntitlement[] = Array.from(
    new Set<PackEntitlement>(["core", ...params.activePacks]),
  );

  return commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      entitlements: {
        ...existing.entitlements,
        activePacks: uniquePacks,
        subscriptionStatus:
          params.subscriptionStatus ?? existing.entitlements.subscriptionStatus,
        billingCycle: params.billingCycle ?? existing.entitlements.billingCycle,
      },
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );
}
