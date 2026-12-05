import { useLiveQuery } from "dexie-react-hooks";
import { APP_BUILD_INFO } from "@/core/config/app-build";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  AccountRecord,
  AuditLogRecord,
  BugSeverityLevel,
  ClientErrorReportRecord,
  FeatureFlagAudience,
  FeatureFlagRecord,
  FeatureRequestWorkflowStatus,
  HelpArticleAdminRecord,
  RedeemCodeRecord,
  RedeemCodeTargetPack,
  ReleaseNoteAdminRecord,
  SupportSubmissionRecord,
} from "@/core/db/schema";
import {
  generateSafeRedeemCodeString,
  redactAccountForAdmin,
  validateRedeemCodeEligibility,
  type RedactedAdminUserSummary,
} from "@/core/domain/admin";
import type {
  EntitlementState,
  PackEntitlement,
  PlatformRole,
} from "@/core/permissions/rbac";
import { generateRecordId } from "@/core/sync/offline-engine";
import { commitLocalEntityMutation } from "@/core/sync/sync-engine";
import { ensureLocalAccountRecord } from "./account-repository";

/**
 * Append-only Audit Logger. Strictly never edits or deletes existing log entries
 * (Backend Architecture Part 7 & Master Plan Section M.7).
 */
export async function appendAdminAuditLog(params: {
  readonly responsibleAdminId: string;
  readonly actionType: string;
  readonly targetId: string;
  readonly metadataSummary: string;
  readonly beforeSnapshot?: string | null;
  readonly afterSnapshot?: string | null;
}): Promise<AuditLogRecord> {
  const db = getUlvenikDb();
  const entry: AuditLogRecord = {
    id: generateRecordId(),
    timestamp: new Date().toISOString(),
    responsibleAdminId: params.responsibleAdminId,
    actionType: params.actionType,
    targetId: params.targetId,
    metadataSummary: params.metadataSummary,
    beforeSnapshot: params.beforeSnapshot ?? null,
    afterSnapshot: params.afterSnapshot ?? null,
  };
  await db.auditLogs.put(entry);
  return entry;
}

export async function elevateLocalOperatorAdminAccess(params: {
  readonly accountId: string;
  readonly deviceId: string;
  readonly role?: PlatformRole;
}): Promise<AccountRecord> {
  const db = getUlvenikDb();
  const existing = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });
  const nextRole: PlatformRole = params.role ?? "administrator";
  const prevRole = existing.role;

  const updated = await commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      role: nextRole,
      entitlements: {
        ...existing.entitlements,
        role: nextRole,
      },
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );

  await appendAdminAuditLog({
    responsibleAdminId: updated.id,
    actionType: "admin.role_elevated",
    targetId: updated.id,
    metadataSummary: `Updated operator role from ${prevRole} to ${nextRole}.`,
    beforeSnapshot: JSON.stringify({ role: prevRole }),
    afterSnapshot: JSON.stringify({ role: nextRole }),
  });

  return updated;
}

export async function setAccountPlatformRole(params: {
  readonly actorAdminId: string;
  readonly targetAccountId: string;
  readonly deviceId: string;
  readonly nextRole: PlatformRole;
}): Promise<AccountRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.accounts.get(params.targetAccountId);
  if (!existing || existing.isDeleted) return null;

  const prevRole = existing.role;
  const updated = await commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      role: params.nextRole,
      entitlements: {
        ...existing.entitlements,
        role: params.nextRole,
      },
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );

  await appendAdminAuditLog({
    responsibleAdminId: params.actorAdminId,
    actionType: "user.role_updated",
    targetId: updated.id,
    metadataSummary: `Role changed from ${prevRole} to ${params.nextRole}.`,
    beforeSnapshot: JSON.stringify({ role: prevRole }),
    afterSnapshot: JSON.stringify({ role: params.nextRole }),
  });

  return updated;
}

