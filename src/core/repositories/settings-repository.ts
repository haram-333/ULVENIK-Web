import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  AccountRecord,
  NotificationSettings,
  RegionalPreferences,
  StorageSyncPreferences,
} from "@/core/db/schema";
import {
  clearLocalSession,
  readLocalSession,
  validateEmailAddress,
  writeLocalSession,
} from "@/core/domain/auth";
import { updateBiometricPreference } from "@/core/auth/local-auth-service";
import { detectMeasurementSystem } from "@/core/domain/regional";
import { commitLocalEntityMutation } from "@/core/sync/sync-engine";
import { ensureLocalAccountRecord } from "./account-repository";

export async function updatePersonalProfile(params: {
  readonly accountId: string;
  readonly deviceId: string;
  readonly firstName: string;
  readonly lastName?: string | null;
  readonly displayName?: string | null;
  readonly avatarMediaId?: string | null;
}): Promise<AccountRecord> {
  const db = getUlvenikDb();
  const existing = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });

  const cleanFirst = params.firstName.trim();
  const cleanLast = params.lastName?.trim() || null;
  const computedFull = [cleanFirst, cleanLast].filter(Boolean).join(" ");
  const finalDisplay = params.displayName?.trim() || computedFull;

  const updated = await commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      firstName: cleanFirst,
      lastName: cleanLast,
      displayName: finalDisplay,
      avatarMediaId:
        params.avatarMediaId !== undefined
          ? params.avatarMediaId
          : existing.avatarMediaId,
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );

  const session = typeof window !== "undefined" ? readLocalSession() : null;
  if (session) {
    writeLocalSession({ ...session, displayName: finalDisplay });
  }

  return updated;
}

export async function requestEmailAddressChange(params: {
  readonly accountId: string;
  readonly deviceId: string;
  readonly newEmail: string;
}): Promise<{ ok: true; account: AccountRecord } | { ok: false; error: string }> {
  const { normalized, valid, error } = validateEmailAddress(params.newEmail);
  if (!valid) return { ok: false, error: error ?? "Invalid email address." };

  const db = getUlvenikDb();
  const existing = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });

  if (existing.email.toLowerCase() === normalized) {
    return {
      ok: false,
      error: "New email address must be different from your current address.",
    };
  }

  // Keep active email working cleanly until confirmed (matches Page 5 Review spec)
  const updated = await commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      pendingEmail: normalized,
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );

  return { ok: true, account: updated };
}

export async function confirmPendingEmailAddress(params: {
  readonly accountId: string;
  readonly deviceId: string;
}): Promise<AccountRecord | null> {
  const db = getUlvenikDb();
  const existing = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });
  if (!existing.pendingEmail) return null;

  const nextEmail = existing.pendingEmail;
  const updated = await commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      email: nextEmail,
      pendingEmail: null,
      emailVerified: true,
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );

  const session = typeof window !== "undefined" ? readLocalSession() : null;
  if (session) {
    writeLocalSession({ ...session, email: nextEmail, emailVerified: true });
  }
  return updated;
}

export async function updatePasswordMetadata(params: {
  readonly accountId: string;
  readonly deviceId: string;
}): Promise<AccountRecord> {
  const db = getUlvenikDb();
  const existing = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });
  return commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      passwordUpdatedAtIso: new Date().toISOString(),
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );
}

export async function setTwoFactorEnabledState(params: {
  readonly accountId: string;
  readonly deviceId: string;
  readonly enabled: boolean;
}): Promise<AccountRecord> {
  const db = getUlvenikDb();
  const existing = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });
  return commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      twoFactorEnabled: params.enabled,
      twoFactorEnabledAtIso: params.enabled ? new Date().toISOString() : null,
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );
}

export async function updatePrivacySecurityPrefs(params: {
  readonly accountId: string;
  readonly deviceId: string;
  readonly appLockEnabled?: boolean;
  readonly autoLockMinutes?: number | null;
  readonly hideNotificationPreviews?: boolean;
}): Promise<AccountRecord> {
  const db = getUlvenikDb();
  const existing = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });

  if (params.appLockEnabled !== undefined) {
    await updateBiometricPreference(params.appLockEnabled);
  }

  return commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      appLockEnabled:
        params.appLockEnabled !== undefined
          ? params.appLockEnabled
          : existing.appLockEnabled,
      autoLockMinutes:
        params.autoLockMinutes !== undefined
          ? params.autoLockMinutes
          : existing.autoLockMinutes ?? null,
      hideNotificationPreviews:
        params.hideNotificationPreviews !== undefined
          ? params.hideNotificationPreviews
          : existing.hideNotificationPreviews ?? false,
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );
}

export async function saveRegionalPreferences(params: {
  readonly accountId: string;
  readonly deviceId: string;
  readonly patch: Partial<RegionalPreferences>;
}): Promise<AccountRecord> {
  const db = getUlvenikDb();
  const existing = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });

  const merged: RegionalPreferences = {
    ...existing.regional,
    ...params.patch,
  };
  const resolvedSystem =
    params.patch.measurementSystem ?? detectMeasurementSystem(merged);

  return commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      regional: {
        ...merged,
        measurementSystem: resolvedSystem,
      },
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );
}

