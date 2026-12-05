import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  CompetitionRecord,
  CompetitionScoreField,
  ExerciseRecord,
  NotificationRecord,
  NotificationTimingOption,
  SkillRecord,
  SportRecord,
} from "@/core/db/schema";
import { computeCompetitionReminderAtIso } from "@/core/domain/sport";
import { generateRecordId } from "@/core/sync/offline-engine";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";

export interface UpsertSportInput {
  readonly id?: string;
  readonly dogId: string;
  readonly name: string;
  readonly description?: string | null;
  readonly notes?: string | null;
  readonly coverMediaId?: string | null;
  readonly linkedSkillIds?: readonly string[];
  readonly linkedExerciseIds?: readonly string[];
}

export async function upsertSport(
  ctx: WriteMetadataContext,
  input: UpsertSportInput,
): Promise<SportRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.sports.get(input.id) : undefined;
  const nowIso = new Date().toISOString();

  const record: SportRecord = existing
    ? {
        ...existing,
        dogId: existing.dogId ?? input.dogId,
        name: input.name.trim(),
        description:
          input.description !== undefined
            ? input.description?.trim() || null
            : existing.description,
        notes:
          input.notes !== undefined
            ? input.notes?.trim() || null
            : existing.notes,
        coverMediaId:
          input.coverMediaId !== undefined
            ? input.coverMediaId
            : existing.coverMediaId,
        linkedSkillIds:
          input.linkedSkillIds !== undefined
            ? [...new Set(input.linkedSkillIds)]
            : existing.linkedSkillIds ?? [],
        linkedExerciseIds:
          input.linkedExerciseIds !== undefined
            ? [...new Set(input.linkedExerciseIds)]
            : existing.linkedExerciseIds ?? [],
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        dogId: input.dogId,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        notes: input.notes?.trim() || null,
        coverMediaId: input.coverMediaId ?? null,
        linkedSkillIds: [...new Set(input.linkedSkillIds ?? [])],
        linkedExerciseIds: [...new Set(input.linkedExerciseIds ?? [])],
      };

  return commitLocalEntityMutation(
    db.sports,
    "sport",
    record,
    existing ? "update" : "create",
    2,
  );
}

export async function archiveSport(
  ctx: WriteMetadataContext,
  sportId: string,
  archived = true,
): Promise<SportRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.sports.get(sportId);
  if (!existing || existing.isDeleted) return null;

  return commitLocalEntityMutation(
    db.sports,
    "sport",
    {
      ...existing,
      isArchived: archived,
      archivedAtIso: archived ? new Date().toISOString() : null,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    archived ? "archive" : "restore",
    2,
  );
}

/**
 * Soft-deletes a Sport while strictly preserving historical saved sessions,
 * competitions, media attachments, and Core Training skills & exercises.
 */