export async function adminUpdateAccountEntitlements(params: {
  readonly actorAdminId: string;
  readonly targetAccountId: string;
  readonly deviceId: string;
  readonly activePacks: readonly PackEntitlement[];
  readonly subscriptionStatus: EntitlementState["subscriptionStatus"];
}): Promise<AccountRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.accounts.get(params.targetAccountId);
  if (!existing || existing.isDeleted) return null;

  const normalizedPacks = Array.from(
    new Set<PackEntitlement>(["core", ...params.activePacks]),
  );
  const before = {
    activePacks: existing.entitlements.activePacks,
    subscriptionStatus: existing.entitlements.subscriptionStatus,
  };
  const after = {
    activePacks: normalizedPacks,
    subscriptionStatus: params.subscriptionStatus,
  };

  const updated = await commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      entitlements: {
        ...existing.entitlements,
        activePacks: normalizedPacks,
        subscriptionStatus: params.subscriptionStatus,
      },
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );

  await appendAdminAuditLog({
    responsibleAdminId: params.actorAdminId,
    actionType: "entitlement.override",
    targetId: updated.id,
    metadataSummary: `Updated entitlements (${normalizedPacks.join(", ")}) / ${params.subscriptionStatus}.`,
    beforeSnapshot: JSON.stringify(before),
    afterSnapshot: JSON.stringify(after),
  });

  return updated;
}

export async function adminSetAccountSuspension(params: {
  readonly actorAdminId: string;
  readonly targetAccountId: string;
  readonly deviceId: string;
  readonly suspended: boolean;
  readonly reason?: string | null;
}): Promise<AccountRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.accounts.get(params.targetAccountId);
  if (!existing || existing.isDeleted) return null;

  const prevStatus = existing.accountStatus ?? "active";
  const nextStatus = params.suspended ? "suspended" : "active";

  const updated = await commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...existing,
      accountStatus: nextStatus,
      suspensionReason: params.suspended ? params.reason?.trim() || "Administrative hold" : null,
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );

  await appendAdminAuditLog({
    responsibleAdminId: params.actorAdminId,
    actionType: params.suspended ? "account.suspended" : "account.reactivated",
    targetId: updated.id,
    metadataSummary: params.suspended
      ? `Account suspended (${updated.suspensionReason}).`
      : "Account reactivated.",
    beforeSnapshot: JSON.stringify({ accountStatus: prevStatus }),
    afterSnapshot: JSON.stringify({
      accountStatus: nextStatus,
      reason: updated.suspensionReason ?? null,
    }),
  });

  return updated;
}

export async function createAdminRedeemCode(params: {
  readonly actorAdminId: string;
  readonly pack: RedeemCodeTargetPack;
  readonly maxRedemptions: number;
  readonly expiresAtIso?: string | null;
  readonly customCode?: string | null;
  readonly notes?: string | null;
}): Promise<RedeemCodeRecord> {
  const db = getUlvenikDb();
  const rawCode = (params.customCode ?? "").trim().toUpperCase();
  const code = rawCode || generateSafeRedeemCodeString("ULV");
  const duplicate = await db.redeemCodes.where("code").equals(code).first();
  if (duplicate) {
    throw new Error(`Redeem code "${code}" already exists.`);
  }

  const record: RedeemCodeRecord = {
    id: generateRecordId(),
    code,
    pack: params.pack,
    maxRedemptions: Math.max(1, Math.floor(params.maxRedemptions || 1)),
    redemptionCount: 0,
    isActive: true,
    createdAtIso: new Date().toISOString(),
    expiresAtIso: params.expiresAtIso?.trim() || null,
    createdByAdminId: params.actorAdminId,
    notes: params.notes?.trim() || null,
  };

  await db.redeemCodes.put(record);
  await appendAdminAuditLog({
    responsibleAdminId: params.actorAdminId,
    actionType: "redeem_code.created",
    targetId: record.code,
    metadataSummary: `Created code ${record.code} for ${record.pack} (max ${record.maxRedemptions}).`,
    afterSnapshot: JSON.stringify({ pack: record.pack, maxRedemptions: record.maxRedemptions }),
  });
  return record;
}

