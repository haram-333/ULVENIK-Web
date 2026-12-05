import type {
  AccountRecord,
  AuditLogRecord,
  BugSeverityLevel,
  ClientErrorReportRecord,
  FeatureFlagRecord,
  FeatureRequestWorkflowStatus,
  RedeemCodeRecord,
  SupportSubmissionRecord,
} from "@/core/db/schema";
import {
  canAccessAdminPortal,
  hasSportPack,
  hasTrainerPack,
  type EntitlementState,
  type PackEntitlement,
  type PlatformRole,
} from "@/core/permissions/rbac";

/**
 * Pure Domain Rules & Privacy Redaction for the Administrative Portal
 * (Backend Architecture Parts 4, 5, 7, 8 & Project Delivery Part 2).
 */

export interface RedactedAdminUserSummary {
  readonly id: string;
  readonly displayName: string;
  readonly email: string;
  readonly role: PlatformRole;
  readonly accountStatus: "active" | "suspended";
  readonly suspensionReason: string | null;
  readonly activePacks: readonly PackEntitlement[];
  readonly subscriptionStatus: EntitlementState["subscriptionStatus"];
  readonly emailVerified: boolean;
  readonly twoFactorEnabled: boolean;
  readonly redeemedCodesCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Administrators and Moderators never inspect plaintext passwords, recovery tokens,
 * biometric handles, or private user notes in account directory listings.
 */
export function redactAccountForAdmin(
  acc: AccountRecord,
): RedactedAdminUserSummary {
  return {
    id: acc.id,
    displayName: acc.displayName || [acc.firstName, acc.lastName].filter(Boolean).join(" ") || "Unnamed Account",
    email: acc.email || "No email linked",
    role: acc.role,
    accountStatus: acc.accountStatus ?? "active",
    suspensionReason: acc.suspensionReason ?? null,
    activePacks: [...acc.entitlements.activePacks],
    subscriptionStatus: acc.entitlements.subscriptionStatus,
    emailVerified: acc.emailVerified,
    twoFactorEnabled: acc.twoFactorEnabled,
    redeemedCodesCount: acc.redeemedCodes?.length ?? 0,
    createdAt: acc.createdAt,
    updatedAt: acc.updatedAt,
  };
}

export function canMutatePrivilegedAdminControls(role: PlatformRole): boolean {
  return role === "administrator";
}

export function canTriageSupportOrBugs(role: PlatformRole): boolean {
  return canAccessAdminPortal(role);
}

export function matchesAdminUserQuery(
  user: RedactedAdminUserSummary,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    user.id.toLowerCase().includes(q) ||
    user.displayName.toLowerCase().includes(q) ||
    user.email.toLowerCase().includes(q)
  );
}

