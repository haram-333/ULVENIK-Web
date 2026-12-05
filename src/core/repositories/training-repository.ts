import { getUlvenikDb } from "@/core/db/dexie-db";
import type { ExerciseRecord, SkillRecord } from "@/core/db/schema";
import { saveCroppedMediaBlob } from "@/core/repositories/media-repository";
import { generateRecordId } from "@/core/sync/offline-engine";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";

export interface UpsertSkillInput {
  readonly id?: string;
  readonly dogId: string;
  readonly sportId?: string | null;
  readonly name: string;
  readonly description?: string | null;
  readonly notes?: string | null;
  readonly isFocusArea?: boolean;
  readonly coverBlob?: Blob | null;
  /** Pass null explicitly to remove custom cover photo and revert to dog photo fallback */
  readonly keepExistingCoverId?: string | null;
}

export async function upsertSkill(
  ctx: WriteMetadataContext,
  input: UpsertSkillInput,
): Promise<SkillRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.skills.get(input.id) : undefined;
  const skillId = existing?.id ?? generateRecordId();
  const nowIso = new Date().toISOString();

  let coverMediaId =
    input.keepExistingCoverId !== undefined
      ? input.keepExistingCoverId
      : (existing?.coverMediaId ?? null);

  if (input.coverBlob) {
    const savedCover = await saveCroppedMediaBlob({
      ctx,
      dogId: input.dogId,
      fileName: `${input.name.trim()}-skill.webp`,
      croppedBlob: input.coverBlob,
      title: `${input.name.trim()} Photo`,
    });
    coverMediaId = savedCover.id;
  }

  const record: SkillRecord = existing
    ? {
        ...existing,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        notes: input.notes !== undefined ? input.notes?.trim() || null : existing.notes ?? null,
        isFocusArea:
          input.isFocusArea !== undefined ? input.isFocusArea : existing.isFocusArea,
        coverMediaId,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso, skillId),
        dogId: input.dogId,
        sportId: input.sportId ?? null,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        notes: input.notes?.trim() || null,
        coverMediaId,
        isFocusArea: Boolean(input.isFocusArea),
      };

  return commitLocalEntityMutation(
    db.skills,
    "skill",
    record,
    existing ? "update" : "create",
    2,
  );
}

/**
 * Approved Archive Skill rule (Training Tab Handover v58 p. 52):
 * Archiving a Skill archives its currently active child Exercises too while keeping
 * historical sessions, media, ratings & analytics 100% intact.
 * Restoring restores the skill and linked exercises that were not archived earlier.
 */
