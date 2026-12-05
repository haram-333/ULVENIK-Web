import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  EquipmentRecord,
  LatLngPoint,
  RewardRecord,
  SessionCategory,
  SessionRating,
  SessionRecord,
  SessionSCItem,
  SessionSkillItem,
  SessionSportItem,
} from "@/core/db/schema";
import { syncMediaLinksForSession } from "@/core/repositories/media-repository";
import { generateRecordId } from "@/core/sync/offline-engine";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";

export function formatDefaultSessionTitle(
  category: SessionCategory,
  isoDate: string,
): string {
  const parsed = new Date(isoDate);
  const valid = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const datePart = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(valid);

  const prefix =
    category === "sc"
      ? "S&C Session"
      : category === "sport"
        ? "Sport Session"
        : "Training Session";
  return `${prefix} · ${datePart}`;
}

export interface UpsertSessionInput {
  readonly id?: string;
  readonly dogId: string;
  readonly category: SessionCategory;
  readonly title?: string;
  readonly originalDate: string;
  readonly durationSeconds: number;
  readonly timerUsed: boolean;
  readonly purpose?: string | null;
  readonly locationName?: string | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
  readonly gpsRoute?: readonly LatLngPoint[] | null;
  readonly rating?: SessionRating | null;
  readonly notes?: string | null;
  readonly trainingItems?: readonly SessionSkillItem[];
  readonly scItems?: readonly SessionSCItem[];
  readonly sportItems?: readonly SessionSportItem[];
  readonly rewardIds?: readonly string[];
  readonly equipmentIds?: readonly string[];
  readonly mediaIds?: readonly string[];
  readonly isDraft: boolean;
}

