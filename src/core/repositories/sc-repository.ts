import { getUlvenikDb } from "@/core/db/dexie-db";
import type { SCActivityRecord, SCMetricSpec } from "@/core/db/schema";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";

export interface UpsertSCActivityInput {
  readonly id?: string;
  readonly dogId: string;
  readonly name: string;
  readonly description?: string | null;
  readonly enabledMetrics: readonly SCMetricSpec[];
}

export async function upsertSCActivity(
  ctx: WriteMetadataContext,
  input: UpsertSCActivityInput,
): Promise<SCActivityRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.scActivities.get(input.id) : undefined;
  const nowIso = new Date().toISOString();

  const record: SCActivityRecord = existing
    ? {
        ...existing,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        enabledMetrics: input.enabledMetrics,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        dogId: input.dogId,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        enabledMetrics: input.enabledMetrics,
      };

  return commitLocalEntityMutation(
    db.scActivities,
    "sc_activity",
    record,
    existing ? "update" : "create",
    2,
  );
}

export async function archiveSCActivity(
  ctx: WriteMetadataContext,
  activityId: string,
  archive: boolean,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.scActivities.get(activityId);
  if (!existing || existing.isDeleted) return;

  await commitLocalEntityMutation(
    db.scActivities,
    "sc_activity",
    {
      ...existing,
      isArchived: archive,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    archive ? "archive" : "restore",
    2,
  );
}

/**
 * Approved Delete Activity Addendum (S&C Handover v53 Page 7):
 * Permanently deletes the user-created activity from active library while preserving ALL
 * historical S&C session records, recorded values, units, and activity name snapshots.
 */
export async function softDeleteSCActivityPreservingSessions(
  ctx: WriteMetadataContext,
  activityId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.scActivities.get(activityId);
  if (!existing) return;

  const dogSessions = await db.sessions
    .where("dogId")
    .equals(existing.dogId)
    .filter((s) => !s.isDeleted)
    .toArray();

  for (const s of dogSessions) {
    if (!s.scItems.some((item) => item.activityId === activityId)) continue;
    const stamped = s.scItems.map((item) =>
      item.activityId === activityId
        ? { ...item, activityNameSnapshot: item.activityNameSnapshot ?? existing.name }
        : item,
    );
    await commitLocalEntityMutation(
      db.sessions,
      "session",
      { ...s, scItems: stamped, lastModifiedByDeviceId: ctx.deviceId },
      "update",
      1,
    );
  }

  await commitLocalEntityMutation(
    db.scActivities,
    "sc_activity",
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