export function generateSafeRedeemCodeString(prefix = "ULV"): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix.toUpperCase()}-${suffix}`;
}

export function validateRedeemCodeEligibility(
  codeRecord: RedeemCodeRecord | undefined,
  account: AccountRecord,
  now = new Date(),
): { readonly ok: true; readonly packsToGrant: readonly PackEntitlement[] } | { readonly ok: false; readonly error: string } {
  if (!codeRecord || !codeRecord.isActive) {
    return { ok: false, error: "Redeem code is invalid or inactive." };
  }
  if (
    codeRecord.expiresAtIso &&
    new Date(codeRecord.expiresAtIso).getTime() < now.getTime()
  ) {
    return { ok: false, error: "This redeem code has expired." };
  }
  if (codeRecord.redemptionCount >= codeRecord.maxRedemptions) {
    return { ok: false, error: "This redeem code has reached its redemption limit." };
  }
  if ((account.redeemedCodes ?? []).includes(codeRecord.code)) {
    return { ok: false, error: "This code has already been redeemed on your account." };
  }

  const packsToGrant: PackEntitlement[] =
    codeRecord.pack === "all_packs"
      ? ["sport_pack", "trainer_pack"]
      : [codeRecord.pack];
  return { ok: true, packsToGrant };
}

export function evaluateFeatureFlagForAccount(
  flag: FeatureFlagRecord,
  accountId: string,
  entitlements: EntitlementState,
): boolean {
  if (!flag.enabled) return false;
  if (flag.audience === "beta_tester" && entitlements.role !== "beta_tester") {
    return false;
  }
  if (flag.audience === "administrators" && !canAccessAdminPortal(entitlements.role)) {
    return false;
  }
  if (flag.audience === "sport_pack" && !hasSportPack(entitlements)) {
    return false;
  }
  if (flag.audience === "trainer_pack" && !hasTrainerPack(entitlements)) {
    return false;
  }
  if (flag.rolloutPercent >= 100) return true;
  if (flag.rolloutPercent <= 0) return false;

  // Deterministic bucket per flag key + account ID cleanly without jitter
  let hash = 0;
  const input = `${flag.key}:${accountId}`;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash % 100 < flag.rolloutPercent;
}

export interface GroupedClientErrorSummary {
  readonly fingerprint: string;
  readonly errorIdentifier: string;
  readonly sampleMessage: string;
  readonly count: number;
  readonly unresolvedCount: number;
  readonly latestOccurredAtIso: string;
  readonly affectedVersions: readonly string[];
  readonly latestStackTrace: string | null;
  readonly items: readonly ClientErrorReportRecord[];
}

export function groupClientErrorReports(
  reports: readonly ClientErrorReportRecord[],
): readonly GroupedClientErrorSummary[] {
  const buckets = new Map<string, ClientErrorReportRecord[]>();
  for (const r of reports) {
    const key = r.fingerprint || r.errorIdentifier;
    const list = buckets.get(key) ?? [];
    list.push(r);
    buckets.set(key, list);
  }

  const groups: GroupedClientErrorSummary[] = [];
  for (const [fingerprint, list] of buckets.entries()) {
    const sorted = [...list].sort((a, b) =>
      b.occurredAtIso.localeCompare(a.occurredAtIso),
    );
    const latest = sorted[0];
    const versions = Array.from(new Set(sorted.map((x) => x.appVersion)));
    groups.push({
      fingerprint,
      errorIdentifier: latest.errorIdentifier,
      sampleMessage: latest.message,
      count: sorted.length,
      unresolvedCount: sorted.filter((x) => !x.resolved).length,
      latestOccurredAtIso: latest.occurredAtIso,
      affectedVersions: versions,
      latestStackTrace: latest.stackTrace ?? null,
      items: sorted,
    });
  }

  return groups.sort((a, b) =>
    b.latestOccurredAtIso.localeCompare(a.latestOccurredAtIso),
  );
}

export const BUG_SEVERITY_META: Record<
  BugSeverityLevel,
  { readonly label: string; readonly guidance: string }
> = {
  critical: {
    label: "Critical",
    guidance: "Data loss, login failure, sync failure, crash preventing use, or security vulnerability.",
  },
  major: {
    label: "Major",
    guidance: "Incorrect statistics, media upload failure, broken navigation, or subscription errors.",
  },
  minor: {
    label: "Minor",
    guidance: "Minor layout inconsistencies, cosmetic issues, small animation defects, or typos.",
  },
  enhancement: {
    label: "Enhancement",
    guidance: "Suggested improvement that does not block release.",
  },
};

export const FEATURE_STATUS_LABELS: Record<FeatureRequestWorkflowStatus, string> = {
  under_review: "Under Review",
  planned: "Planned",
  in_development: "In Development",
  testing: "Testing",
  released: "Released",
  not_planned: "Not Planned",
};

export function serializeAuditLogsCsv(logs: readonly AuditLogRecord[]): string {
  const escape = (val: string | null | undefined) => {
    const text = (val ?? "").replace(/"/g, '""');
    return `"${text}"`;
  };
  const header = [
    "ID",
    "Timestamp",
    "Responsible Admin",
    "Action Type",
    "Target ID",
    "Summary",
    "Before",
    "After",
  ].join(",");

  const rows = logs.map((l) =>
    [
      escape(l.id),
      escape(l.timestamp),
      escape(l.responsibleAdminId),
      escape(l.actionType),
      escape(l.targetId),
      escape(l.metadataSummary),
      escape(l.beforeSnapshot),
      escape(l.afterSnapshot),
    ].join(","),
  );
  return [header, ...rows].join("\n");
}

export function partitionAdminSubmissions(
  items: readonly SupportSubmissionRecord[],
): {
  readonly supportTickets: readonly SupportSubmissionRecord[];
  readonly bugReports: readonly SupportSubmissionRecord[];
  readonly featureRequests: readonly SupportSubmissionRecord[];
} {
  const sorted = [...items]
    .filter((i) => !i.isDeleted)
    .sort((a, b) => b.submittedAtIso.localeCompare(a.submittedAtIso));
  return {
    supportTickets: sorted.filter((i) => i.kind === "contact_support"),
    bugReports: sorted.filter((i) => i.kind === "bug_report"),
    featureRequests: sorted.filter((i) => i.kind === "feature_request"),
  };
}
