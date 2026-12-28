import {
  clearApiSession,
  readApiSession,
  saveAuthEnvelope,
  ulvenikApi,
  UlvenikApiError,
  type ApiSessionState,
} from "@/core/api/ulvenik-api";
import {
  signInWithApplePopup,
  signInWithGooglePopup,
} from "@/core/auth/firebase-web";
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
  clearApiSession();
}

function entitlementsFromApi(list: readonly string[]) {
  const upper = new Set(list.map((s) => s.toUpperCase()));
  const activePacks: Array<"core" | "sport_pack" | "trainer_pack"> = ["core"];
  if (upper.has("SPORT_PACK")) activePacks.push("sport_pack");
  if (upper.has("TRAINER_PACK")) activePacks.push("trainer_pack");
  return {
    ...DEFAULT_CORE_ENTITLEMENTS,
    activePacks,
  };
}

export async function syncApiSessionToDexie(
  apiState: ApiSessionState,
  provider: LocalSessionInfo["provider"] = "email",
): Promise<LocalSessionInfo> {
  const user = apiState.user;
  const accountId = user?.id || generateRecordId();
  const displayName =
    (user?.displayName ?? "").trim() ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
    user?.email ||
    "Ulvenik User";
  const email = (user?.email ?? "").trim().toLowerCase();
  const nowIso = new Date().toISOString();
  const db = getUlvenikDb();
  const existing = await db.accounts.get(accountId);
  const entitlements = entitlementsFromApi(apiState.entitlements);

  const account: AccountRecord = existing
    ? {
        ...existing,
        displayName,
        email: email || existing.email,
        emailVerified: Boolean(user?.emailVerified ?? existing.emailVerified),
        twoFactorEnabled: Boolean(user?.twoFactorEnabled ?? existing.twoFactorEnabled),
        role: (user?.role?.toLowerCase() as AccountRecord["role"]) || existing.role,
        entitlements,
        updatedAt: nowIso,
      }
    : {
        ...createBaseFields({ ownerUserId: accountId, deviceId: "web-browser-primary" }, nowIso, accountId),
        displayName,
        email,
        emailVerified: Boolean(user?.emailVerified),
        twoFactorEnabled: Boolean(user?.twoFactorEnabled),
        appLockEnabled: false,
        role: (user?.role?.toLowerCase() as AccountRecord["role"]) || "user",
        entitlements,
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

  await db.accounts.put(account);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ONBOARDING_SEEN_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  }

  const prev = readLocalSession();
  const session: LocalSessionInfo = {
    accountId,
    displayName,
    email: account.email,
    emailVerified: account.emailVerified,
    biometricEnabled: account.appLockEnabled,
    biometricOffered: Boolean(prev?.biometricOffered),
    onboardingCompleted: true,
    signedInAtIso: nowIso,
    provider,
  };
  writeLocalSession(session);
  return session;
}

export async function registerWithBackend(params: {
  fullName: string;
  email: string;
  password: string;
}): Promise<{ ok: true; session: LocalSessionInfo } | { ok: false; error: string }> {
  const { normalized, valid, error } = validateEmailAddress(params.email);
  if (!valid) return { ok: false, error: error ?? "Invalid email address." };
  const trimmedName = params.fullName.trim();
  if (!trimmedName) return { ok: false, error: "Please enter your full name." };
  const parts = trimmedName.split(/\s+/);
  try {
    const apiState = await ulvenikApi.register({
      email: normalized,
      password: params.password,
      firstName: parts[0],
      lastName: parts.length > 1 ? parts.slice(1).join(" ") : undefined,
      displayName: trimmedName,
    });
    const session = await syncApiSessionToDexie(apiState, "email");
    return { ok: true, session };
  } catch (err) {
    if (err instanceof UlvenikApiError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: "Unable to reach ULVENIK servers. Please try again." };
  }
}

export async function signInWithEmailBackend(params: {
  email: string;
  password: string;
  totpCode?: string;
}): Promise<
  | { ok: true; session: LocalSessionInfo }
  | { ok: false; error: string; code?: string }
> {
  const { normalized, valid, error } = validateEmailAddress(params.email);
  if (!valid) return { ok: false, error: error ?? "Invalid email address." };
  if (!params.password) return { ok: false, error: "Please enter your password." };
  try {
    const apiState = await ulvenikApi.login({
      email: normalized,
      password: params.password,
      totpCode: params.totpCode,
    });
    const session = await syncApiSessionToDexie(apiState, "email");
    return { ok: true, session };
  } catch (err) {
    if (err instanceof UlvenikApiError) {
      return { ok: false, error: err.message, code: err.code };
    }
    return { ok: false, error: "Unable to reach ULVENIK servers. Please try again." };
  }
}

export async function signInWithGoogleBackend(): Promise<
  { ok: true; session: LocalSessionInfo } | { ok: false; error: string }
> {
  try {
    const oauth = await signInWithGooglePopup();
    const apiState = await ulvenikApi.signInWithFirebase({
      idToken: oauth.idToken,
      firstName: oauth.firstName,
      lastName: oauth.lastName,
    });
    const session = await syncApiSessionToDexie(apiState, "google");
    return { ok: true, session };
  } catch (err) {
    if (err instanceof UlvenikApiError) {
      return { ok: false, error: err.message };
    }
    const msg = err instanceof Error ? err.message : "Google Sign-In failed.";
    return { ok: false, error: msg };
  }
}

export async function signInWithAppleBackend(): Promise<
  { ok: true; session: LocalSessionInfo } | { ok: false; error: string }
> {
  try {
    const oauth = await signInWithApplePopup();
    const apiState = await ulvenikApi.signInWithFirebase({
      idToken: oauth.idToken,
      firstName: oauth.firstName,
      lastName: oauth.lastName,
    });
    const session = await syncApiSessionToDexie(apiState, "apple");
    return { ok: true, session };
  } catch (err) {
    if (err instanceof UlvenikApiError) {
      return { ok: false, error: err.message };
    }
    const msg = err instanceof Error ? err.message : "Apple Sign-In failed.";
    return { ok: false, error: msg };
  }
}

export async function refreshVerificationBackend(): Promise<{
  verified: boolean;
  error?: string;
}> {
  if (!readApiSession()) {
    await markCurrentEmailVerified();
    return { verified: true };
  }
  try {
    const me = await ulvenikApi.getMe();
    const apiState = saveAuthEnvelope({ user: me });
    const session = await syncApiSessionToDexie(apiState);
    if (!session.emailVerified) {
      return {
        verified: false,
        error: "Your email is not verified yet. Please click the verification link in your inbox first.",
      };
    }
    return { verified: true };
  } catch (err) {
    return {
      verified: false,
      error: err instanceof UlvenikApiError ? err.message : "Could not check verification status.",
    };
  }
}

export async function resendVerificationBackend(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!readApiSession()) {
    return {
      ok: true,
      message: "Verification email requested.",
    };
  }
  try {
    await ulvenikApi.resendVerification();
    return {
      ok: true,
      message: "A fresh verification email has been sent to your inbox.",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof UlvenikApiError ? err.message : "Failed to resend verification email.",
    };
  }
}

export async function signOutBackend(): Promise<void> {
  await ulvenikApi.logout();
  clearLocalSession();
}