export async function saveOrUpdateSession(
  ctx: WriteMetadataContext,
  input: UpsertSessionInput,
): Promise<SessionRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.sessions.get(input.id) : undefined;
  const sessionId = existing?.id ?? generateRecordId();
  const nowIso = new Date().toISOString();

  const resolvedTitle =
    input.title?.trim() ||
    formatDefaultSessionTitle(input.category, input.originalDate);

  const mediaIds = [...(input.mediaIds ?? existing?.mediaIds ?? [])];

  // Auto-stamp skill/exercise/activity name snapshots so historical records survive deletion
  const needTraining =
    input.category === "training" || input.category === "sport";
  const [skills, exercises, activities] = await Promise.all([
    needTraining
      ? db.skills.where("dogId").equals(input.dogId).toArray()
      : Promise.resolve([]),
    needTraining
      ? db.exercises.where("dogId").equals(input.dogId).toArray()
      : Promise.resolve([]),
    input.category === "sc"
      ? db.scActivities.where("dogId").equals(input.dogId).toArray()
      : Promise.resolve([]),
  ]);
  const skillNames = new Map(skills.map((s) => [s.id, s.name]));
  const exerciseNames = new Map(exercises.map((e) => [e.id, e.name]));
  const activityNames = new Map(activities.map((a) => [a.id, a.name]));

  const stampedTraining =
    input.category === "training"
      ? (input.trainingItems ?? []).map((item) => ({
          ...item,
          skillNameSnapshot: item.skillNameSnapshot ?? skillNames.get(item.skillId) ?? null,
          exerciseNameSnapshot: item.exerciseId
            ? (item.exerciseNameSnapshot ?? exerciseNames.get(item.exerciseId) ?? null)
            : null,
        }))
      : [];

  const stampedSC =
    input.category === "sc"
      ? (input.scItems ?? []).map((item) => ({
          ...item,
          activityNameSnapshot:
            item.activityNameSnapshot ?? activityNames.get(item.activityId) ?? null,
        }))
      : [];

  const stampedSport: readonly SessionSportItem[] =
    input.category === "sport"
      ? (input.sportItems ?? []).map((item) => ({
          sportId: item.sportId,
          skillIds: [...new Set(item.skillIds)],
          exerciseIds: [...new Set(item.exerciseIds)],
          optionalDurationSeconds:
            (input.sportItems?.length ?? 0) > 1 &&
            typeof item.optionalDurationSeconds === "number" &&
            item.optionalDurationSeconds >= 0
              ? Math.round(item.optionalDurationSeconds)
              : null,
        }))
      : [];

  const record: SessionRecord = existing
    ? {
        ...existing,
        dogId: input.dogId,
        category: input.category,
        title: resolvedTitle,
        originalDate: input.originalDate,
        durationSeconds: Math.max(0, Math.round(input.durationSeconds)),
        timerUsed: input.timerUsed,
        purpose: input.purpose?.trim() || null,
        locationName: input.locationName?.trim() || null,
        latitude: input.latitude ?? existing.latitude ?? null,
        longitude: input.longitude ?? existing.longitude ?? null,
        gpsRoute: input.gpsRoute ?? existing.gpsRoute ?? null,
        rating: input.rating ?? null,
        notes: input.notes?.trim() || null,
        trainingItems: stampedTraining,
        scItems: stampedSC,
        sportItems: stampedSport,
        rewardIds: [...(input.rewardIds ?? [])],
        equipmentIds: [...(input.equipmentIds ?? [])],
        mediaIds,
        isDraft: input.isDraft,
        draftLastEditedAt: input.isDraft ? nowIso : null,
        isScheduled: false,
        scheduledStatus: input.isDraft ? existing.scheduledStatus : "completed",
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso, sessionId),
        dogId: input.dogId,
        category: input.category,
        title: resolvedTitle,
        originalDate: input.originalDate,
        durationSeconds: Math.max(0, Math.round(input.durationSeconds)),
        timerUsed: input.timerUsed,
        purpose: input.purpose?.trim() || null,
        locationName: input.locationName?.trim() || null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        gpsRoute: input.gpsRoute ?? null,
        rating: input.rating ?? null,
        notes: input.notes?.trim() || null,
        trainingItems: stampedTraining,
        scItems: stampedSC,
        sportItems: stampedSport,
        rewardIds: [...(input.rewardIds ?? [])],
        equipmentIds: [...(input.equipmentIds ?? [])],
        mediaIds,
        isDraft: input.isDraft,
        draftLastEditedAt: input.isDraft ? nowIso : null,
      };

  const saved = await commitLocalEntityMutation(
    db.sessions,
    "session",
    record,
    existing ? "update" : "create",
    1,
  );

  // Sync bidirectional session <-> media library links cleanly (never deletes media blobs)
  await syncMediaLinksForSession(ctx, input.dogId, saved.id, mediaIds);

  return saved;
}

export async function updateSessionRating(
  ctx: WriteMetadataContext,
  sessionId: string,
  rating: SessionRating | null,
): Promise<SessionRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.sessions.get(sessionId);
  if (!existing || existing.isDeleted) return null;

  return commitLocalEntityMutation(
    db.sessions,
    "session",
    {
      ...existing,
      rating,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    1,
  );
}

export async function softDeleteSession(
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
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "soft_delete",
    1,
  );

  await syncMediaLinksForSession(ctx, existing.dogId, existing.id, []);
}

export async function createUserReward(
  ctx: WriteMetadataContext,
  name: string,
  rewardType = "custom",
): Promise<RewardRecord> {
  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();
  const record: RewardRecord = {
    ...createBaseFields(ctx, nowIso),
    name: name.trim(),
    rewardType,
    notes: null,
  };
  return commitLocalEntityMutation(db.rewards, "reward", record, "create", 2);
}

export async function createUserEquipment(
  ctx: WriteMetadataContext,
  name: string,
): Promise<EquipmentRecord> {
  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();
  const record: EquipmentRecord = {
    ...createBaseFields(ctx, nowIso),
    name: name.trim(),
    iconKey: "equipment",
    colorHex: "#2F5D50",
    notes: null,
  };
  return commitLocalEntityMutation(db.equipment, "equipment", record, "create", 2);
}