export async function archiveSkillWithExercises(
  ctx: WriteMetadataContext,
  skillId: string,
  archive: boolean,
): Promise<void> {
  const db = getUlvenikDb();
  const skill = await db.skills.get(skillId);
  if (!skill || skill.isDeleted) return;

  await commitLocalEntityMutation(
    db.skills,
    "skill",
    {
      ...skill,
      isArchived: archive,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    archive ? "archive" : "restore",
    2,
  );

  const exercises = await db.exercises
    .where("skillId")
    .equals(skillId)
    .filter((e) => !e.isDeleted)
    .toArray();

  for (const ex of exercises) {
    if (archive && !ex.isArchived) {
      await commitLocalEntityMutation(
        db.exercises,
        "exercise",
        { ...ex, isArchived: true, lastModifiedByDeviceId: ctx.deviceId },
        "archive",
        2,
      );
    } else if (!archive && ex.isArchived && ex.updatedAt >= skill.updatedAt) {
      await commitLocalEntityMutation(
        db.exercises,
        "exercise",
        { ...ex, isArchived: false, lastModifiedByDeviceId: ctx.deviceId },
        "restore",
        2,
      );
    }
  }
}

/**
 * Approved Delete Skill rule (Training Tab Handover v58 p. 53):
 * Permanently removes Skill and its Exercises from active selection while preserving ALL
 * historical session records & stamping snapshots so names remain intact forever.
 */
export async function softDeleteSkillPreservingSessions(
  ctx: WriteMetadataContext,
  skillId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const skill = await db.skills.get(skillId);
  if (!skill) return;

  const childExercises = await db.exercises
    .where("skillId")
    .equals(skillId)
    .filter((e) => !e.isDeleted)
    .toArray();
  const exNameMap = new Map(childExercises.map((e) => [e.id, e.name]));

  // Stamp name snapshots onto linked historical sessions before deleting definitions
  const dogSessions = await db.sessions
    .where("dogId")
    .equals(skill.dogId)
    .filter((s) => !s.isDeleted)
    .toArray();

  for (const s of dogSessions) {
    const hasSkill = s.trainingItems.some((item) => item.skillId === skillId);
    if (!hasSkill) continue;
    const stampedItems = s.trainingItems.map((item) =>
      item.skillId === skillId
        ? {
            ...item,
            skillNameSnapshot: item.skillNameSnapshot ?? skill.name,
            exerciseNameSnapshot:
              item.exerciseNameSnapshot ??
              (item.exerciseId ? (exNameMap.get(item.exerciseId) ?? null) : null),
          }
        : item,
    );
    await commitLocalEntityMutation(
      db.sessions,
      "session",
      { ...s, trainingItems: stampedItems, lastModifiedByDeviceId: ctx.deviceId },
      "update",
      1,
    );
  }

  const nowIso = new Date().toISOString();
  for (const ex of childExercises) {
    await commitLocalEntityMutation(
      db.exercises,
      "exercise",
      { ...ex, isDeleted: true, deletedAt: nowIso, lastModifiedByDeviceId: ctx.deviceId },
      "soft_delete",
      2,
    );
  }

  await commitLocalEntityMutation(
    db.skills,
    "skill",
    { ...skill, isDeleted: true, deletedAt: nowIso, lastModifiedByDeviceId: ctx.deviceId },
    "soft_delete",
    2,
  );
}

export interface UpsertExerciseInput {
  readonly id?: string;
  readonly dogId: string;
  readonly skillId: string;
  readonly name: string;
  readonly description?: string | null;
  readonly notes?: string | null;
  readonly coverBlob?: Blob | null;
  /** Pass null explicitly to revert back to linked parent skill photo */
  readonly keepExistingCoverId?: string | null;
}

export async function upsertExercise(
  ctx: WriteMetadataContext,
  input: UpsertExerciseInput,
): Promise<ExerciseRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.exercises.get(input.id) : undefined;
  const exId = existing?.id ?? generateRecordId();
  const nowIso = new Date().toISOString();

  let coverMediaId =
    input.keepExistingCoverId !== undefined
      ? input.keepExistingCoverId
      : (existing?.coverMediaId ?? null);

  if (input.coverBlob) {
    const savedCover = await saveCroppedMediaBlob({
      ctx,
      dogId: input.dogId,
      fileName: `${input.name.trim()}-exercise.webp`,
      croppedBlob: input.coverBlob,
      title: `${input.name.trim()} Photo`,
    });
    coverMediaId = savedCover.id;
  }

  const record: ExerciseRecord = existing
    ? {
        ...existing,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        notes: input.notes !== undefined ? input.notes?.trim() || null : existing.notes ?? null,
        coverMediaId,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso, exId),
        dogId: input.dogId,
        skillId: input.skillId,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        notes: input.notes?.trim() || null,
        coverMediaId,
      };

  return commitLocalEntityMutation(
    db.exercises,
    "exercise",
    record,
    existing ? "update" : "create",
    2,
  );
}

export async function archiveExercise(
  ctx: WriteMetadataContext,
  exerciseId: string,
  archive: boolean,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.exercises.get(exerciseId);
  if (!existing || existing.isDeleted) return;

  await commitLocalEntityMutation(
    db.exercises,
    "exercise",
    { ...existing, isArchived: archive, lastModifiedByDeviceId: ctx.deviceId },
    archive ? "archive" : "restore",
    2,
  );
}

export async function softDeleteExercisePreservingSessions(
  ctx: WriteMetadataContext,
  exerciseId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.exercises.get(exerciseId);
  if (!existing) return;

  const dogSessions = await db.sessions
    .where("dogId")
    .equals(existing.dogId)
    .filter((s) => !s.isDeleted)
    .toArray();

  for (const s of dogSessions) {
    if (!s.trainingItems.some((item) => item.exerciseId === exerciseId)) continue;
    const stamped = s.trainingItems.map((item) =>
      item.exerciseId === exerciseId
        ? { ...item, exerciseNameSnapshot: item.exerciseNameSnapshot ?? existing.name }
        : item,
    );
    await commitLocalEntityMutation(
      db.sessions,
      "session",
      { ...s, trainingItems: stamped, lastModifiedByDeviceId: ctx.deviceId },
      "update",
      1,
    );
  }

  await commitLocalEntityMutation(
    db.exercises,
    "exercise",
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