export async function toggleAdminRedeemCodeActive(params: {
  readonly actorAdminId: string;
  readonly codeId: string;
  readonly isActive: boolean;
}): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.redeemCodes.get(params.codeId);
  if (!existing) return;
  await db.redeemCodes.update(existing.id, { isActive: params.isActive });
  await appendAdminAuditLog({
    responsibleAdminId: params.actorAdminId,
    actionType: params.isActive ? "redeem_code.enabled" : "redeem_code.disabled",
    targetId: existing.code,
    metadataSummary: `Code ${existing.code} set to ${params.isActive ? "active" : "inactive"}.`,
    beforeSnapshot: JSON.stringify({ isActive: existing.isActive }),
    afterSnapshot: JSON.stringify({ isActive: params.isActive }),
  });
}

export async function redeemCodeForAccount(params: {
  readonly accountId: string;
  readonly deviceId: string;
  readonly codeInput: string;
}): Promise<
  | { readonly ok: true; readonly grantedPacks: readonly PackEntitlement[]; readonly code: string }
  | { readonly ok: false; readonly error: string }
> {
  const normalized = params.codeInput.trim().toUpperCase();
  if (!normalized) {
    return { ok: false, error: "Enter a redeem code." };
  }

  const db = getUlvenikDb();
  const account = await ensureLocalAccountRecord({
    accountId: params.accountId,
    deviceId: params.deviceId,
  });
  const codeRecord = await db.redeemCodes.where("code").equals(normalized).first();
  const check = validateRedeemCodeEligibility(codeRecord, account);
  if (!check.ok) {
    return check;
  }

  const mergedPacks = Array.from(
    new Set<PackEntitlement>([
      "core",
      ...account.entitlements.activePacks,
      ...check.packsToGrant,
    ]),
  );

  await commitLocalEntityMutation(
    db.accounts,
    "account",
    {
      ...account,
      redeemedCodes: [...(account.redeemedCodes ?? []), codeRecord!.code],
      entitlements: {
        ...account.entitlements,
        activePacks: mergedPacks,
        purchasePlatform: "redeem_code",
        subscriptionStatus: "active",
      },
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    1,
  );

  await db.redeemCodes.update(codeRecord!.id, {
    redemptionCount: codeRecord!.redemptionCount + 1,
  });

  await appendAdminAuditLog({
    responsibleAdminId: account.id,
    actionType: "redeem_code.redeemed",
    targetId: codeRecord!.code,
    metadataSummary: `Account ${account.id} redeemed code ${codeRecord!.code} (${check.packsToGrant.join(", ")}).`,
    afterSnapshot: JSON.stringify({ packs: mergedPacks }),
  });

  return { ok: true, grantedPacks: check.packsToGrant, code: codeRecord!.code };
}

export async function adminTriageSupportSubmission(params: {
  readonly actorAdminId: string;
  readonly submissionId: string;
  readonly deviceId: string;
  readonly status?: SupportSubmissionRecord["status"];
  readonly severity?: BugSeverityLevel | null;
  readonly featureStatus?: FeatureRequestWorkflowStatus | null;
  readonly adminResponseNote?: string | null;
}): Promise<SupportSubmissionRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.supportSubmissions.get(params.submissionId);
  if (!existing || existing.isDeleted) return null;

  const before = {
    status: existing.status,
    severity: existing.severity ?? null,
    featureStatus: existing.featureStatus ?? null,
  };
  const nextStatus = params.status ?? existing.status;
  const nextSeverity =
    params.severity !== undefined ? params.severity : existing.severity ?? null;
  const nextFeatureStatus =
    params.featureStatus !== undefined
      ? params.featureStatus
      : existing.featureStatus ?? null;

  const updated = await commitLocalEntityMutation(
    db.supportSubmissions,
    "support_submission",
    {
      ...existing,
      status: nextStatus,
      severity: nextSeverity,
      featureStatus: nextFeatureStatus,
      adminResponseNote:
        params.adminResponseNote !== undefined
          ? params.adminResponseNote?.trim() || null
          : existing.adminResponseNote ?? null,
      updatedByAdminId: params.actorAdminId,
      triagedAtIso: new Date().toISOString(),
      lastModifiedByDeviceId: params.deviceId,
    },
    "update",
    2,
  );

  await appendAdminAuditLog({
    responsibleAdminId: params.actorAdminId,
    actionType: `triage.${existing.kind}`,
    targetId: existing.id,
    metadataSummary: `Triaged "${existing.title}" (${nextStatus}${nextSeverity ? ` · ${nextSeverity}` : ""}${nextFeatureStatus ? ` · ${nextFeatureStatus}` : ""}).`,
    beforeSnapshot: JSON.stringify(before),
    afterSnapshot: JSON.stringify({
      status: nextStatus,
      severity: nextSeverity,
      featureStatus: nextFeatureStatus,
    }),
  });

  return updated;
}

