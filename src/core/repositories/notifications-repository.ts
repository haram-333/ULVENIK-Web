import { getUlvenikDb } from "@/core/db/dexie-db";
import type { NotificationRecord } from "@/core/db/schema";
import type { DerivedNotificationViewItem } from "@/core/domain/notifications";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";

function inferNotificationType(
  cat: DerivedNotificationViewItem["category"],
): NotificationRecord["notificationType"] {
  if (cat === "health") return "health_reminder";
  if (cat === "goals") return "goal_reminder";
  if (cat === "calendar") return "competition_reminder";
  if (cat === "training" || cat === "sc") return "training_reminder";
  return "system";
}

function parseSourceFromDerivedId(id: string): {
  readonly sourceType: NotificationRecord["linkedSourceType"];
  readonly sourceId: string;
} {
  if (id.startsWith("rem:")) {
    return { sourceType: "reminder", sourceId: id.slice(4) };
  }
  if (id.startsWith("sched:")) {
    return { sourceType: "session", sourceId: id.slice(6) };
  }
  if (id.startsWith("goal:")) {
    return { sourceType: "goal", sourceId: id.slice(5) };
  }
  return { sourceType: null, sourceId: id };
}

async function ensureStoredNotification(
  ctx: WriteMetadataContext,
  item: DerivedNotificationViewItem,
): Promise<{ readonly record: NotificationRecord; readonly isNew: boolean }> {
  const db = getUlvenikDb();
  if (item.isStoredNotification) {
    const existing = await db.notifications.get(item.id);
    if (existing && !existing.isDeleted) {
      return { record: existing, isNew: false };
    }
  }

  const parsed = parseSourceFromDerivedId(item.id);
  const existingBySource = await db.notifications
    .filter((n) => !n.isDeleted && n.linkedSourceId === parsed.sourceId)
    .first();
  if (existingBySource) {
    return { record: existingBySource, isNew: false };
  }

  const nowIso = new Date().toISOString();
  const created: NotificationRecord = {
    ...createBaseFields(ctx, nowIso),
    dogId: item.dogId ?? null,
    notificationType: inferNotificationType(item.category),
    category: item.category,
    priority: item.priority,
    title: item.title,
    body: item.summary,
    scheduledAtIso: item.scheduledAtIso,
    linkedSourceType: parsed.sourceType,
    linkedSourceId: parsed.sourceId,
    isRead: item.isRead,
    isDismissed: item.isDismissed,
    dismissedAtIso: null,
  };
  return { record: created, isNew: true };
}

export async function setNotificationReadState(
  ctx: WriteMetadataContext,
  item: DerivedNotificationViewItem,
  isRead: boolean,
): Promise<void> {
  const db = getUlvenikDb();
  const { record, isNew } = await ensureStoredNotification(ctx, item);
  if (!isNew && record.isRead === isRead) return;

  await commitLocalEntityMutation(
    db.notifications,
    "notification",
    {
      ...record,
      isRead,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    isNew ? "create" : "update",
    3,
  );
}

export async function dismissNotifications(
  ctx: WriteMetadataContext,
  items: readonly DerivedNotificationViewItem[],
): Promise<void> {
  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();
  for (const item of items) {
    const { record, isNew } = await ensureStoredNotification(ctx, item);
    await commitLocalEntityMutation(
      db.notifications,
      "notification",
      {
        ...record,
        isDismissed: true,
        isRead: true,
        dismissedAtIso: nowIso,
        lastModifiedByDeviceId: ctx.deviceId,
      },
      isNew ? "create" : "archive",
      3,
    );
  }
}

export async function restoreDismissedNotification(
  ctx: WriteMetadataContext,
  notificationId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.notifications.get(notificationId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.notifications,
    "notification",
    {
      ...existing,
      isDismissed: false,
      dismissedAtIso: null,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "restore",
    3,
  );
}

export async function clearDismissedNotifications(
  ctx: WriteMetadataContext,
): Promise<void> {
  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();
  const dismissed = await db.notifications
    .filter((n) => !n.isDeleted && Boolean(n.isDismissed) && n.ownerUserId === ctx.ownerUserId)
    .toArray();
  for (const n of dismissed) {
    await commitLocalEntityMutation(
      db.notifications,
      "notification",
      {
        ...n,
        isDeleted: true,
        deletedAt: nowIso,
        lastModifiedByDeviceId: ctx.deviceId,
      },
      "soft_delete",
      3,
    );
  }
}

export async function markAllNotificationsRead(
  ctx: WriteMetadataContext,
  items: readonly DerivedNotificationViewItem[],
): Promise<void> {
  for (const item of items) {
    if (!item.isRead && !item.isDismissed) {
      await setNotificationReadState(ctx, item, true);
    }
  }
}