export async function saveNotificationSettings(params: {
  readonly accountId: string;
  readonly deviceId: string;
  readonly patch: Partial<NotificationSettings>;
}): Promise<AccountRecord> {
  const db = getUlvenikDb();
  const existing = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });

  const nextSettings: NotificationSettings = {
    ...existing.notificationSettings,
    ...params.patch,
  };

  if (
    nextSettings.quietHoursEnabled &&
    nextSettings.quietHoursStart === nextSettings.quietHoursEnd
  ) {
    throw new Error("Quiet Hours start and end times cannot be identical.");
  }

  return commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      notificationSettings: nextSettings,
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );
}

export async function resetNotificationSettingsToDefaults(params: {
  readonly accountId: string;
  readonly deviceId: string;
}): Promise<AccountRecord> {
  return saveNotificationSettings({
    accountId: params.accountId,
    deviceId: params.deviceId,
    patch: {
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
  });
}

export async function saveStorageSyncPrefs(params: {
  readonly accountId: string;
  readonly deviceId: string;
  readonly patch: Partial<StorageSyncPreferences>;
}): Promise<AccountRecord> {
  const db = getUlvenikDb();
  const existing = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });
  const basePrefs: StorageSyncPreferences = existing.storageSyncPrefs ?? {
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

  return commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      storageSyncPrefs: {
        ...basePrefs,
        ...params.patch,
        offlineCategories: {
          ...basePrefs.offlineCategories,
          ...(params.patch.offlineCategories ?? {}),
        },
      },
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );
}

export async function acknowledgeLocalSyncOutbox(params: {
  readonly accountId: string;
  readonly deviceId: string;
  readonly isOnline: boolean;
}): Promise<{ readonly status: "synced" | "offline"; readonly syncedCount: number }> {
  if (!params.isOnline) {
    return { status: "offline", syncedCount: 0 };
  }
  const db = getUlvenikDb();
  const existing = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });
  const pending = await db.syncOutbox.toArray();
  const nowIso = new Date().toISOString();

  await db.transaction("rw", db.syncOutbox, db.accounts, async () => {
    for (const op of pending) {
      await db.syncOutbox.update(op.operationId, { syncStatus: "synced" });
    }
    await db.accounts.update(existing.id, {
      lastSyncedAtIso: nowIso,
      updatedAt: nowIso,
    });
  });

  return { status: "synced", syncedCount: pending.length };
}

export async function clearTemporaryDeviceCacheSafely(): Promise<{
  readonly clearedDraftCount: number;
  readonly preservedOriginalsCount: number;
}> {
  const db = getUlvenikDb();
  const draftsCount = await db.formDrafts.count();
  await db.formDrafts.clear();
  const originalsCount = await db.mediaItems
    .filter((m) => !m.isDeleted)
    .count();
  return {
    clearedDraftCount: draftsCount,
    preservedOriginalsCount: originalsCount,
  };
}

export async function exportAccountDataBundleJson(accountId: string): Promise<{
  readonly jsonString: string;
  readonly byteSize: number;
  readonly filename: string;
}> {
  const db = getUlvenikDb();
  const [
    account,
    dogs,
    sessions,
    skills,
    exercises,
    scActivities,
    healthRecords,
    goals,
    sports,
    competitions,
    rewards,
    equipment,
  ] = await Promise.all([
    db.accounts.get(accountId),
    db.dogs.filter((d) => !d.isDeleted).toArray(),
    db.sessions.filter((s) => !s.isDeleted).toArray(),
    db.skills.filter((s) => !s.isDeleted).toArray(),
    db.exercises.filter((e) => !e.isDeleted).toArray(),
    db.scActivities.filter((a) => !a.isDeleted).toArray(),
    db.healthRecords.filter((h) => !h.isDeleted).toArray(),
    db.goals.filter((g) => !g.isDeleted).toArray(),
    db.sports.filter((sp) => !sp.isDeleted).toArray(),
    db.competitions.filter((c) => !c.isDeleted).toArray(),
    db.rewards.filter((r) => !r.isDeleted).toArray(),
    db.equipment.filter((e) => !e.isDeleted).toArray(),
  ]);

  const payload = {
    exportedAtIso: new Date().toISOString(),
    account: account
      ? {
          id: account.id,
          displayName: account.displayName,
          email: account.email,
          regional: account.regional,
          entitlements: account.entitlements,
        }
      : null,
    dogs,
    sessions,
    skills,
    exercises,
    scActivities,
    healthRecords,
    goals,
    sports,
    competitions,
    rewards,
    equipment,
  };
  const jsonString = JSON.stringify(payload, null, 2);
  const byteSize = new TextEncoder().encode(jsonString).byteLength;
  const dateStamp = new Date().toISOString().slice(0, 10);
  return {
    jsonString,
    byteSize,
    filename: `Ulvenik_Data_Export_${dateStamp}.json`,
  };
}

export async function deleteLocalAccountAndWorkspace(accountId: string): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.accounts.get(accountId);
  if (existing && !existing.isDeleted) {
    await commitLocalEntityMutation(
      db.accounts,
      "account",
      {
        ...existing,
        isDeleted: true,
        deletedAt: new Date().toISOString(),
      },
      "soft_delete",
      1,
    );
  }
  clearLocalSession();
}