export async function upsertAdminFeatureFlag(params: {
  readonly actorAdminId: string;
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly enabled: boolean;
  readonly rolloutPercent: number;
  readonly audience: FeatureFlagAudience;
}): Promise<FeatureFlagRecord> {
  const db = getUlvenikDb();
  const cleanKey = params.key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, "_");
  if (!cleanKey) throw new Error("Flag key is required.");
  if (!params.name.trim()) throw new Error("Flag name is required.");

  const existing = await db.featureFlags.get(cleanKey);
  const clampedPercent = Math.max(0, Math.min(100, Math.round(params.rolloutPercent)));

  const record: FeatureFlagRecord = {
    key: cleanKey,
    name: params.name.trim(),
    description: params.description.trim(),
    enabled: params.enabled,
    rolloutPercent: clampedPercent,
    audience: params.audience,
    updatedAtIso: new Date().toISOString(),
    updatedByAdminId: params.actorAdminId,
  };

  await db.featureFlags.put(record);
  await appendAdminAuditLog({
    responsibleAdminId: params.actorAdminId,
    actionType: "feature_flag.updated",
    targetId: record.key,
    metadataSummary: `Flag "${record.key}" set to ${record.enabled ? "ON" : "OFF"} (${record.rolloutPercent}% · ${record.audience}).`,
    beforeSnapshot: existing
      ? JSON.stringify({
          enabled: existing.enabled,
          rolloutPercent: existing.rolloutPercent,
          audience: existing.audience,
        })
      : null,
    afterSnapshot: JSON.stringify({
      enabled: record.enabled,
      rolloutPercent: record.rolloutPercent,
      audience: record.audience,
    }),
  });
  return record;
}

export async function publishAdminReleaseNote(params: {
  readonly actorAdminId: string;
  readonly id?: string;
  readonly version: string;
  readonly buildNumber: string;
  readonly releaseDateIso: string;
  readonly summary: string;
  readonly added: readonly string[];
  readonly improved: readonly string[];
  readonly fixed: readonly string[];
  readonly isPublished: boolean;
}): Promise<ReleaseNoteAdminRecord> {
  const db = getUlvenikDb();
  if (!params.version.trim()) throw new Error("Version is required.");
  if (!params.summary.trim()) throw new Error("Summary is required.");

  const record: ReleaseNoteAdminRecord = {
    id: params.id ?? generateRecordId(),
    version: params.version.trim(),
    buildNumber: params.buildNumber.trim() || APP_BUILD_INFO.buildNumber,
    releaseDateIso: params.releaseDateIso || new Date().toISOString().slice(0, 10),
    summary: params.summary.trim(),
    added: params.added.map((s) => s.trim()).filter(Boolean),
    improved: params.improved.map((s) => s.trim()).filter(Boolean),
    fixed: params.fixed.map((s) => s.trim()).filter(Boolean),
    isPublished: params.isPublished,
    publishedAtIso: new Date().toISOString(),
    authorAdminId: params.actorAdminId,
  };

  await db.adminReleaseNotes.put(record);
  await appendAdminAuditLog({
    responsibleAdminId: params.actorAdminId,
    actionType: "release_note.saved",
    targetId: record.version,
    metadataSummary: `${record.isPublished ? "Published" : "Saved draft"} release notes v${record.version}.`,
    afterSnapshot: JSON.stringify({ isPublished: record.isPublished, version: record.version }),
  });
  return record;
}

