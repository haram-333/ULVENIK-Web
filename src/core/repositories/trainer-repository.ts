import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  ClientInvitationStatus,
  ClientPermissions,
  ClientRelationRecord,
  ClientRelationshipStatus,
  DogRecord,
  DogSex,
  GoalLinkedRecordRef,
  GoalPriority,
  HomeworkProgressStatus,
  HomeworkRecord,
  SharedRecordAccessLevel,
  SharedRecordEntry,
  SharedRecordSourceType,
  TrainerNoteCategory,
  TrainerNoteRecord,
  TrainerProfileRecord,
  TrainerQualificationItem,
  TrainerReportRecord,
  TrainerServiceItem,
} from "@/core/db/schema";
import { formatDurationCompact } from "@/core/domain/datetime";
import {
  buildClientShareSafeReportFilter,
  normalizeClientPermissions,
  READ_ONLY_PERMISSIONS,
} from "@/core/domain/trainer";
import { generateRecordId } from "@/core/sync/offline-engine";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";

export async function getOrInitializeTrainerProfile(
  ctx: WriteMetadataContext,
  defaultTrainerName = "",
): Promise<TrainerProfileRecord> {
  const db = getUlvenikDb();
  const existing = await db.trainerProfiles
    .where("ownerUserId")
    .equals(ctx.ownerUserId)
    .filter((p) => !p.isDeleted)
    .first();
  if (existing) return existing;

  const nowIso = new Date().toISOString();
  const initial: TrainerProfileRecord = {
    ...createBaseFields(ctx, nowIso),
    trainerName: defaultTrainerName.trim(),
    businessName: null,
    bio: null,
    contactEmail: null,
    instagramHandle: null,
    websiteUrl: null,
    expertiseTags: [],
    qualifications: [],
    services: [],
    photoMediaId: null,
    coverMediaId: null,
  };
  return commitLocalEntityMutation(
    db.trainerProfiles,
    "trainer_profile",
    initial,
    "create",
    2,
  );
}

export interface UpdateTrainerProfilePatch {
  readonly trainerName?: string;
  readonly businessName?: string | null;
  readonly bio?: string | null;
  readonly contactEmail?: string | null;
  readonly instagramHandle?: string | null;
  readonly websiteUrl?: string | null;
  readonly expertiseTags?: readonly string[];
  readonly qualifications?: readonly TrainerQualificationItem[];
  readonly services?: readonly TrainerServiceItem[];
  readonly photoMediaId?: string | null;
  readonly coverMediaId?: string | null;
}

export async function updateTrainerProfile(
  ctx: WriteMetadataContext,
  patch: UpdateTrainerProfilePatch,
  defaultTrainerName = "",
): Promise<TrainerProfileRecord> {
  const db = getUlvenikDb();
  const existing = await getOrInitializeTrainerProfile(ctx, defaultTrainerName);

  const next: TrainerProfileRecord = {
    ...existing,
    trainerName:
      patch.trainerName !== undefined
        ? patch.trainerName.trim()
        : existing.trainerName,
    businessName:
      patch.businessName !== undefined
        ? patch.businessName?.trim() || null
        : existing.businessName,
    bio: patch.bio !== undefined ? patch.bio?.trim() || null : existing.bio,
    contactEmail:
      patch.contactEmail !== undefined
        ? patch.contactEmail?.trim() || null
        : existing.contactEmail,
    instagramHandle:
      patch.instagramHandle !== undefined
        ? patch.instagramHandle?.trim() || null
        : existing.instagramHandle,
    websiteUrl:
      patch.websiteUrl !== undefined
        ? patch.websiteUrl?.trim() || null
        : existing.websiteUrl,
    expertiseTags:
      patch.expertiseTags !== undefined
        ? patch.expertiseTags
            .map((t) => t.trim())
            .filter(Boolean)
            .filter((t, idx, arr) => arr.indexOf(t) === idx)
        : existing.expertiseTags,
    qualifications:
      patch.qualifications !== undefined
        ? patch.qualifications
        : existing.qualifications,
    services:
      patch.services !== undefined ? patch.services : existing.services,
    photoMediaId:
      patch.photoMediaId !== undefined
        ? patch.photoMediaId
        : existing.photoMediaId,
    coverMediaId:
      patch.coverMediaId !== undefined
        ? patch.coverMediaId
        : existing.coverMediaId,
    lastModifiedByDeviceId: ctx.deviceId,
  };

  return commitLocalEntityMutation(
    db.trainerProfiles,
    "trainer_profile",
    next,
    "update",
    2,
  );
}

