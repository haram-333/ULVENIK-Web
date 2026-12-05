import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  GoalAutoSourceKey,
  GoalCategoryKey,
  GoalHistoryEntry,
  GoalLinkedRecordRef,
  GoalMilestoneItem,
  GoalMode,
  GoalPriority,
  GoalRecord,
  GoalTargetRefType,
  NotificationTimingOption,
  ReminderRepeatRule,
} from "@/core/db/schema";
import { generateRecordId } from "@/core/sync/offline-engine";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";

export interface UpsertGoalInput {
  readonly id?: string;
  readonly dogId: string;
  readonly title: string;
  readonly description?: string | null;
  readonly category?: GoalCategoryKey;
  readonly customCategoryLabel?: string | null;
  readonly mode: GoalMode;
  readonly targetValue?: number | null;
  readonly currentValue?: number;
  readonly unit?: string | null;
  readonly milestones?: readonly GoalMilestoneItem[];
  readonly dueDateIso?: string | null;
  readonly priority?: GoalPriority | null;
  readonly linkedRefType?: GoalTargetRefType | null;
  readonly linkedRefId?: string | null;
  readonly linkedRefs?: readonly GoalLinkedRecordRef[];
  readonly autoSource?: GoalAutoSourceKey | null;
  readonly autoTrackQualifyingSessions?: boolean;
  readonly notes?: string | null;
  readonly reminderEnabled?: boolean;
  readonly reminderDueIso?: string | null;
  readonly reminderRepeatRule?: ReminderRepeatRule | null;
  readonly reminderLeadOption?: NotificationTimingOption | null;
}

