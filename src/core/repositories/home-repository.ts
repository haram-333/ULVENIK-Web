import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  HealthReminderRecord,
  HomeWidgetRecord,
  HomeWidgetSize,
  HomeWidgetType,
  SessionRecord,
} from "@/core/db/schema";
import { generateRecordId } from "@/core/sync/offline-engine";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";

export type ScheduleEntryKind = "training" | "sc" | "custom_reminder";

export interface CreateScheduleInput {
  readonly kind: ScheduleEntryKind;
  readonly dogId: string;
  readonly title: string;
  readonly scheduledAtIso: string;
}

export async function addToSchedule(
  ctx: WriteMetadataContext,
  input: CreateScheduleInput,
): Promise<void> {
  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();

  if (input.kind === "custom_reminder") {
    const reminder: HealthReminderRecord = {
      ...createBaseFields(ctx, nowIso),
      dogId: input.dogId,
      title: input.title.trim(),
      category: "custom",
      dueAtIso: input.scheduledAtIso,
      repeatRule: "none",
      actionStatus: "pending",
    };
    await commitLocalEntityMutation(
      db.healthReminders,
      "health_reminder",
      reminder,
      "create",
      1,
    );
    return;
  }

  const session: SessionRecord = {
    ...createBaseFields(ctx, nowIso),
    dogId: input.dogId,
    category: input.kind === "sc" ? "sc" : "training",
    title: input.title.trim(),
    originalDate: input.scheduledAtIso,
    durationSeconds: 0,
    timerUsed: false,
    trainingItems: [],
    scItems: [],
    sportItems: [],
    rewardIds: [],
    equipmentIds: [],
    mediaIds: [],
    isDraft: false,
    isScheduled: true,
    scheduledAtIso: input.scheduledAtIso,
    scheduledStatus: "planned",
  };

  await commitLocalEntityMutation(db.sessions, "session", session, "create", 1);
}

export async function updateReminderActionStatus(
  ctx: WriteMetadataContext,
  reminderId: string,
  actionStatus: "pending" | "completed" | "skipped" | "dismissed",
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.healthReminders.get(reminderId);
  if (!existing || existing.isDeleted) return;

  await commitLocalEntityMutation(
    db.healthReminders,
    "health_reminder",
    {
      ...existing,
      actionStatus,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    1,
  );
}

export async function completeScheduledSession(
  ctx: WriteMetadataContext,
  sessionId: string,
  durationMinutes = 15,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.sessions.get(sessionId);
  if (!existing || existing.isDeleted) return;

  await commitLocalEntityMutation(
    db.sessions,
    "session",
    {
      ...existing,
      scheduledStatus: "completed",
      isScheduled: false,
      isDraft: false,
      durationSeconds:
        existing.durationSeconds > 0
          ? existing.durationSeconds
          : Math.max(0, Math.round(durationMinutes * 60)),
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    1,
  );
}

export async function cancelScheduledSession(
  ctx: WriteMetadataContext,
  sessionId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.sessions.get(sessionId);
  if (!existing || existing.isDeleted) return;

  await commitLocalEntityMutation(
    db.sessions,
    "session",
    {
      ...existing,
      scheduledStatus: "cancelled",
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    1,
  );
}

export async function saveHomeWidgetLayout(
  ctx: WriteMetadataContext,
  draftWidgets: ReadonlyArray<{
    readonly id?: string;
    readonly widgetType: HomeWidgetType;
    readonly size: HomeWidgetSize;
    readonly scopedDogId: string;
  }>,
): Promise<void> {
  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();
  const existingAll = await db.homeWidgets
    .where("ownerUserId")
    .equals(ctx.ownerUserId)
    .toArray();

  const keepIds = new Set(
    draftWidgets.map((w) => w.id).filter((id): id is string => Boolean(id)),
  );

  // Soft delete removed panels cleanly
  for (const old of existingAll) {
    if (!keepIds.has(old.id) && !old.isDeleted) {
      await commitLocalEntityMutation(
        db.homeWidgets,
        "home_widget",
        {
          ...old,
          isDeleted: true,
          deletedAt: nowIso,
          lastModifiedByDeviceId: ctx.deviceId,
        },
        "soft_delete",
        2,
      );
    }
  }

  for (let idx = 0; idx < draftWidgets.length; idx += 1) {
    const item = draftWidgets[idx];
    const match = item.id ? existingAll.find((e) => e.id === item.id) : undefined;
    const record: HomeWidgetRecord = match
      ? {
          ...match,
          size: item.size,
          scopedDogId: item.scopedDogId,
          orderIndex: idx,
          isDeleted: false,
          deletedAt: null,
          lastModifiedByDeviceId: ctx.deviceId,
        }
      : {
          ...createBaseFields(ctx, nowIso, generateRecordId()),
          widgetType: item.widgetType,
          size: item.size,
          scopedDogId: item.scopedDogId,
          orderIndex: idx,
        };

    await commitLocalEntityMutation(
      db.homeWidgets,
      "home_widget",
      record,
      match ? "update" : "create",
      2,
    );
  }
}