export async function publishAdminHelpArticle(params: {
  readonly actorAdminId: string;
  readonly id?: string;
  readonly category: string;
  readonly title: string;
  readonly summary: string;
  readonly steps: readonly string[];
  readonly isPublished: boolean;
}): Promise<HelpArticleAdminRecord> {
  const db = getUlvenikDb();
  if (!params.title.trim()) throw new Error("Article title is required.");
  if (!params.summary.trim()) throw new Error("Article summary is required.");

  const record: HelpArticleAdminRecord = {
    id: params.id ?? generateRecordId(),
    category: params.category.trim() || "General",
    title: params.title.trim(),
    summary: params.summary.trim(),
    steps: params.steps.map((s) => s.trim()).filter(Boolean),
    isPublished: params.isPublished,
    updatedAtIso: new Date().toISOString(),
    authorAdminId: params.actorAdminId,
  };

  await db.adminHelpArticles.put(record);
  await appendAdminAuditLog({
    responsibleAdminId: params.actorAdminId,
    actionType: "help_article.saved",
    targetId: record.id,
    metadataSummary: `${record.isPublished ? "Published" : "Drafted"} help article "${record.title}".`,
    afterSnapshot: JSON.stringify({ isPublished: record.isPublished, title: record.title }),
  });
  return record;
}

export async function captureClientErrorReport(params: {
  readonly errorIdentifier: string;
  readonly fingerprint: string;
  readonly message: string;
  readonly stackTrace?: string | null;
  readonly syncStatusSnapshot?: string;
}): Promise<ClientErrorReportRecord> {
  const db = getUlvenikDb();
  const osBrowser =
    typeof navigator !== "undefined"
      ? `${navigator.platform || "Web"} · ${navigator.userAgent.slice(0, 64)}`
      : "Server Runtime";

  const report: ClientErrorReportRecord = {
    id: generateRecordId(),
    errorIdentifier: params.errorIdentifier.trim() || "ERR_RUNTIME",
    fingerprint: params.fingerprint.trim() || params.errorIdentifier,
    message: params.message.trim(),
    stackTrace: params.stackTrace?.trim() || null,
    appVersion: `${APP_BUILD_INFO.version} (${APP_BUILD_INFO.buildNumber})`,
    osBrowser,
    syncStatusSnapshot: params.syncStatusSnapshot ?? "local_indexeddb",
    occurredAtIso: new Date().toISOString(),
    resolved: false,
  };
  await db.clientErrorReports.put(report);
  return report;
}

export async function setErrorGroupResolved(params: {
  readonly actorAdminId: string;
  readonly fingerprint: string;
  readonly resolved: boolean;
}): Promise<void> {
  const db = getUlvenikDb();
  const items = await db.clientErrorReports
    .where("fingerprint")
    .equals(params.fingerprint)
    .toArray();

  for (const item of items) {
    await db.clientErrorReports.update(item.id, { resolved: params.resolved });
  }

  await appendAdminAuditLog({
    responsibleAdminId: params.actorAdminId,
    actionType: "monitoring.error_status_changed",
    targetId: params.fingerprint,
    metadataSummary: `Marked ${items.length} error occurrence(s) as ${params.resolved ? "resolved" : "open"}.`,
    afterSnapshot: JSON.stringify({ resolved: params.resolved, count: items.length }),
  });
}

