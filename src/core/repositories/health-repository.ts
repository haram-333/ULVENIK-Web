import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  HealthCategory,
  HealthDoseLogEntry,
  HealthRecord,
  HealthRecordDetails,
  HealthReminderRecord,
  NotificationTimingOption,
  ReminderRepeatRule,
  ReproductiveArea,
  WeightUnit,
} from "@/core/db/schema";
import { syncMediaLinksForHealth } from "@/core/repositories/media-repository";
import { generateRecordId } from "@/core/sync/offline-engine";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";

export function getDogHealthWeightUnit(
  dogId: string,
  fallback: WeightUnit = "kg",
): WeightUnit {
  if (typeof window === "undefined") return fallback;
  const val = window.localStorage.getItem(`ulvenik_health_wunit_${dogId}`);
  return val === "lb" || val === "kg" ? val : fallback;
}

export function setDogHealthWeightUnit(dogId: string, unit: WeightUnit): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(`ulvenik_health_wunit_${dogId}`, unit);
}

export interface UpsertHealthRecordInput {
  readonly id?: string;
  readonly dogId: string;
  readonly category: HealthCategory;
  readonly originalDate: string;
  readonly title: string;
  readonly notes?: string | null;
  readonly numericValue?: number | null;
  readonly unit?: string | null;
  readonly bodyConditionScore?: number | null;
  readonly prescribedBy?: string | null;
  readonly administrationMethod?: string | null;
  readonly isActiveTreatment?: boolean | null;
  readonly reproductiveArea?: ReproductiveArea | null;
  readonly mediaIds?: readonly string[];
  readonly details?: HealthRecordDetails;
  readonly createOrSyncReminder?: {
    readonly enabled: boolean;
    readonly dueAtIso: string;
    readonly repeatRule?: ReminderRepeatRule;
    readonly customIntervalDays?: number | null;
    readonly notificationTiming?: NotificationTimingOption;
  };
}

export async function upsertHealthRecord(
  ctx: WriteMetadataContext,
  input: UpsertHealthRecordInput,
): Promise<HealthRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.healthRecords.get(input.id) : undefined;
  const recordId = existing?.id ?? generateRecordId();
  const nowIso = new Date().toISOString();
  const mediaIds = [...(input.mediaIds ?? existing?.mediaIds ?? [])];

  // Supplements strictly NEVER carry Prescribed By or Administration Method (`v6 p. 12`)
  const isMedicationOrParasite =
    input.category === "medication" || input.category === "parasite_prevention";

  const record: HealthRecord = existing
    ? {
        ...existing,
        category: input.category,
        originalDate: input.originalDate,
        title: input.title.trim(),
        notes: input.notes?.trim() || null,
        numericValue: input.numericValue ?? null,
        unit: input.unit ?? null,
        bodyConditionScore: input.bodyConditionScore ?? null,
        prescribedBy:
          input.category === "medication" ? input.prescribedBy?.trim() || null : null,
        administrationMethod: isMedicationOrParasite
          ? input.administrationMethod?.trim() || null
          : null,
        isActiveTreatment:
          input.isActiveTreatment !== undefined
            ? input.isActiveTreatment
            : existing.isActiveTreatment,
        reproductiveArea: input.reproductiveArea ?? existing.reproductiveArea ?? null,
        mediaIds,
        details: {
          ...existing.details,
          ...input.details,
          doseLogs: input.details?.doseLogs ?? existing.details?.doseLogs,
        },
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso, recordId),
        dogId: input.dogId,
        category: input.category,
        originalDate: input.originalDate,
        title: input.title.trim(),
        notes: input.notes?.trim() || null,
        numericValue: input.numericValue ?? null,
        unit: input.unit ?? null,
        bodyConditionScore: input.bodyConditionScore ?? null,
        prescribedBy:
          input.category === "medication" ? input.prescribedBy?.trim() || null : null,
        administrationMethod: isMedicationOrParasite
          ? input.administrationMethod?.trim() || null
          : null,
        isActiveTreatment: input.isActiveTreatment ?? null,
        reproductiveArea: input.reproductiveArea ?? null,
        mediaIds,
        details: input.details,
      };

  const saved = await commitLocalEntityMutation(
    db.healthRecords,
    "health_record",
    record,
    existing ? "update" : "create",
    2,
  );

  await syncMediaLinksForHealth(ctx, input.dogId, saved.id, mediaIds);

  // Sync linked reminder cleanly (avoid duplicating when editing existing record; `v6 pp. 13, 19`)
  if (input.createOrSyncReminder?.enabled && input.createOrSyncReminder.dueAtIso) {
    const existingLinked = await db.healthReminders
      .where("dogId")
      .equals(input.dogId)
      .filter(
        (r) =>
          !r.isDeleted &&
          r.linkedHealthRecordId === saved.id &&
          r.actionStatus === "pending",
      )
      .first();

    await upsertHealthReminder(ctx, {
      id: existingLinked?.id,
      dogId: input.dogId,
      title: saved.title,
      category: saved.category,
      linkedHealthRecordId: saved.id,
      dueAtIso: input.createOrSyncReminder.dueAtIso,
      repeatRule: input.createOrSyncReminder.repeatRule ?? "none",
      customIntervalDays: input.createOrSyncReminder.customIntervalDays ?? null,
      notificationsEnabled: true,
      notificationTiming: input.createOrSyncReminder.notificationTiming ?? "1_day_before",
    });
  }

  return saved;
}