export async function upsertGoalRecord(
  ctx: WriteMetadataContext,
  input: UpsertGoalInput,
): Promise<GoalRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.goals.get(input.id) : undefined;
  const nowIso = new Date().toISOString();

  const resolvedLinkedRefs: readonly GoalLinkedRecordRef[] =
    input.linkedRefs !== undefined
      ? input.linkedRefs
      : input.linkedRefType && input.linkedRefId
        ? [{ refType: input.linkedRefType, refId: input.linkedRefId }]
        : (existing?.linkedRefs ?? []);

  const firstRef = resolvedLinkedRefs[0] ?? null;

  const nextHistory: readonly GoalHistoryEntry[] = existing
    ? [
        ...(existing.history ?? []),
        {
          id: generateRecordId(),
          timestampIso: nowIso,
          label: "Goal Updated",
        },
      ]
    : [
        {
          id: generateRecordId(),
          timestampIso: nowIso,
          label: "Goal Created",
        },
        ...(input.reminderEnabled
          ? [
              {
                id: generateRecordId(),
                timestampIso: nowIso,
                label: "Reminder Added",
              },
            ]
          : []),
      ];

  const record: GoalRecord = existing
    ? {
        ...existing,
        dogId: input.dogId,
        title: input.title.trim(),
        description:
          input.description !== undefined
            ? input.description?.trim() || null
            : existing.description,
        category: input.category ?? existing.category ?? "training",
        customCategoryLabel:
          input.customCategoryLabel !== undefined
            ? input.customCategoryLabel?.trim() || null
            : existing.customCategoryLabel,
        mode: input.mode,
        targetValue:
          input.targetValue !== undefined ? input.targetValue : existing.targetValue,
        currentValue:
          input.currentValue !== undefined ? input.currentValue : existing.currentValue,
        unit: input.unit !== undefined ? input.unit : (existing.unit ?? "%"),
        milestones:
          input.milestones !== undefined ? input.milestones : existing.milestones,
        dueDateIso:
          input.dueDateIso !== undefined ? input.dueDateIso : (existing.dueDateIso ?? null),
        priority: input.priority !== undefined ? input.priority : (existing.priority ?? null),
        linkedRefType: firstRef?.refType ?? null,
        linkedRefId: firstRef?.refId ?? null,
        linkedRefs: resolvedLinkedRefs,
        autoSource:
          input.autoSource !== undefined ? input.autoSource : existing.autoSource,
        autoTrackQualifyingSessions:
          input.autoTrackQualifyingSessions !== undefined
            ? input.autoTrackQualifyingSessions
            : existing.autoTrackQualifyingSessions,
        notes: input.notes !== undefined ? input.notes?.trim() || null : existing.notes,
        reminderEnabled:
          input.reminderEnabled !== undefined
            ? input.reminderEnabled
            : existing.reminderEnabled,
        reminderDueIso:
          input.reminderDueIso !== undefined
            ? input.reminderDueIso
            : existing.reminderDueIso,
        reminderRepeatRule:
          input.reminderRepeatRule !== undefined
            ? input.reminderRepeatRule
            : existing.reminderRepeatRule,
        reminderLeadOption:
          input.reminderLeadOption !== undefined
            ? input.reminderLeadOption
            : existing.reminderLeadOption,
        history: nextHistory,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        dogId: input.dogId,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        category: input.category ?? "training",
        customCategoryLabel: input.customCategoryLabel?.trim() || null,
        mode: input.mode,
        targetValue: input.mode === "measurable" ? (input.targetValue ?? 100) : null,
        currentValue: input.currentValue ?? 0,
        unit: input.mode === "measurable" ? (input.unit ?? "%") : null,
        milestones: input.mode === "milestone" ? (input.milestones ?? []) : undefined,
        dueDateIso: input.dueDateIso ?? null,
        priority: input.priority ?? null,
        completedAtIso: null,
        pausedAtIso: null,
        linkedRefType: firstRef?.refType ?? null,
        linkedRefId: firstRef?.refId ?? null,
        linkedRefs: resolvedLinkedRefs,
        autoSource: input.autoSource ?? null,
        notes: input.notes?.trim() || null,
        reminderEnabled: Boolean(input.reminderEnabled),
        reminderDueIso: input.reminderDueIso ?? null,
        reminderRepeatRule: input.reminderRepeatRule ?? "none",
        reminderLeadOption: input.reminderLeadOption ?? "1_day_before",
        history: nextHistory,
        autoTrackQualifyingSessions: Boolean(input.autoTrackQualifyingSessions),
      };

  const saved = await commitLocalEntityMutation(
    db.goals,
    "goal",
    record,
    existing ? "update" : "create",
    2,
  );

  // If user enabled a reminder on the Goal with a due date, surface in Notifications inbox cleanly
  if (saved.reminderEnabled && (saved.reminderDueIso || saved.dueDateIso)) {
    const dueIso = saved.reminderDueIso ?? saved.dueDateIso!;
    const existingNotif = await db.notifications
      .where("ownerUserId")
      .equals(ctx.ownerUserId)
      .filter((n) => !n.isDeleted && n.linkedSourceId === saved.id)
      .first();
    if (!existingNotif) {
      await commitLocalEntityMutation(
        db.notifications,
        "notification",
        {
          ...createBaseFields(ctx, nowIso),
          dogId: saved.dogId,
          notificationType: "goal_reminder",
          title: `Goal Reminder: ${saved.title}`,
          body: "Scheduled reminder for your dog's goal.",
          scheduledAtIso: dueIso,
          linkedSourceId: saved.id,
          isRead: false,
        },
        "create",
        3,
      );
    }
  }

  return saved;
}

/**
 * Strictly handler-controlled progress update (`Update Goal Progress` sheet).
 * Training sessions & ratings never modify manual goals automatically.
 */
