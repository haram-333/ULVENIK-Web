import { describe, expect, it } from "vitest";
import type {
  AccountRecord,
  AuditLogRecord,
  ClientErrorReportRecord,
  FeatureFlagRecord,
  RedeemCodeRecord,
} from "../core/db/schema";
import {
  canMutatePrivilegedAdminControls,
  canTriageSupportOrBugs,
  evaluateFeatureFlagForAccount,
  groupClientErrorReports,
  matchesAdminUserQuery,
  redactAccountForAdmin,
  serializeAuditLogsCsv,
  validateRedeemCodeEligibility,
} from "../core/domain/admin";
import {
  canAccessAdminPortal,
  DEFAULT_CORE_ENTITLEMENTS,
} from "../core/permissions/rbac";

const BASE_ACCOUNT: AccountRecord = {
  id: "acc-1234-uuid",
  ownerUserId: "acc-1234-uuid",
  createdAt: "2026-10-01T10:00:00Z",
  updatedAt: "2026-10-05T10:00:00Z",
  createdByDeviceId: "dev-1",
  lastModifiedByDeviceId: "dev-1",
  syncStatus: "synced",
  version: 1,
  isArchived: false,
  isDeleted: false,
  firstName: "Hannah",
  lastName: "Reid",
  displayName: "Hannah Reid",
  email: "hannah@example.com",
  pendingEmail: "pending@example.com",
  emailVerified: true,
  twoFactorEnabled: true,
  appLockEnabled: true,
  role: "user",
  entitlements: DEFAULT_CORE_ENTITLEMENTS,
  regional: {
    countryCode: "GB",
    languageCode: "en-GB",
    dateFormat: "DD/MM/YYYY",
    timeFormat: "24h",
    timeZoneIana: "Europe/London",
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

describe("Phase 10 — Isolated Admin RBAC, Redaction, Flags, Codes & Audit Logs", () => {
  it("enforces strict RBAC gates for users, moderators, and administrators", () => {
    expect(canAccessAdminPortal("user")).toBe(false);
    expect(canAccessAdminPortal("beta_tester")).toBe(false);
    expect(canAccessAdminPortal("moderator")).toBe(true);
    expect(canAccessAdminPortal("administrator")).toBe(true);

    expect(canTriageSupportOrBugs("moderator")).toBe(true);
    expect(canMutatePrivilegedAdminControls("moderator")).toBe(false);
    expect(canMutatePrivilegedAdminControls("administrator")).toBe(true);
  });

  it("redacts sensitive fields and searches accounts by name, email, or UUID", () => {
    const redacted = redactAccountForAdmin(BASE_ACCOUNT);

    expect(redacted.displayName).toBe("Hannah Reid");
    expect(redacted.email).toBe("hannah@example.com");
    expect("passwordUpdatedAtIso" in redacted).toBe(false);
    expect("pendingEmail" in redacted).toBe(false);

    expect(matchesAdminUserQuery(redacted, "hannah")).toBe(true);
    expect(matchesAdminUserQuery(redacted, "acc-1234")).toBe(true);
    expect(matchesAdminUserQuery(redacted, "missing@other.com")).toBe(false);
  });

  it("validates redeem code caps, expiration dates, and duplicate per-account redemptions", () => {
    const validCode: RedeemCodeRecord = {
      id: "rc-1",
      code: "ULV-SPORT99",
      pack: "sport_pack",
      maxRedemptions: 2,
      redemptionCount: 0,
      isActive: true,
      createdAtIso: "2026-11-01T00:00:00Z",
      expiresAtIso: "2027-01-01T00:00:00Z",
      createdByAdminId: "admin-1",
    };

    const okRes = validateRedeemCodeEligibility(
      validCode,
      BASE_ACCOUNT,
      new Date("2026-11-15T00:00:00Z"),
    );
    expect(okRes.ok).toBe(true);

    const expiredRes = validateRedeemCodeEligibility(
      validCode,
      BASE_ACCOUNT,
      new Date("2027-06-01T00:00:00Z"),
    );
    expect(expiredRes.ok).toBe(false);

    const dupRes = validateRedeemCodeEligibility(
      validCode,
      { ...BASE_ACCOUNT, redeemedCodes: ["ULV-SPORT99"] },
      new Date("2026-11-15T00:00:00Z"),
    );
    expect(dupRes.ok).toBe(false);
  });

  it("evaluates runtime feature flags cleanly by audience and rollout percentage", () => {
    const betaFlag: FeatureFlagRecord = {
      key: "offline_preload",
      name: "Offline Video Preload",
      description: "Beta video preload toggle",
      enabled: true,
      rolloutPercent: 100,
      audience: "beta_tester",
      updatedAtIso: "2026-11-29T10:00:00Z",
      updatedByAdminId: "admin-1",
    };

    expect(
      evaluateFeatureFlagForAccount(betaFlag, "u1", {
        ...DEFAULT_CORE_ENTITLEMENTS,
        role: "user",
      }),
    ).toBe(false);
    expect(
      evaluateFeatureFlagForAccount(betaFlag, "u1", {
        ...DEFAULT_CORE_ENTITLEMENTS,
        role: "beta_tester",
      }),
    ).toBe(true);
  });

  it("groups client error reports by fingerprint and serializes audit CSV safely", () => {
    const errors: ClientErrorReportRecord[] = [
      {
        id: "e1",
        errorIdentifier: "ERR_SYNC",
        fingerprint: "sync.retry",
        message: "Outbox timeout",
        appVersion: "0.1.0",
        osBrowser: "Win32",
        syncStatusSnapshot: "retry_pending",
        occurredAtIso: "2026-11-29T10:00:00Z",
        resolved: false,
      },
      {
        id: "e2",
        errorIdentifier: "ERR_SYNC",
        fingerprint: "sync.retry",
        message: "Outbox timeout",
        appVersion: "0.1.0",
        osBrowser: "Win32",
        syncStatusSnapshot: "retry_pending",
        occurredAtIso: "2026-11-29T11:00:00Z",
        resolved: true,
      },
    ];

    const grouped = groupClientErrorReports(errors);
    expect(grouped).toHaveLength(1);
    expect(grouped[0]?.count).toBe(2);
    expect(grouped[0]?.unresolvedCount).toBe(1);

    const logs: AuditLogRecord[] = [
      {
        id: "log-1",
        timestamp: "2026-11-29T12:00:00Z",
        responsibleAdminId: "admin-1",
        actionType: "entitlement.override",
        targetId: "acc-1234",
        metadataSummary: 'Granted "sport_pack"',
        beforeSnapshot: null,
        afterSnapshot: '{"packs":["core","sport_pack"]}',
      },
    ];
    const csv = serializeAuditLogsCsv(logs);
    expect(csv).toContain("Responsible Admin,Action Type");
    expect(csv).toContain('"Granted ""sport_pack"""');
  });
});