export async function retryQueuedOutboxOpsAdmin(params: {
  readonly actorAdminId: string;
}): Promise<number> {
  const db = getUlvenikDb();
  const queued = await db.syncOutbox
    .filter((op) => op.syncStatus !== "synced")
    .toArray();
  const nowMs = Date.now();

  for (const op of queued) {
    await db.syncOutbox.update(op.operationId, {
      syncStatus: "waiting_to_sync",
      nextRetryAtMs: nowMs,
    });
  }

  await appendAdminAuditLog({
    responsibleAdminId: params.actorAdminId,
    actionType: "monitoring.sync_retry_triggered",
    targetId: "syncOutbox",
    metadataSummary: `Scheduled immediate retry across ${queued.length} queued sync operation(s).`,
  });

  return queued.length;
}

export interface AdminTelemetrySnapshot {
  readonly accountsCount: number;
  readonly suspendedCount: number;
  readonly betaTestersCount: number;
  readonly sportPackUsers: number;
  readonly trainerPackUsers: number;
  readonly dogsCount: number;
  readonly sessionsCount: number;
  readonly mediaCount: number;
  readonly mediaBytes: number;
  readonly outboxPending: number;
  readonly outboxFailedOrRetry: number;
  readonly openSupportCount: number;
  readonly openBugCount: number;
  readonly criticalBugCount: number;
  readonly featureRequestsCount: number;
  readonly activeFlagsCount: number;
  readonly unresolvedErrorCount: number;
  readonly auditLogsCount: number;
}

export function useAdminTelemetrySnapshot(): AdminTelemetrySnapshot | undefined {
  return useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [
      accounts,
      dogsCount,
      sessionsCount,
      mediaCount,
      blobs,
      outbox,
      submissions,
      flags,
      errors,
      auditLogsCount,
    ] = await Promise.all([
      db.accounts.filter((a) => !a.isDeleted).toArray(),
      db.dogs.filter((d) => !d.isDeleted).count(),
      db.sessions.filter((s) => !s.isDeleted && !s.isDraft).count(),
      db.mediaItems.filter((m) => !m.isDeleted).count(),
      db.mediaBlobs.toArray(),
      db.syncOutbox.toArray(),
      db.supportSubmissions.filter((s) => !s.isDeleted).toArray(),
      db.featureFlags.toArray(),
      db.clientErrorReports.toArray(),
      db.auditLogs.count(),
    ]);

    let mediaBytes = 0;
    for (const b of blobs) {
      mediaBytes += b.blob?.size ?? 0;
    }

    const activeBugs = submissions.filter(
      (s) => s.kind === "bug_report" && s.status !== "resolved",
    );

    return {
      accountsCount: accounts.length,
      suspendedCount: accounts.filter((a) => a.accountStatus === "suspended").length,
      betaTestersCount: accounts.filter((a) => a.role === "beta_tester").length,
      sportPackUsers: accounts.filter((a) =>
        a.entitlements.activePacks.includes("sport_pack"),
      ).length,
      trainerPackUsers: accounts.filter((a) =>
        a.entitlements.activePacks.includes("trainer_pack"),
      ).length,
      dogsCount,
      sessionsCount,
      mediaCount,
      mediaBytes,
      outboxPending: outbox.filter((o) => o.syncStatus !== "synced").length,
      outboxFailedOrRetry: outbox.filter(
        (o) => o.syncStatus === "failed" || o.syncStatus === "retry_pending",
      ).length,
      openSupportCount: submissions.filter(
        (s) => s.kind === "contact_support" && s.status !== "resolved",
      ).length,
      openBugCount: activeBugs.length,
      criticalBugCount: activeBugs.filter((b) => b.severity === "critical").length,
      featureRequestsCount: submissions.filter((s) => s.kind === "feature_request").length,
      activeFlagsCount: flags.filter((f) => f.enabled).length,
      unresolvedErrorCount: errors.filter((e) => !e.resolved).length,
      auditLogsCount,
    };
  }, []);
}

export function useAdminRedactedUsers(): readonly RedactedAdminUserSummary[] | undefined {
  return useLiveQuery(async () => {
    const db = getUlvenikDb();
    const accounts = await db.accounts.filter((a) => !a.isDeleted).toArray();
    return accounts
      .map(redactAccountForAdmin)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, []);
}