export interface UpsertClientInput {
  readonly id?: string;
  readonly firstName: string;
  readonly lastName?: string | null;
  readonly preferredName?: string | null;
  readonly companyName?: string | null;
  readonly clientEmail?: string | null;
  readonly phone?: string | null;
  readonly alternativePhone?: string | null;
  readonly countryCode?: string | null;
  readonly addressLine1?: string | null;
  readonly addressLine2?: string | null;
  readonly city?: string | null;
  readonly countyState?: string | null;
  readonly postcode?: string | null;
  readonly country?: string | null;
  readonly emergencyContactName?: string | null;
  readonly emergencyContactPhone?: string | null;
  readonly vetPracticeName?: string | null;
  readonly vetPracticePhone?: string | null;
  readonly relationshipStatus?: ClientRelationshipStatus;
  readonly invitationStatus?: ClientInvitationStatus;
  readonly hasTrainingPlan?: boolean;
  readonly initialNote?: string | null;
  readonly permissions?: ClientPermissions;
  readonly dogIds?: readonly string[];
}

export async function upsertClientRelation(
  ctx: WriteMetadataContext,
  input: UpsertClientInput,
): Promise<ClientRelationRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.clientRelations.get(input.id) : undefined;
  const nowIso = new Date().toISOString();

  const fullName = [input.firstName.trim(), (input.lastName ?? "").trim()]
    .filter(Boolean)
    .join(" ");

  const resolvedPermissions = normalizeClientPermissions(
    input.permissions ?? existing?.permissions ?? READ_ONLY_PERMISSIONS,
  );

  const record: ClientRelationRecord = existing
    ? {
        ...existing,
        clientName: fullName,
        firstName: input.firstName.trim(),
        lastName: input.lastName?.trim() || null,
        preferredName:
          input.preferredName !== undefined
            ? input.preferredName?.trim() || null
            : existing.preferredName,
        companyName:
          input.companyName !== undefined
            ? input.companyName?.trim() || null
            : existing.companyName,
        clientEmail:
          input.clientEmail !== undefined
            ? input.clientEmail?.trim() || null
            : existing.clientEmail,
        phone:
          input.phone !== undefined ? input.phone?.trim() || null : existing.phone,
        alternativePhone:
          input.alternativePhone !== undefined
            ? input.alternativePhone?.trim() || null
            : existing.alternativePhone,
        countryCode:
          input.countryCode !== undefined
            ? input.countryCode
            : existing.countryCode,
        addressLine1:
          input.addressLine1 !== undefined
            ? input.addressLine1?.trim() || null
            : existing.addressLine1,
        addressLine2:
          input.addressLine2 !== undefined
            ? input.addressLine2?.trim() || null
            : existing.addressLine2,
        city: input.city !== undefined ? input.city?.trim() || null : existing.city,
        countyState:
          input.countyState !== undefined
            ? input.countyState?.trim() || null
            : existing.countyState,
        postcode:
          input.postcode !== undefined
            ? input.postcode?.trim() || null
            : existing.postcode,
        country:
          input.country !== undefined ? input.country?.trim() || null : existing.country,
        emergencyContactName:
          input.emergencyContactName !== undefined
            ? input.emergencyContactName?.trim() || null
            : existing.emergencyContactName,
        emergencyContactPhone:
          input.emergencyContactPhone !== undefined
            ? input.emergencyContactPhone?.trim() || null
            : existing.emergencyContactPhone,
        vetPracticeName:
          input.vetPracticeName !== undefined
            ? input.vetPracticeName?.trim() || null
            : existing.vetPracticeName,
        vetPracticePhone:
          input.vetPracticePhone !== undefined
            ? input.vetPracticePhone?.trim() || null
            : existing.vetPracticePhone,
        relationshipStatus:
          input.relationshipStatus ?? existing.relationshipStatus ?? "active",
        invitationStatus:
          input.invitationStatus ?? existing.invitationStatus ?? "not_invited",
        hasTrainingPlan:
          input.hasTrainingPlan !== undefined
            ? input.hasTrainingPlan
            : existing.hasTrainingPlan ?? false,
        dogIds:
          input.dogIds !== undefined
            ? [...new Set(input.dogIds)]
            : existing.dogIds,
        permissions: resolvedPermissions,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        clientName: fullName,
        firstName: input.firstName.trim(),
        lastName: input.lastName?.trim() || null,
        preferredName: input.preferredName?.trim() || null,
        companyName: input.companyName?.trim() || null,
        clientEmail: input.clientEmail?.trim() || null,
        phone: input.phone?.trim() || null,
        alternativePhone: input.alternativePhone?.trim() || null,
        countryCode: input.countryCode ?? null,
        addressLine1: input.addressLine1?.trim() || null,
        addressLine2: input.addressLine2?.trim() || null,
        city: input.city?.trim() || null,
        countyState: input.countyState?.trim() || null,
        postcode: input.postcode?.trim() || null,
        country: input.country?.trim() || null,
        emergencyContactName: input.emergencyContactName?.trim() || null,
        emergencyContactPhone: input.emergencyContactPhone?.trim() || null,
        vetPracticeName: input.vetPracticeName?.trim() || null,
        vetPracticePhone: input.vetPracticePhone?.trim() || null,
        dogIds: [...new Set(input.dogIds ?? [])],
        assignedTrainerId: ctx.ownerUserId,
        isPinned: false,
        relationshipStatus: input.relationshipStatus ?? "active",
        invitationStatus: input.invitationStatus ?? "not_invited",
        clientSinceIso: nowIso,
        lastActivityAtIso: null,
        hasTrainingPlan: Boolean(input.hasTrainingPlan),
        archivedAtIso: null,
        permissions: resolvedPermissions,
        privateTrainerNotes: input.initialNote?.trim() || "",
      };

  const saved = await commitLocalEntityMutation(
    db.clientRelations,
    "client_relation",
    record,
    existing ? "update" : "create",
    1,
  );

  // If trainer supplied an optional onboarding private note, store it in trainerNotes too
  if (!existing && input.initialNote?.trim()) {
    await upsertTrainerNote(ctx, {
      clientId: saved.id,
      category: "general",
      title: "Client Intake Note",
      content: input.initialNote.trim(),
      isPinned: false,
    });
  }

  return saved;
}