export async function updateGoalManualProgress(
  ctx: WriteMetadataContext,
  goalId: string,
  patch: {
    readonly currentValue?: number;
    readonly milestones?: readonly GoalMilestoneItem[];
  },
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.goals.get(goalId);
  if (!existing || existing.isDeleted) return;

  const updatedMilestones = patch.milestones ?? existing.milestones;
  const maxAllowed =
    existing.mode === "measurable" &&
    typeof existing.targetValue === "number" &&
    existing.targetValue > 0
      ? existing.targetValue
      : 100;

  const nextVal =
    patch.currentValue !== undefined
      ? Math.max(0, Math.min(maxAllowed, patch.currentValue))
      : existing.currentValue;

  const nowIso = new Date().toISOString();
  const isNowDone =
    existing.mode === "measurable"
      ? nextVal >= (existing.targetValue ?? 100)
      : Boolean(
          updatedMilestones &&
            updatedMilestones.length > 0 &&
            updatedMilestones.every((m) => m.completed),
        );

  const history: readonly GoalHistoryEntry[] = [
    ...(existing.history ?? []),
    {
      id: generateRecordId(),
      timestampIso: nowIso,
      label: isNowDone ? "Goal Completed" : "Progress Updated",
    },
  ];

  await commitLocalEntityMutation(
    db.goals,
    "goal",
    {
      ...existing,
      currentValue: nextVal,
      milestones: updatedMilestones,
      completedAtIso: isNowDone ? (existing.completedAtIso ?? nowIso) : null,
      history,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

export async function markGoalCompleted(
  ctx: WriteMetadataContext,
  goalId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.goals.get(goalId);
  if (!existing || existing.isDeleted) return;
  const nowIso = new Date().toISOString();

  await commitLocalEntityMutation(
    db.goals,
    "goal",
    {
      ...existing,
      completedAtIso: existing.completedAtIso ?? nowIso,
      pausedAtIso: null,
      history: [
        ...(existing.history ?? []),
        { id: generateRecordId(), timestampIso: nowIso, label: "Goal Completed" },
      ],
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

export async function reopenGoal(
  ctx: WriteMetadataContext,
  goalId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.goals.get(goalId);
  if (!existing || existing.isDeleted) return;
  const nowIso = new Date().toISOString();

  await commitLocalEntityMutation(
    db.goals,
    "goal",
    {
      ...existing,
      completedAtIso: null,
      pausedAtIso: null,
      history: [
        ...(existing.history ?? []),
        { id: generateRecordId(), timestampIso: nowIso, label: "Goal Reopened" },
      ],
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

export async function setGoalPaused(
  ctx: WriteMetadataContext,
  goalId: string,
  paused: boolean,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.goals.get(goalId);
  if (!existing || existing.isDeleted) return;
  const nowIso = new Date().toISOString();

  await commitLocalEntityMutation(
    db.goals,
    "goal",
    {
      ...existing,
      pausedAtIso: paused ? nowIso : null,
      history: [
        ...(existing.history ?? []),
        {
          id: generateRecordId(),
          timestampIso: nowIso,
          label: paused ? "Status Changed: Paused" : "Status Changed: Active",
        },
      ],
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

export async function updateGoalNotes(
  ctx: WriteMetadataContext,
  goalId: string,
  notes: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.goals.get(goalId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.goals,
    "goal",
    {
      ...existing,
      notes: notes.trim() || null,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

export async function archiveGoalRecord(
  ctx: WriteMetadataContext,
  goalId: string,
  archive: boolean,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.goals.get(goalId);
  if (!existing || existing.isDeleted) return;
  const nowIso = new Date().toISOString();

  await commitLocalEntityMutation(
    db.goals,
    "goal",
    {
      ...existing,
      isArchived: archive,
      history: [
        ...(existing.history ?? []),
        {
          id: generateRecordId(),
          timestampIso: nowIso,
          label: archive ? "Goal Archived" : "Goal Restored",
        },
      ],
      lastModifiedByDeviceId: ctx.deviceId,
    },
    archive ? "archive" : "restore",
    2,
  );
}

export async function softDeleteGoalRecord(
  ctx: WriteMetadataContext,
  goalId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.goals.get(goalId);
  if (!existing || existing.isDeleted) return;

  await commitLocalEntityMutation(
    db.goals,
    "goal",
    {
      ...existing,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "soft_delete",
    2,
  );
}