export async function logMedicationDose(
  ctx: WriteMetadataContext,
  healthRecordId: string,
  status: "given" | "skipped",
  notes?: string | null,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.healthRecords.get(healthRecordId);
  if (!existing || existing.isDeleted) return;

  const entry: HealthDoseLogEntry = {
    id: generateRecordId(),
    loggedAtIso: new Date().toISOString(),
    status,
    notes: notes?.trim() || null,
  };
  const nextLogs = [entry, ...(existing.details?.doseLogs ?? [])];

  await commitLocalEntityMutation(
    db.healthRecords,
    "health_record",
    {
      ...existing,
      details: {
        ...existing.details,
        doseLogs: nextLogs,
      },
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

export async function updateMedicationDoseLog(
  ctx: WriteMetadataContext,
  healthRecordId: string,
  doseLogId: string,
  patch: {
    readonly status?: "given" | "skipped";
    readonly loggedAtIso?: string;
    readonly notes?: string | null;
  },
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.healthRecords.get(healthRecordId);
  if (!existing || existing.isDeleted) return;

  const currentLogs = existing.details?.doseLogs ?? [];
  const nextLogs = currentLogs
    .map((entry) =>
      entry.id === doseLogId
        ? {
            ...entry,
            status: patch.status ?? entry.status,
            loggedAtIso: patch.loggedAtIso ?? entry.loggedAtIso,
            notes: patch.notes !== undefined ? patch.notes?.trim() || null : entry.notes,
          }
        : entry,
    )
    .sort((a, b) => b.loggedAtIso.localeCompare(a.loggedAtIso));

  await commitLocalEntityMutation(
    db.healthRecords,
    "health_record",
    {
      ...existing,
      details: {
        ...existing.details,
        doseLogs: nextLogs,
      },
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

export async function deleteMedicationDoseLog(
  ctx: WriteMetadataContext,
  healthRecordId: string,
  doseLogId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.healthRecords.get(healthRecordId);
  if (!existing || existing.isDeleted) return;

  const nextLogs = (existing.details?.doseLogs ?? []).filter(
    (entry) => entry.id !== doseLogId,
  );

  await commitLocalEntityMutation(
    db.healthRecords,
    "health_record",
    {
      ...existing,
      details: {
        ...existing.details,
        doseLogs: nextLogs,
      },
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

/**
 * Marks a Medication or Supplement course completed/discontinued and stops any pending
 * linked future reminders cleanly (`Health Frontend Review v6 pp. 12, 19`).
 */
export async function completeHealthTreatmentCourse(
  ctx: WriteMetadataContext,
  healthRecordId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.healthRecords.get(healthRecordId);
  if (!existing || existing.isDeleted) return;
  const nowIso = new Date().toISOString();

  await commitLocalEntityMutation(
    db.healthRecords,
    "health_record",
    {
      ...existing,
      isActiveTreatment: false,
      details: {
        ...existing.details,
        endDateIso: existing.details?.endDateIso || nowIso.slice(0, 10),
      },
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );

  const linkedPending = await db.healthReminders
    .where("dogId")
    .equals(existing.dogId)
    .filter(
      (r) =>
        !r.isDeleted &&
        r.linkedHealthRecordId === existing.id &&
        r.actionStatus === "pending",
    )
    .toArray();

  for (const rem of linkedPending) {
    await commitLocalEntityMutation(
      db.healthReminders,
      "health_reminder",
      {
        ...rem,
        actionStatus: "completed",
        completedAtIso: nowIso,
        lastModifiedByDeviceId: ctx.deviceId,
      },
      "update",
      1,
    );
  }
}

export async function archiveHealthRecord(
  ctx: WriteMetadataContext,
  healthRecordId: string,
  archive: boolean,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.healthRecords.get(healthRecordId);
  if (!existing || existing.isDeleted) return;

  await commitLocalEntityMutation(
    db.healthRecords,
    "health_record",
    {
      ...existing,
      isArchived: archive,
      archivedAtIso: archive ? new Date().toISOString() : null,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    archive ? "archive" : "restore",
    2,
  );
}

export async function softDeleteHealthRecord(
  ctx: WriteMetadataContext,
  healthRecordId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.healthRecords.get(healthRecordId);
  if (!existing || existing.isDeleted) return;
  const nowIso = new Date().toISOString();

  await syncMediaLinksForHealth(ctx, existing.dogId, existing.id, []);

  await commitLocalEntityMutation(
    db.healthRecords,
    "health_record",
    {
      ...existing,
      isDeleted: true,
      deletedAt: nowIso,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "soft_delete",
    2,
  );
}

export interface UpsertHealthReminderInput {
  readonly id?: string;
  readonly dogId: string;
  readonly title: string;
  readonly category: HealthCategory | "titre_test" | "custom";
  readonly linkedHealthRecordId?: string | null;
  readonly dueAtIso: string;
  readonly repeatRule?: ReminderRepeatRule;
  readonly customIntervalDays?: number | null;
  readonly notes?: string | null;
  readonly notificationsEnabled?: boolean;
  readonly notificationTiming?: NotificationTimingOption;
  readonly customLeadMinutes?: number | null;
}

export async function upsertHealthReminder(
  ctx: WriteMetadataContext,
  input: UpsertHealthReminderInput,
): Promise<HealthReminderRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.healthReminders.get(input.id) : undefined;
  const nowIso = new Date().toISOString();

  const record: HealthReminderRecord = existing
    ? {
        ...existing,
        title: input.title.trim(),
        category: input.category,
        linkedHealthRecordId:
          input.linkedHealthRecordId !== undefined
            ? input.linkedHealthRecordId
            : existing.linkedHealthRecordId,
        dueAtIso: input.dueAtIso,
        repeatRule: input.repeatRule ?? existing.repeatRule,
        customIntervalDays: input.customIntervalDays ?? existing.customIntervalDays,
        notes: input.notes !== undefined ? input.notes?.trim() || null : existing.notes,
        notificationsEnabled:
          input.notificationsEnabled !== undefined
            ? input.notificationsEnabled
            : existing.notificationsEnabled,
        notificationTiming:
          input.notificationTiming ?? existing.notificationTiming ?? "at_time",
        customLeadMinutes:
          input.customLeadMinutes !== undefined
            ? input.customLeadMinutes
            : existing.customLeadMinutes,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        dogId: input.dogId,
        title: input.title.trim(),
        category: input.category,
        linkedHealthRecordId: input.linkedHealthRecordId ?? null,
        dueAtIso: input.dueAtIso,
        repeatRule: input.repeatRule ?? "none",
        customIntervalDays: input.customIntervalDays ?? null,
        actionStatus: "pending",
        notes: input.notes?.trim() || null,
        notificationsEnabled: Boolean(input.notificationsEnabled),
        notificationTiming: input.notificationTiming ?? "at_time",
        customLeadMinutes: input.customLeadMinutes ?? null,
        completedAtIso: null,
      };

  return commitLocalEntityMutation(
    db.healthReminders,
    "health_reminder",
    record,
    existing ? "update" : "create",
    1,
  );
}

function advanceReminderIso(
  dueAtIso: string,
  repeatRule: ReminderRepeatRule,
  customIntervalDays?: number | null,
): string {
  const dt = new Date(dueAtIso);
  const base = Number.isNaN(dt.getTime()) ? new Date() : dt;
  if (repeatRule === "daily") {
    base.setUTCDate(base.getUTCDate() + 1);
  } else if (repeatRule === "weekly") {
    base.setUTCDate(base.getUTCDate() + 7);
  } else if (repeatRule === "monthly") {
    base.setUTCMonth(base.getUTCMonth() + 1);
  } else if (repeatRule === "custom") {
    const days = Math.max(1, customIntervalDays ?? 7);
    base.setUTCDate(base.getUTCDate() + days);
  }
  return base.toISOString();
}

/**
 * Completes a health reminder; for repeating reminders, records a completed occurrence
 * AND schedules the next future due occurrence (`v6 pp. 6, 19`).
 */
export async function completeHealthReminderWithRecurrence(
  ctx: WriteMetadataContext,
  reminderId: string,
  outcome: "completed" | "skipped" = "completed",
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.healthReminders.get(reminderId);
  if (!existing || existing.isDeleted) return;
  const nowIso = new Date().toISOString();

  await commitLocalEntityMutation(
    db.healthReminders,
    "health_reminder",
    {
      ...existing,
      actionStatus: outcome,
      completedAtIso: nowIso,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    1,
  );

  // If medication reminder, also record dose history entry cleanly (`v6 p. 6`)
  if (
    existing.linkedHealthRecordId &&
    existing.category === "medication" &&
    (outcome === "completed" || outcome === "skipped")
  ) {
    await logMedicationDose(
      ctx,
      existing.linkedHealthRecordId,
      outcome === "completed" ? "given" : "skipped",
    );
  }

  // Advance recurring series cleanly
  if (existing.repeatRule !== "none") {
    const nextIso = advanceReminderIso(
      existing.dueAtIso,
      existing.repeatRule,
      existing.customIntervalDays,
    );
    const nextRec: HealthReminderRecord = {
      ...createBaseFields(ctx, nowIso),
      dogId: existing.dogId,
      title: existing.title,
      category: existing.category,
      linkedHealthRecordId: existing.linkedHealthRecordId ?? null,
      dueAtIso: nextIso,
      repeatRule: existing.repeatRule,
      customIntervalDays: existing.customIntervalDays ?? null,
      actionStatus: "pending",
      notes: existing.notes ?? null,
      notificationsEnabled: existing.notificationsEnabled,
      notificationTiming: existing.notificationTiming,
      customLeadMinutes: existing.customLeadMinutes,
      completedAtIso: null,
    };
    await commitLocalEntityMutation(
      db.healthReminders,
      "health_reminder",
      nextRec,
      "create",
      1,
    );
  }
}

export async function softDeleteHealthReminder(
  ctx: WriteMetadataContext,
  reminderId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.healthReminders.get(reminderId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.healthReminders,
    "health_reminder",
    {
      ...existing,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "soft_delete",
    1,
  );
}
