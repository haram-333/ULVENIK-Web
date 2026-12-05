import { getUlvenikDb } from "@/core/db/dexie-db";
import type { AccountRecord } from "@/core/db/schema";
import {
  clearLocalSession,
  readLocalSession,
  validateEmailAddress,
  writeLocalSession,
  type LocalSessionInfo,
} from "@/core/domain/auth";
import { DEFAULT_CORE_ENTITLEMENTS } from "@/core/permissions/rbac";
import { generateRecordId } from "@/core/sync/offline-engine";
import { createBaseFields } from "@/core/sync/sync-engine";

export const ONBOARDING_SEEN_KEY = "ulvenik.onboarding_seen.v1";

async function digestPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  let hash = 0;
  for (let i = 0; i < data.length; i += 1) {
    hash = (hash * 31 + data[i]) >>> 0;
  }
  return hash.toString(16);
}

const CREDENTIALS_HASH_PREFIX = "ulvenik.cred.v1:";
const memoryCredentialHashes = new Map<string, string>();

function storeCredentialHash(accountId: string, hash: string): void {
  memoryCredentialHashes.set(accountId, hash);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(`${CREDENTIALS_HASH_PREFIX}${accountId}`, hash);
      window.localStorage.setItem(ONBOARDING_SEEN_KEY, "1");
    } catch {
      // Ignore storage limits
    }
  }
}

function readCredentialHash(accountId: string): string | null {
  if (typeof window !== "undefined") {
    const fromStorage = window.localStorage.getItem(
      `${CREDENTIALS_HASH_PREFIX}${accountId}`,
    );
    if (fromStorage) return fromStorage;
  }
  return memoryCredentialHashes.get(accountId) ?? null;
}

export async function registerAccountLocally(params: {
  fullName: string;
  email: string;
  password: string;
}): Promise<{ ok: true; session: LocalSessionInfo } | { ok: false; error: string }> {
  const { normalized, valid, error } = validateEmailAddress(params.email);
  if (!valid) return { ok: false, error: error ?? "Invalid email address." };

  const trimmedName = params.fullName.trim();
  if (!trimmedName) {
    return { ok: false, error: "Please enter your full name." };
  }

  const db = getUlvenikDb();
  const existing = await db.accounts
    .where("email")
    .equals(normalized)
    .filter((a) => !a.isDeleted)
    .first();

  if (existing) {
    return {
      ok: false,
      error: "An account with this email address already exists.",
    };
  }

  const accountId = generateRecordId();
  const nowIso = new Date().toISOString();
  const deviceId = "web-browser-primary";
  const account: AccountRecord = {
    ...createBaseFields({ ownerUserId: accountId, deviceId }, nowIso, accountId),
    displayName: trimmedName,
    email: normalized,
    emailVerified: false,
    twoFactorEnabled: false,
    appLockEnabled: false,
    role: "user",
    entitlements: DEFAULT_CORE_ENTITLEMENTS,
    regional: {
      countryCode: "GB",
      languageCode: "en",
      dateFormat: "DD/MM/YYYY",
      timeFormat: "24h",
      timeZoneIana:
        Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/London",
      weightUnit: "kg",
      distanceUnit: "km",
      temperatureUnit: "c",
    },
    notificationSettings: {
      enabled: true,
      trainingReminders: true,
      healthReminders: true,
      goalReminders: true,
      competitionReminders: true,
      quietHoursEnabled: false,
      quietHoursStart: "22:00",
      quietHoursEnd: "07:00",
    },
  };

  const hash = await digestPassword(params.password, accountId);
  await db.accounts.put(account);
  storeCredentialHash(accountId, hash);

  const session: LocalSessionInfo = {
    accountId,
    displayName: trimmedName,
    email: normalized,
    emailVerified: false,
    biometricEnabled: false,
    biometricOffered: false,
    onboardingCompleted: true,
    signedInAtIso: nowIso,
    provider: "email",
  };
  writeLocalSession(session);
  return { ok: true, session };
}

export async function signInWithEmailLocally(params: {
  email: string;
  password: string;
}): Promise<{ ok: true; session: LocalSessionInfo } | { ok: false; error: string }> {
  const { normalized, valid, error } = validateEmailAddress(params.email);
  if (!valid) return { ok: false, error: error ?? "Invalid email address." };
  if (!params.password) return { ok: false, error: "Please enter your password." };

  const db = getUlvenikDb();
  const account = await db.accounts
    .where("email")
    .equals(normalized)
    .filter((a) => !a.isDeleted)
    .first();

  if (!account) {
    return {
      ok: false,
      error: "Incorrect email address or password.",
    };
  }

  const storedHash = readCredentialHash(account.id);
  const attemptHash = await digestPassword(params.password, account.id);
  if (!storedHash || attemptHash !== storedHash) {
    return { ok: false, error: "Incorrect email address or password." };
  }

  const prev = readLocalSession();
  const session: LocalSessionInfo = {
    accountId: account.id,
    displayName: account.displayName,
    email: account.email,
    emailVerified: account.emailVerified,
    biometricEnabled: account.appLockEnabled,
    biometricOffered: Boolean(prev?.biometricOffered),
    onboardingCompleted: true,
    signedInAtIso: new Date().toISOString(),
    provider: "email",
  };
  writeLocalSession(session);
  return { ok: true, session };
}

export async function updateBiometricPreference(enable: boolean): Promise<void> {
  const session = readLocalSession();
  if (!session) return;
  writeLocalSession({
    ...session,
    biometricEnabled: enable,
    biometricOffered: true,
  });
  const db = getUlvenikDb();
  await db.accounts.update(session.accountId, {
    appLockEnabled: enable,
    updatedAt: new Date().toISOString(),
  });
}

export async function markCurrentEmailVerified(): Promise<void> {
  const session = readLocalSession();
  if (!session) return;
  writeLocalSession({ ...session, emailVerified: true });
  const db = getUlvenikDb();
  await db.accounts.update(session.accountId, {
    emailVerified: true,
    updatedAt: new Date().toISOString(),
  });
}

export function signOutLocally(): void {
  clearLocalSession();
}