export async function togglePinClient(
  ctx: WriteMetadataContext,
  clientId: string,
): Promise<ClientRelationRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.clientRelations.get(clientId);
  if (!existing || existing.isDeleted) return null;

  return commitLocalEntityMutation(
    db.clientRelations,
    "client_relation",
    {
      ...existing,
      isPinned: !existing.isPinned,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

export async function archiveClientRelation(
  ctx: WriteMetadataContext,
  clientId: string,
  archived = true,
): Promise<ClientRelationRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.clientRelations.get(clientId);
  if (!existing || existing.isDeleted) return null;

  return commitLocalEntityMutation(
    db.clientRelations,
    "client_relation",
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

export async function softDeleteClientRelation(
  ctx: WriteMetadataContext,
  clientId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.clientRelations.get(clientId);
  if (!existing || existing.isDeleted) return;

  await commitLocalEntityMutation(
    db.clientRelations,
    "client_relation",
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

/**
 * Adds a real Client Dog strictly under `ownershipGroup: "client_dogs"` and links
 * its UUID into the selected `clientRelation.dogIds` without duplicating records.
 */
export async function addDogForClient(
  ctx: WriteMetadataContext,
  params: {
    readonly clientId: string;
    readonly name: string;
    readonly breed: string;
    readonly sex: DogSex;
    readonly dateOfBirthIso?: string | null;
    readonly ageYearsOverride?: number | null;
  },
): Promise<DogRecord> {
  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();
  const dog: DogRecord = {
    ...createBaseFields(ctx, nowIso),
    name: params.name.trim(),
    breed: params.breed.trim() || "Mixed",
    sex: params.sex,
    dateOfBirthIso: params.dateOfBirthIso ?? null,
    ageYearsOverride: params.ageYearsOverride ?? null,
    ownershipGroup: "client_dogs",
    thumbnailMediaId: null,
    coverMediaId: null,
    isMemorial: false,
    healthSummaryCache: null,
  };

  const savedDog = await commitLocalEntityMutation(
    db.dogs,
    "dog",
    dog,
    "create",
    1,
  );

  const client = await db.clientRelations.get(params.clientId);
  if (client && !client.isDeleted) {
    await commitLocalEntityMutation(
      db.clientRelations,
      "client_relation",
      {
        ...client,
        dogIds: [...new Set([...client.dogIds, savedDog.id])],
        lastModifiedByDeviceId: ctx.deviceId,
      },
      "update",
      1,
    );
  }

  return savedDog;
}

export async function upsertTrainerNote(
  ctx: WriteMetadataContext,
  input: {
    readonly id?: string;
    readonly clientId: string;
    readonly dogId?: string | null;
    readonly sessionId?: string | null;
    readonly category: TrainerNoteCategory;
    readonly title: string;
    readonly content: string;
    readonly isPinned?: boolean;
    readonly attachmentMediaIds?: readonly string[];
  },
): Promise<TrainerNoteRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.trainerNotes.get(input.id) : undefined;
  const nowIso = new Date().toISOString();

  const record: TrainerNoteRecord = existing
    ? {
        ...existing,
        dogId: input.dogId !== undefined ? input.dogId : existing.dogId,
        sessionId:
          input.sessionId !== undefined ? input.sessionId : existing.sessionId,
        category: input.category,
        title: input.title.trim(),
        content: input.content.trim(),
        isPinned:
          input.isPinned !== undefined ? input.isPinned : existing.isPinned,
        attachmentMediaIds:
          input.attachmentMediaIds !== undefined
            ? [...new Set(input.attachmentMediaIds)]
            : existing.attachmentMediaIds,
        isPrivate: true,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        clientId: input.clientId,
        dogId: input.dogId ?? null,
        sessionId: input.sessionId ?? null,
        category: input.category,
        title: input.title.trim(),
        content: input.content.trim(),
        isPinned: Boolean(input.isPinned),
        attachmentMediaIds: [...new Set(input.attachmentMediaIds ?? [])],
        isPrivate: true,
      };

  return commitLocalEntityMutation(
    db.trainerNotes,
    "trainer_note",
    record,
    existing ? "update" : "create",
    2,
  );
}

export async function togglePinTrainerNote(
  ctx: WriteMetadataContext,
  noteId: string,
): Promise<TrainerNoteRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.trainerNotes.get(noteId);
  if (!existing || existing.isDeleted) return null;

  return commitLocalEntityMutation(
    db.trainerNotes,
    "trainer_note",
    {
      ...existing,
      isPinned: !existing.isPinned,
      isPrivate: true as const,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

export async function softDeleteTrainerNote(
  ctx: WriteMetadataContext,
  noteId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.trainerNotes.get(noteId);
  if (!existing || existing.isDeleted) return;

  await commitLocalEntityMutation(
    db.trainerNotes,
    "trainer_note",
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

export interface UpsertHomeworkInput {
  readonly id?: string;
  readonly clientId: string;
  readonly dogId: string;
  readonly dogIds?: readonly string[];
  readonly title: string;
  readonly instructions: string;
  readonly frequencyNote?: string | null;
  readonly progressStatus?: HomeworkProgressStatus;
  readonly dueDateIso?: string | null;
  readonly priority?: GoalPriority | null;
  readonly linkedRefs?: readonly GoalLinkedRecordRef[];
  readonly mediaIds?: readonly string[];
  readonly isDraft: boolean;
}

export async function upsertHomework(
  ctx: WriteMetadataContext,
  input: UpsertHomeworkInput,
): Promise<HomeworkRecord> {
  const db = getUlvenikDb();
  const existing = input.id
    ? await db.homeworkAssignments.get(input.id)
    : undefined;
  const nowIso = new Date().toISOString();

  const resolvedDogIds = [
    ...new Set([input.dogId, ...(input.dogIds ?? [])].filter(Boolean)),
  ];

  const record: HomeworkRecord = existing
    ? {
        ...existing,
        dogId: input.dogId,
        dogIds: resolvedDogIds,
        title: input.title.trim(),
        instructions: input.instructions.trim(),
        frequencyNote:
          input.frequencyNote !== undefined
            ? input.frequencyNote?.trim() || null
            : existing.frequencyNote,
        progressStatus: input.progressStatus ?? existing.progressStatus,
        dueDateIso:
          input.dueDateIso !== undefined
            ? input.dueDateIso
            : existing.dueDateIso,
        priority:
          input.priority !== undefined ? input.priority : existing.priority,
        linkedRefs:
          input.linkedRefs !== undefined
            ? input.linkedRefs
            : existing.linkedRefs,
        mediaIds:
          input.mediaIds !== undefined
            ? [...new Set(input.mediaIds)]
            : existing.mediaIds,
        isDraft: input.isDraft,
        isSentToClient: input.isDraft ? existing.isSentToClient : true,
        sentAtIso: !input.isDraft
          ? existing.sentAtIso ?? nowIso
          : existing.sentAtIso,
        deliveryStatus: input.isDraft ? "draft" : "sent",
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        clientId: input.clientId,
        dogId: input.dogId,
        dogIds: resolvedDogIds,
        title: input.title.trim(),
        instructions: input.instructions.trim(),
        frequencyNote: input.frequencyNote?.trim() || null,
        progressStatus: input.progressStatus ?? "not_started",
        dueDateIso: input.dueDateIso ?? null,
        priority: input.priority ?? null,
        linkedRefs: input.linkedRefs ?? [],
        mediaIds: [...new Set(input.mediaIds ?? [])],
        isDraft: input.isDraft,
        isSentToClient: !input.isDraft,
        sentAtIso: input.isDraft ? null : nowIso,
        deliveryStatus: input.isDraft ? "draft" : "sent",
        submittedAtIso: null,
        completedAtIso: null,
        clientUpdateNotes: null,
      };

  const saved = await commitLocalEntityMutation(
    db.homeworkAssignments,
    "homework",
    record,
    existing ? "update" : "create",
    1,
  );

  // Touch client lastActivityAtIso cleanly
  if (!input.isDraft) {
    const client = await db.clientRelations.get(input.clientId);
    if (client && !client.isDeleted) {
      await commitLocalEntityMutation(
        db.clientRelations,
        "client_relation",
        {
          ...client,
          lastActivityAtIso: nowIso,
          lastModifiedByDeviceId: ctx.deviceId,
        },
        "update",
        3,
      );
    }
  }

  return saved;
}

export async function updateHomeworkStatus(
  ctx: WriteMetadataContext,
  homeworkId: string,
  progressStatus: HomeworkProgressStatus,
): Promise<HomeworkRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.homeworkAssignments.get(homeworkId);
  if (!existing || existing.isDeleted) return null;
  const nowIso = new Date().toISOString();

  return commitLocalEntityMutation(
    db.homeworkAssignments,
    "homework",
    {
      ...existing,
      progressStatus,
      submittedAtIso:
        progressStatus === "awaiting_review"
          ? existing.submittedAtIso ?? nowIso
          : existing.submittedAtIso,
      completedAtIso:
        progressStatus === "completed" ? nowIso : null,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

export async function archiveHomework(
  ctx: WriteMetadataContext,
  homeworkId: string,
  archived = true,
): Promise<HomeworkRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.homeworkAssignments.get(homeworkId);
  if (!existing || existing.isDeleted) return null;

  return commitLocalEntityMutation(
    db.homeworkAssignments,
    "homework",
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

export async function softDeleteHomework(
  ctx: WriteMetadataContext,
  homeworkId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.homeworkAssignments.get(homeworkId);
  if (!existing || existing.isDeleted) return;

  await commitLocalEntityMutation(
    db.homeworkAssignments,
    "homework",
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

export async function saveClientPermissions(
  ctx: WriteMetadataContext,
  clientId: string,
  draftPermissions: ClientPermissions,
): Promise<ClientRelationRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.clientRelations.get(clientId);
  if (!existing || existing.isDeleted) return null;

  const nowIso = new Date().toISOString();
  const normalized = normalizeClientPermissions({
    ...draftPermissions,
    updatedAtIso: nowIso,
  });

  const saved = await commitLocalEntityMutation(
    db.clientRelations,
    "client_relation",
    {
      ...existing,
      permissions: normalized,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    1,
  );

  await commitLocalEntityMutation(
    db.sharingAuditEvents,
    "sharing_audit",
    {
      ...createBaseFields(ctx, nowIso),
      clientId,
      dogId: existing.dogIds[0] ?? null,
      actorLabel: "Trainer",
      recipientLabel: existing.clientName,
      recordTypeLabel: "Client Permissions",
      recordTitleSnapshot: `Preset: ${normalized.preset ?? "custom"}`,
      actionLabel: "Permissions Updated",
      previousAccess: existing.permissions.preset ?? "custom",
      newAccess: normalized.preset ?? "custom",
      occurredAtIso: nowIso,
    },
    "create",
    3,
  );

  return saved;
}

export async function shareRecordWithClient(
  ctx: WriteMetadataContext,
  input: {
    readonly clientId: string;
    readonly dogId: string;
    readonly sourceType: SharedRecordSourceType;
    readonly sourceId: string;
    readonly recordTitleSnapshot: string;
    readonly accessLevel: SharedRecordAccessLevel;
    readonly expiresAtIso?: string | null;
    readonly recipientLabel: string;
  },
): Promise<SharedRecordEntry> {
  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();

  const existing = await db.sharedRecords
    .where("clientId")
    .equals(input.clientId)
    .filter(
      (s) =>
        !s.isDeleted &&
        s.sourceType === input.sourceType &&
        s.sourceId === input.sourceId,
    )
    .first();

  const client = await db.clientRelations.get(input.clientId);
  const initialStatus =
    (client?.invitationStatus ?? "not_invited") === "pending"
      ? "invitation_pending"
      : "shared";

  const entry: SharedRecordEntry = existing
    ? {
        ...existing,
        accessLevel: input.accessLevel,
        shareStatus: initialStatus,
        expiresAtIso: input.expiresAtIso ?? null,
        revokedAtIso: null,
        sharedAtIso: nowIso,
        recordTitleSnapshot: input.recordTitleSnapshot,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        clientId: input.clientId,
        dogId: input.dogId,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        direction: "shared_with_client",
        accessLevel: input.accessLevel,
        shareStatus: initialStatus,
        expiresAtIso: input.expiresAtIso ?? null,
        sharedAtIso: nowIso,
        revokedAtIso: null,
        recordTitleSnapshot: input.recordTitleSnapshot,
      };

  const saved = await commitLocalEntityMutation(
    db.sharedRecords,
    "shared_record",
    entry,
    existing ? "update" : "create",
    2,
  );

  await commitLocalEntityMutation(
    db.sharingAuditEvents,
    "sharing_audit",
    {
      ...createBaseFields(ctx, nowIso),
      clientId: input.clientId,
      dogId: input.dogId,
      actorLabel: "Trainer",
      recipientLabel: input.recipientLabel,
      recordTypeLabel: input.sourceType,
      recordTitleSnapshot: input.recordTitleSnapshot,
      actionLabel: existing ? "Updated Shared Access" : "Shared with Client",
      previousAccess: existing?.accessLevel ?? null,
      newAccess: input.accessLevel,
      occurredAtIso: nowIso,
    },
    "create",
    3,
  );

  return saved;
}

export async function revokeSharedRecord(
  ctx: WriteMetadataContext,
  sharedRecordId: string,
  recipientLabel: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.sharedRecords.get(sharedRecordId);
  if (!existing || existing.isDeleted) return;
  const nowIso = new Date().toISOString();

  await commitLocalEntityMutation(
    db.sharedRecords,
    "shared_record",
    {
      ...existing,
      shareStatus: "revoked",
      revokedAtIso: nowIso,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );

  await commitLocalEntityMutation(
    db.sharingAuditEvents,
    "sharing_audit",
    {
      ...createBaseFields(ctx, nowIso),
      clientId: existing.clientId,
      dogId: existing.dogId,
      actorLabel: "Trainer",
      recipientLabel,
      recordTypeLabel: existing.sourceType,
      recordTitleSnapshot: existing.recordTitleSnapshot,
      actionLabel: "Access Revoked",
      previousAccess: existing.accessLevel,
      newAccess: "revoked",
      occurredAtIso: nowIso,
    },
    "create",
    3,
  );
}

function wrapReportLines(text: string, maxChars = 84): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    if (!para.trim()) {
      out.push("");
      continue;
    }
    const words = para.trim().split(/\s+/);
    let cur = "";
    for (const w of words) {
      if (!cur) cur = w;
      else if (cur.length + 1 + w.length <= maxChars) cur += ` ${w}`;
      else {
        out.push(cur);
        cur = w;
      }
    }
    if (cur) out.push(cur);
  }
  return out;
}

export interface GenerateTrainerReportInput {
  readonly client: ClientRelationRecord;
  readonly dogs: readonly DogRecord[];
  readonly dogIds: readonly string[];
  readonly title: string;
  readonly reportType: string;
  readonly startDateIso?: string | null;
  readonly endDateIso?: string | null;
  readonly includedSections: readonly string[];
  readonly recommendationsText?: string | null;
  readonly nextSessionPlanText?: string | null;
  readonly trainerProfile?: TrainerProfileRecord | null;
}

export async function generateTrainerReportPdfBytes(
  params: GenerateTrainerReportInput,
): Promise<Uint8Array> {
  const db = getUlvenikDb();
  const [sessions, goals, homework, healthRecords, notes, sharedRecords] =
    await Promise.all([
      db.sessions.filter((s) => !s.isDeleted).toArray(),
      db.goals.filter((g) => !g.isDeleted && !g.isArchived).toArray(),
      db.homeworkAssignments.filter((h) => !h.isDeleted && !h.isArchived).toArray(),
      db.healthRecords.filter((h) => !h.isDeleted && !h.isArchived).toArray(),
      db.trainerNotes.where("clientId").equals(params.client.id).toArray(),
      db.sharedRecords.where("clientId").equals(params.client.id).toArray(),
    ]);

  // Enforce strictly share-safe export excluding Private Trainer Notes
  const safeData = buildClientShareSafeReportFilter({
    permissions: params.client.permissions,
    sessions,
    notes,
    sharedRecords,
    startDateIso: params.startDateIso,
    endDateIso: params.endDateIso,
    dogIds: params.dogIds,
  });

  const dogSet = new Set(params.dogIds);
  const selectedDogs = params.dogs.filter((d) => dogSet.has(d.id));
  const selectedGoals = goals.filter(
    (g) => dogSet.has(g.dogId) && params.client.permissions.viewGoals,
  );
  const selectedHomework = homework.filter(
    (h) => h.clientId === params.client.id && !h.isDraft && dogSet.has(h.dogId),
  );
  const selectedHealth = params.client.permissions.viewHealth
    ? healthRecords.filter((h) => dogSet.has(h.dogId))
    : [];

  const pdf = await PDFDocument.create();
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdf.embedFont(StandardFonts.Helvetica);

  let page = pdf.addPage([595.28, 841.89]);
  const marginX = 48;
  let y = 795;

  const ensureSpace = (needed = 24) => {
    if (y - needed < 54) {
      page = pdf.addPage([595.28, 841.89]);
      y = 795;
    }
  };

  const drawHeading = (heading: string) => {
    ensureSpace(30);
    y -= 10;
    page.drawText(heading.toUpperCase(), {
      x: marginX,
      y,
      size: 11.5,
      font: fontBold,
      color: rgb(0.184, 0.365, 0.314),
    });
    y -= 18;
  };

  const drawText = (line: string, bold = false) => {
    for (const wrapped of wrapReportLines(line, 84)) {
      ensureSpace(16);
      page.drawText(wrapped, {
        x: marginX,
        y,
        size: 10,
        font: bold ? fontBold : fontReg,
        color: rgb(0.11, 0.11, 0.11),
      });
      y -= 14;
    }
  };

  page.drawText("ULVENIK  |  TRAINER REPORT", {
    x: marginX,
    y,
    size: 10,
    font: fontBold,
    color: rgb(0.184, 0.365, 0.314),
  });
  y -= 24;

  page.drawText(params.title || `${params.client.clientName} Progress Report`, {
    x: marginX,
    y,
    size: 19,
    font: fontBold,
    color: rgb(0.08, 0.08, 0.08),
  });
  y -= 22;

  const trainerLine = [
    params.trainerProfile?.businessName,
    params.trainerProfile?.trainerName,
  ]
    .filter(Boolean)
    .join(" · ");
  if (trainerLine) drawText(`Prepared by: ${trainerLine}`);
  drawText(`Client: ${params.client.clientName}`);
  drawText(`Report Type: ${params.reportType}`);
  drawText(
    `Dogs Included: ${
      selectedDogs.map((d) => d.name).join(", ") || "None selected"
    }`,
  );
  if (params.startDateIso || params.endDateIso) {
    drawText(
      `Period: ${params.startDateIso?.slice(0, 10) || "Start"} to ${
        params.endDateIso?.slice(0, 10) || "Present"
      }`,
    );
  }

  const sections = new Set(params.includedSections);

  if (sections.has("client_info")) {
    drawHeading("Client Information");
    drawText(`Name: ${params.client.clientName}`);
    if (params.client.clientEmail) drawText(`Email: ${params.client.clientEmail}`);
    if (params.client.phone) drawText(`Phone: ${params.client.phone}`);
  }

  if (sections.has("dog_profile")) {
    drawHeading("Client Dogs");
    if (selectedDogs.length === 0) {
      drawText("No dogs included in scope.");
    } else {
      for (const d of selectedDogs) {
        drawText(`• ${d.name} (${d.breed || "Mixed"})`, true);
      }
    }
  }

  if (sections.has("training_summary") || sections.has("sc_summary")) {
    drawHeading("Session Summary");
    const totalSec = safeData.eligibleSessions.reduce(
      (sum, s) => sum + Math.max(0, s.durationSeconds),
      0,
    );
    drawText(
      `Completed Permitted Sessions: ${safeData.eligibleSessions.length} · Combined Duration: ${
        totalSec > 0 ? formatDurationCompact(totalSec) : "0m"
      }`,
    );
    for (const s of safeData.eligibleSessions.slice(0, 20)) {
      const catLabel =
        s.category === "sc" ? "S&C" : s.category === "sport" ? "Sport" : "Training";
      drawText(
        `• ${s.originalDate.slice(0, 10)} [${catLabel}] ${s.title}${
          s.durationSeconds > 0 ? ` (${formatDurationCompact(s.durationSeconds)})` : ""
        }`,
      );
    }
  }

  if (sections.has("goals")) {
    drawHeading("Goals");
    if (selectedGoals.length === 0) {
      drawText("No goals recorded in current permission scope.");
    } else {
      for (const g of selectedGoals) {
        const status = g.completedAtIso ? "Completed" : "Active";
        drawText(`• ${g.title} — ${status}`);
      }
    }
  }

  if (sections.has("homework")) {
    drawHeading("Homework");
    if (selectedHomework.length === 0) {
      drawText("No assigned homework for the selected dogs.");
    } else {
      for (const hw of selectedHomework) {
        drawText(`• ${hw.title} (${hw.progressStatus.replace("_", " ")})`);
      }
    }
  }

  if (sections.has("health_summary") && selectedHealth.length > 0) {
    drawHeading("Permitted Health Summary");
    for (const hr of selectedHealth.slice(0, 12)) {
      drawText(`• ${hr.originalDate.slice(0, 10)}: ${hr.title}`);
    }
  }

  if (sections.has("recommendations") && params.recommendationsText?.trim()) {
    drawHeading("Recommendations");
    drawText(params.recommendationsText.trim());
  }

  if (sections.has("next_session_plan") && params.nextSessionPlanText?.trim()) {
    drawHeading("Next Session Plan");
    drawText(params.nextSessionPlanText.trim());
  }

  return pdf.save();
}

export async function createTrainerReportRecord(
  ctx: WriteMetadataContext,
  input: GenerateTrainerReportInput,
): Promise<{
  readonly report: TrainerReportRecord;
  readonly pdfBytes: Uint8Array;
}> {
  const db = getUlvenikDb();
  const pdfBytes = await generateTrainerReportPdfBytes(input);
  const nowIso = new Date().toISOString();

  const record: TrainerReportRecord = {
    ...createBaseFields(ctx, nowIso, generateRecordId()),
    clientId: input.client.id,
    dogIds: [...input.dogIds],
    title: input.title.trim() || `${input.client.clientName} Report`,
    reportType: input.reportType,
    startDateIso: input.startDateIso ?? null,
    endDateIso: input.endDateIso ?? null,
    includedSections: [...input.includedSections],
    recommendationsText: input.recommendationsText?.trim() || null,
    nextSessionPlanText: input.nextSessionPlanText?.trim() || null,
    summaryMetricsSnapshot: `${input.dogIds.length} dog(s) · Private notes excluded`,
    byteSize: pdfBytes.byteLength,
    generatedAtIso: nowIso,
    isShared: false,
    sharedWithRecipient: null,
    lastSharedAtIso: null,
  };

  const report = await commitLocalEntityMutation(
    db.trainerReports,
    "trainer_report",
    record,
    "create",
    2,
  );

  return { report, pdfBytes };
}

export async function markTrainerReportShared(
  ctx: WriteMetadataContext,
  reportId: string,
  recipientLabel: string,
): Promise<TrainerReportRecord | null> {
  const db = getUlvenikDb();
  const existing = await db.trainerReports.get(reportId);
  if (!existing || existing.isDeleted) return null;
  const nowIso = new Date().toISOString();

  return commitLocalEntityMutation(
    db.trainerReports,
    "trainer_report",
    {
      ...existing,
      isShared: true,
      sharedWithRecipient: recipientLabel,
      lastSharedAtIso: nowIso,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}