export async function softDeleteSport(
  ctx: WriteMetadataContext,
  sportId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.sports.get(sportId);
  if (!existing || existing.isDeleted) return;

  const skillsWithPrimarySport = await db.skills
    .filter((s) => !s.isDeleted && s.sportId === sportId)
    .toArray();

  for (const sk of skillsWithPrimarySport) {
    await commitLocalEntityMutation(
      db.skills,
      "skill",
      {
        ...sk,
        sportId: null,
        lastModifiedByDeviceId: ctx.deviceId,
      },
      "update",
      2,
    );
  }

  await commitLocalEntityMutation(
    db.sports,
    "sport",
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

export async function toggleLinkedSkillOnSport(
  ctx: WriteMetadataContext,
  sportId: string,
  skillId: string,
  linked: boolean,
): Promise<SportRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.sports.get(sportId);
  if (!existing || existing.isDeleted) return null;

  const set = new Set(existing.linkedSkillIds ?? []);
  if (linked) set.add(skillId);
  else set.delete(skillId);

  if (!linked) {
    const skill = await db.skills.get(skillId);
    if (skill && skill.sportId === sportId) {
      await commitLocalEntityMutation(
        db.skills,
        "skill",
        { ...skill, sportId: null, lastModifiedByDeviceId: ctx.deviceId },
        "update",
        2,
      );
    }
  }

  return commitLocalEntityMutation(
    db.sports,
    "sport",
    {
      ...existing,
      linkedSkillIds: [...set],
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

export async function toggleLinkedExerciseOnSport(
  ctx: WriteMetadataContext,
  sportId: string,
  exerciseId: string,
  linked: boolean,
): Promise<SportRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.sports.get(sportId);
  if (!existing || existing.isDeleted) return null;

  const set = new Set(existing.linkedExerciseIds ?? []);
  if (linked) set.add(exerciseId);
  else set.delete(exerciseId);

  return commitLocalEntityMutation(
    db.sports,
    "sport",
    {
      ...existing,
      linkedExerciseIds: [...set],
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

/**
 * Creates a real underlying SkillRecord inside `db.skills` AND links it to the sport
 * so it works seamlessly with Core Training without ever creating duplicate copies.
 */
export async function createSkillForSport(
  ctx: WriteMetadataContext,
  params: {
    readonly dogId: string;
    readonly sportId: string;
    readonly name: string;
    readonly description?: string | null;
  },
): Promise<SkillRecord> {
  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();
  const skill: SkillRecord = {
    ...createBaseFields(ctx, nowIso),
    dogId: params.dogId,
    sportId: params.sportId,
    name: params.name.trim(),
    description: params.description?.trim() || null,
    notes: null,
    coverMediaId: null,
    isFocusArea: false,
  };
  const saved = await commitLocalEntityMutation(
    db.skills,
    "skill",
    skill,
    "create",
    2,
  );
  await toggleLinkedSkillOnSport(ctx, params.sportId, saved.id, true);
  return saved;
}

export async function createExerciseForSportSkill(
  ctx: WriteMetadataContext,
  params: {
    readonly dogId: string;
    readonly sportId: string;
    readonly skillId: string;
    readonly name: string;
    readonly description?: string | null;
  },
): Promise<ExerciseRecord> {
  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();
  const exercise: ExerciseRecord = {
    ...createBaseFields(ctx, nowIso),
    dogId: params.dogId,
    skillId: params.skillId,
    name: params.name.trim(),
    description: params.description?.trim() || null,
    notes: null,
    coverMediaId: null,
  };
  const saved = await commitLocalEntityMutation(
    db.exercises,
    "exercise",
    exercise,
    "create",
    2,
  );
  await toggleLinkedExerciseOnSport(ctx, params.sportId, saved.id, true);
  return saved;
}

export interface UpsertCompetitionInput {
  readonly id?: string;
  readonly dogId: string;
  readonly sportId: string;
  readonly title: string;
  readonly originalDate: string;
  readonly startTime?: string | null;
  readonly endTime?: string | null;
  readonly locationName?: string | null;
  readonly venueName?: string | null;
  readonly address?: string | null;
  readonly country?: string | null;
  readonly organisationClub?: string | null;
  readonly competitionClass?: string | null;
  readonly entryNumber?: string | null;
  readonly handlerName?: string | null;
  readonly judgeName?: string | null;
  readonly overallResult?: string | null;
  readonly placement?: string | null;
  readonly statusOverride?: CompetitionRecord["statusOverride"];
  readonly notes?: string | null;
  readonly customScores?: readonly CompetitionScoreField[];
  readonly mediaIds?: readonly string[];
  readonly reminderEnabled?: boolean;
  readonly reminderLeadOption?: NotificationTimingOption | null;
  readonly customLeadMinutes?: number | null;
}

async function syncCompetitionMediaLinks(
  ctx: WriteMetadataContext,
  dogId: string,
  competitionId: string,
  activeMediaIds: readonly string[],
): Promise<void> {
  const db = getUlvenikDb();
  const dogMedia = await db.mediaItems
    .where("dogId")
    .equals(dogId)
    .filter((m) => !m.isDeleted)
    .toArray();
  const activeSet = new Set(activeMediaIds);

  for (const m of dogMedia) {
    const linked = m.linkedCompetitionIds ?? [];
    const hasLink = linked.includes(competitionId);
    const shouldLink = activeSet.has(m.id);
    if (hasLink === shouldLink) continue;

    const nextIds = shouldLink
      ? [...linked, competitionId]
      : linked.filter((id) => id !== competitionId);
    await commitLocalEntityMutation(
      db.mediaItems,
      "media_item",
      {
        ...m,
        linkedCompetitionIds: nextIds,
        lastModifiedByDeviceId: ctx.deviceId,
      },
      "update",
      3,
    );
  }
}

export async function upsertCompetition(
  ctx: WriteMetadataContext,
  input: UpsertCompetitionInput,
): Promise<CompetitionRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.competitions.get(input.id) : undefined;
  const nowIso = new Date().toISOString();
  const mediaIds = [...new Set(input.mediaIds ?? existing?.mediaIds ?? [])];

  const record: CompetitionRecord = existing
    ? {
        ...existing,
        dogId: input.dogId,
        sportId: input.sportId,
        title: input.title.trim(),
        originalDate: input.originalDate,
        startTime: input.startTime ?? existing.startTime ?? null,
        endTime: input.endTime ?? existing.endTime ?? null,
        locationName:
          input.locationName !== undefined
            ? input.locationName?.trim() || null
            : existing.locationName,
        venueName:
          input.venueName !== undefined
            ? input.venueName?.trim() || null
            : existing.venueName,
        address:
          input.address !== undefined
            ? input.address?.trim() || null
            : existing.address,
        country:
          input.country !== undefined
            ? input.country?.trim() || null
            : existing.country,
        organisationClub:
          input.organisationClub !== undefined
            ? input.organisationClub?.trim() || null
            : existing.organisationClub,
        competitionClass:
          input.competitionClass !== undefined
            ? input.competitionClass?.trim() || null
            : existing.competitionClass,
        entryNumber:
          input.entryNumber !== undefined
            ? input.entryNumber?.trim() || null
            : existing.entryNumber,
        handlerName:
          input.handlerName !== undefined
            ? input.handlerName?.trim() || null
            : existing.handlerName,
        judgeName:
          input.judgeName !== undefined
            ? input.judgeName?.trim() || null
            : existing.judgeName,
        overallResult:
          input.overallResult !== undefined
            ? input.overallResult?.trim() || null
            : existing.overallResult,
        placement:
          input.placement !== undefined
            ? input.placement?.trim() || null
            : existing.placement,
        statusOverride:
          input.statusOverride !== undefined
            ? input.statusOverride
            : existing.statusOverride ?? null,
        notes:
          input.notes !== undefined
            ? input.notes?.trim() || null
            : existing.notes,
        customScores:
          input.customScores !== undefined
            ? input.customScores.filter((s) => s.label.trim() || s.value.trim())
            : existing.customScores,
        mediaIds,
        reminderEnabled:
          input.reminderEnabled !== undefined
            ? input.reminderEnabled
            : existing.reminderEnabled ?? false,
        reminderLeadOption:
          input.reminderLeadOption !== undefined
            ? input.reminderLeadOption
            : existing.reminderLeadOption ?? "1_day_before",
        customLeadMinutes:
          input.customLeadMinutes !== undefined
            ? input.customLeadMinutes
            : existing.customLeadMinutes ?? null,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        dogId: input.dogId,
        sportId: input.sportId,
        title: input.title.trim(),
        originalDate: input.originalDate,
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null,
        locationName: input.locationName?.trim() || null,
        venueName: input.venueName?.trim() || null,
        address: input.address?.trim() || null,
        country: input.country?.trim() || null,
        organisationClub: input.organisationClub?.trim() || null,
        competitionClass: input.competitionClass?.trim() || null,
        entryNumber: input.entryNumber?.trim() || null,
        handlerName: input.handlerName?.trim() || null,
        judgeName: input.judgeName?.trim() || null,
        overallResult: input.overallResult?.trim() || null,
        placement: input.placement?.trim() || null,
        statusOverride: input.statusOverride ?? null,
        notes: input.notes?.trim() || null,
        customScores: (input.customScores ?? []).filter(
          (s) => s.label.trim() || s.value.trim(),
        ),
        mediaIds,
        reminderLeadDays: null,
        reminderEnabled: Boolean(input.reminderEnabled),
        reminderLeadOption: input.reminderLeadOption ?? "1_day_before",
        customLeadMinutes: input.customLeadMinutes ?? null,
      };

  const saved = await commitLocalEntityMutation(
    db.competitions,
    "competition",
    record,
    existing ? "update" : "create",
    1,
  );

  await syncCompetitionMediaLinks(ctx, saved.dogId, saved.id, mediaIds);

  // Sync optional competition reminder notification strictly for future reminders
  const existingNotifications = await db.notifications
    .where("ownerUserId")
    .equals(ctx.ownerUserId)
    .filter((n) => !n.isDeleted && n.linkedSourceId === saved.id)
    .toArray();

  if (saved.reminderEnabled && !saved.isArchived) {
    const scheduledAtIso = computeCompetitionReminderAtIso({
      eventIso: saved.originalDate,
      leadOption: saved.reminderLeadOption ?? "1_day_before",
      customLeadMinutes: saved.customLeadMinutes,
    });
    const prev = existingNotifications[0];
    const nextNotification: NotificationRecord = prev
      ? {
          ...prev,
          title: `Competition: ${saved.title}`,
          body:
            saved.venueName ||
            saved.locationName ||
            "Scheduled competition event",
          scheduledAtIso,
          isRead: false,
          lastModifiedByDeviceId: ctx.deviceId,
        }
      : {
          ...createBaseFields(ctx, nowIso, generateRecordId()),
          dogId: saved.dogId,
          notificationType: "competition_reminder",
          category: "calendar",
          priority: "normal",
          title: `Competition: ${saved.title}`,
          body:
            saved.venueName ||
            saved.locationName ||
            "Scheduled competition event",
          scheduledAtIso,
          isRead: false,
          linkedSourceType: "competition",
          linkedSourceId: saved.id,
        };
    await commitLocalEntityMutation(
      db.notifications,
      "notification",
      nextNotification,
      prev ? "update" : "create",
      3,
    );
  } else {
    for (const prev of existingNotifications) {
      await commitLocalEntityMutation(
        db.notifications,
        "notification",
        {
          ...prev,
          isDeleted: true,
          deletedAt: nowIso,
          lastModifiedByDeviceId: ctx.deviceId,
        },
        "soft_delete",
        3,
      );
    }
  }

  return saved;
}

export async function archiveCompetition(
  ctx: WriteMetadataContext,
  competitionId: string,
  archived = true,
): Promise<CompetitionRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.competitions.get(competitionId);
  if (!existing || existing.isDeleted) return null;

  return commitLocalEntityMutation(
    db.competitions,
    "competition",
    {
      ...existing,
      isArchived: archived,
      archivedAtIso: archived ? new Date().toISOString() : null,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    archived ? "archive" : "restore",
    2,
  );
}

export async function softDeleteCompetition(
  ctx: WriteMetadataContext,
  competitionId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.competitions.get(competitionId);
  if (!existing || existing.isDeleted) return;

  await commitLocalEntityMutation(
    db.competitions,
    "competition",
    {
      ...existing,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "soft_delete",
    2,
  );

  await syncCompetitionMediaLinks(ctx, existing.dogId, existing.id, []);
}
