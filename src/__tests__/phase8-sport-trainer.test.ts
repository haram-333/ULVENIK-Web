import { describe, expect, it } from "vitest";
import type {
  ClientRelationRecord,
  CompetitionRecord,
  DogRecord,
  ExerciseRecord,
  HomeworkRecord,
  SessionRecord,
  SharedRecordEntry,
  SkillRecord,
  SportRecord,
  TrainerNoteRecord,
} from "../core/db/schema";
import { computeDogSummaryStats } from "../core/domain/counting";
import {
  computeCompetitionReminderAtIso,
  computeSportProgressAnalytics,
  filterDogSports,
  partitionCompetitions,
  resolveLinkedWorkForSport,
  resolveSportItemInSession,
} from "../core/domain/sport";
import {
  buildClientShareSafeReportFilter,
  buildPresetPermissions,
  clientPermissionsEqual,
  computeTrainerWorkspaceSummary,
  normalizeClientPermissions,
  READ_ONLY_PERMISSIONS,
  resolveEligibleClientDogs,
  resolveHomeworkTimingState,
  sortAndFilterClients,
  TRAINING_HOMEWORK_PERMISSIONS,
} from "../core/domain/trainer";

const BASE = {
  ownerUserId: "user-1",
  createdAt: "2026-10-01T10:00:00Z",
  updatedAt: "2026-10-01T10:00:00Z",
  createdByDeviceId: "dev-1",
  lastModifiedByDeviceId: "dev-1",
  syncStatus: "waiting_to_sync" as const,
  version: 1,
  isArchived: false,
  isDeleted: false,
  deletedAt: null,
};

describe("Phase 8 — Sport Pack Domain Invariants", () => {
  const sportAgility: SportRecord = {
    ...BASE,
    id: "sp-agility",
    dogId: "dog-1",
    name: "Agility",
    linkedSkillIds: ["sk-1"],
    linkedExerciseIds: ["ex-1"],
  };

  const sportObedience: SportRecord = {
    ...BASE,
    id: "sp-obed",
    dogId: "dog-1",
    name: "Obedience",
    linkedSkillIds: ["sk-1"],
  };

  const coreSkill: SkillRecord = {
    ...BASE,
    id: "sk-1",
    dogId: "dog-1",
    name: "Heelwork",
    isFocusArea: false,
  };

  const coreExercise: ExerciseRecord = {
    ...BASE,
    id: "ex-1",
    dogId: "dog-1",
    skillId: "sk-1",
    name: "Figure 8 Distraction",
  };

  it("links existing Core skills & exercises across multiple sports without duplicates", () => {
    const agilityWork = resolveLinkedWorkForSport(
      sportAgility,
      [coreSkill],
      [coreExercise],
    );
    const obedWork = resolveLinkedWorkForSport(
      sportObedience,
      [coreSkill],
      [coreExercise],
    );

    expect(agilityWork.linkedSkills).toHaveLength(1);
    expect(agilityWork.linkedSkills[0].id).toBe("sk-1");
    expect(obedWork.linkedSkills[0].id).toBe("sk-1");
    expect(agilityWork.linkedExercises[0].id).toBe("ex-1");
  });

  it("keeps user-created sports isolated by dogId cleanly", () => {
    const otherDogSport: SportRecord = {
      ...BASE,
      id: "sp-other",
      dogId: "dog-2",
      name: "Dock Diving",
    };
    const filtered = filterDogSports([sportAgility, otherDogSport], "dog-1");
    expect(filtered.map((s) => s.id)).toEqual(["sp-agility"]);
  });

  it("attributes multi-sport single session duration without double-counting dog totals", () => {
    const multiSession: SessionRecord = {
      ...BASE,
      id: "sess-multi",
      dogId: "dog-1",
      category: "sport",
      title: "Mixed Agility + Obedience",
      originalDate: "2026-10-12T10:00:00Z",
      durationSeconds: 3600,
      timerUsed: false,
      trainingItems: [],
      scItems: [],
      sportItems: [
        {
          sportId: "sp-agility",
          skillIds: ["sk-1"],
          exerciseIds: ["ex-1"],
          optionalDurationSeconds: 1800,
        },
        {
          sportId: "sp-obed",
          skillIds: ["sk-1"],
          exerciseIds: [],
          optionalDurationSeconds: null,
        },
      ],
      rewardIds: [],
      equipmentIds: [],
      mediaIds: [],
      isDraft: false,
    };

    // Dog total strictly counts ONE session & 3600s
    const dogStats = computeDogSummaryStats([multiSession], [], "dog-1");
    expect(dogStats.totalSessions).toBe(1);
    expect(dogStats.totalDurationSeconds).toBe(3600);

    // Agility gets allocated 1800s; Obedience gets 0s unallocated rather than duplicating 3600s
    expect(
      resolveSportItemInSession(multiSession, "sp-agility")
        .attributedDurationSeconds,
    ).toBe(1800);
    expect(
      resolveSportItemInSession(multiSession, "sp-obed")
        .attributedDurationSeconds,
    ).toBe(0);

    const agilityAnalytics = computeSportProgressAnalytics({
      dogId: "dog-1",
      sessions: [multiSession],
      skills: [coreSkill],
      exercises: [coreExercise],
      sportId: "sp-agility",
      range: "lifetime",
    });
    expect(agilityAnalytics.totalSessions).toBe(1);
    expect(agilityAnalytics.totalDurationSeconds).toBe(1800);
    expect(agilityAnalytics.distinctWorkCount).toBe(2);
  });

  it("automatically moves past competitions into History while keeping Archived separate", () => {
    const pastComp: CompetitionRecord = {
      ...BASE,
      id: "c-past",
      dogId: "dog-1",
      sportId: "sp-agility",
      title: "Spring Open",
      originalDate: "2026-04-10T09:00:00Z",
      customScores: [{ label: "Course Time", value: "34.2s" }],
      mediaIds: [],
    };
    const futureComp: CompetitionRecord = {
      ...BASE,
      id: "c-future",
      dogId: "dog-1",
      sportId: "sp-agility",
      title: "Winter Championship",
      originalDate: "2026-12-15T09:00:00Z",
      customScores: [],
      mediaIds: [],
    };
    const archivedComp: CompetitionRecord = {
      ...pastComp,
      id: "c-arch",
      isArchived: true,
    };

    const buckets = partitionCompetitions(
      [pastComp, futureComp, archivedComp],
      new Date("2026-11-29T12:00:00Z"),
    );

    expect(buckets.upcoming.map((c) => c.id)).toEqual(["c-future"]);
    expect(buckets.history.map((c) => c.id)).toEqual(["c-past"]);
    expect(buckets.archived.map((c) => c.id)).toEqual(["c-arch"]);
    expect(
      computeCompetitionReminderAtIso({
        eventIso: "2026-12-15T09:00:00.000Z",
        leadOption: "1_day_before",
      }),
    ).toBe("2026-12-14T09:00:00.000Z");
  });
});

describe("Phase 8 — Trainer Pack Domain Invariants", () => {
  const myDog: DogRecord = {
    ...BASE,
    id: "dog-my",
    name: "Koda",
    breed: "Malinois",
    sex: "male",
    ownershipGroup: "my_dogs",
    isMemorial: false,
  };
  const clientDog: DogRecord = {
    ...BASE,
    id: "dog-client",
    name: "Milo",
    breed: "Border Collie",
    sex: "male",
    ownershipGroup: "client_dogs",
    isMemorial: false,
  };

  const clientA: ClientRelationRecord = {
    ...BASE,
    id: "cl-a",
    clientName: "Alice Mercer",
    clientEmail: "alice@example.com",
    dogIds: ["dog-client", "dog-my"], // accidentally referencing my_dogs should still be filtered out!
    assignedTrainerId: "user-1",
    isPinned: false,
    relationshipStatus: "active",
    invitationStatus: "not_invited",
    permissions: READ_ONLY_PERMISSIONS,
    privateTrainerNotes: "Private intake observation",
  };

  const clientB: ClientRelationRecord = {
    ...BASE,
    id: "cl-b",
    clientName: "Zack Holt",
    dogIds: [],
    assignedTrainerId: "user-1",
    isPinned: true,
    relationshipStatus: "active",
    invitationStatus: "pending",
    permissions: TRAINING_HOMEWORK_PERMISSIONS,
    privateTrainerNotes: "",
  };

  it("isolates eligible client dogs strictly to client_dogs and prioritizes Pinned clients", () => {
    const dogs = resolveEligibleClientDogs(clientA, [myDog, clientDog]);
    expect(dogs.map((d) => d.id)).toEqual(["dog-client"]);

    const sorted = sortAndFilterClients({
      clients: [clientA, clientB],
      dogs: [myDog, clientDog],
      homework: [],
      sessions: [],
      todayYmd: "2026-11-29",
      options: {
        searchQuery: "",
        relationshipFilter: "all",
        scheduleFilter: "all",
        flagFilter: "all",
        sortBy: "pinned_name",
      },
    });
    expect(sorted.map((c) => c.id)).toEqual(["cl-b", "cl-a"]);

    const dogSearch = sortAndFilterClients({
      clients: [clientA, clientB],
      dogs: [myDog, clientDog],
      homework: [],
      sessions: [],
      todayYmd: "2026-11-29",
      options: {
        searchQuery: "collie",
        relationshipFilter: "all",
        scheduleFilter: "all",
        flagFilter: "all",
        sortBy: "pinned_name",
      },
    });
    expect(dogSearch.map((c) => c.id)).toEqual(["cl-a"]);
  });

  it("enforces View-before-Edit dependencies and Read Only / Training & Homework presets", () => {
    const stripped = normalizeClientPermissions({
      ...TRAINING_HOMEWORK_PERMISSIONS,
      viewTraining: false,
    });
    expect(stripped.addTrainingSessions).toBe(false);
    expect(stripped.editTrainingSessions).toBe(false);
    expect(stripped.preset).toBe("custom");

    const builtReadOnly = buildPresetPermissions("read_only");
    expect(clientPermissionsEqual(builtReadOnly, READ_ONLY_PERMISSIONS)).toBe(true);
    expect(builtReadOnly.preset).toBe("read_only");
  });

  it("strictly excludes Private Trainer Notes and unpermitted categories from client-facing reports", () => {
    const privateNote: TrainerNoteRecord = {
      ...BASE,
      id: "note-1",
      clientId: "cl-a",
      category: "behaviour",
      title: "Confidential Behaviour Summary",
      content: "Never expose to client",
      isPinned: false,
      attachmentMediaIds: [],
      isPrivate: true,
    };

    const trainingSession: SessionRecord = {
      ...BASE,
      id: "s-train",
      dogId: "dog-client",
      category: "training",
      title: "Loose Lead Basics",
      originalDate: "2026-11-20T10:00:00Z",
      durationSeconds: 1800,
      timerUsed: false,
      trainingItems: [],
      scItems: [],
      sportItems: [],
      rewardIds: [],
      equipmentIds: [],
      mediaIds: [],
      isDraft: false,
    };

    const scSession: SessionRecord = {
      ...trainingSession,
      id: "s-sc",
      category: "sc",
      title: "Private Conditioning",
    };

    const revokedShare: SharedRecordEntry = {
      ...BASE,
      id: "sh-1",
      clientId: "cl-a",
      dogId: "dog-client",
      sourceType: "session",
      sourceId: "s-train",
      direction: "shared_with_client",
      accessLevel: "can_view",
      shareStatus: "revoked",
      sharedAtIso: "2026-11-21T10:00:00Z",
      recordTitleSnapshot: "Loose Lead Basics",
    };

    const safe = buildClientShareSafeReportFilter({
      permissions: { ...READ_ONLY_PERMISSIONS, viewSC: false },
      sessions: [trainingSession, scSession],
      notes: [privateNote],
      sharedRecords: [revokedShare],
      dogIds: ["dog-client"],
    });

    expect(safe.excludedPrivateNotesCount).toBe(1);
    expect(safe.eligibleSessions.map((s) => s.id)).toEqual(["s-train"]);
    expect(safe.activeSharedIds.has("s-train")).toBe(false);
  });

  it("separates homework progress from overdue timing and limits awaiting-review queue", () => {
    const hwNotStartedPastDue: HomeworkRecord = {
      ...BASE,
      id: "hw-1",
      clientId: "cl-a",
      dogId: "dog-client",
      title: "Wait At Door",
      instructions: "Hold 10 seconds",
      progressStatus: "not_started",
      dueDateIso: "2026-11-01T18:00:00Z",
      linkedRefs: [],
      mediaIds: [],
      isDraft: false,
      isSentToClient: true,
      deliveryStatus: "sent",
    };

    const hwSubmitted: HomeworkRecord = {
      ...hwNotStartedPastDue,
      id: "hw-2",
      progressStatus: "awaiting_review",
    };

    const timing = resolveHomeworkTimingState(
      hwNotStartedPastDue,
      new Date("2026-11-29T12:00:00Z"),
    );
    expect(timing.isOverdue).toBe(true);
    expect(timing.label).toBe("Not Started");

    const ws = computeTrainerWorkspaceSummary({
      clients: [clientA],
      dogs: [clientDog],
      homework: [hwNotStartedPastDue, hwSubmitted],
      sessions: [],
      todayYmd: "2026-11-29",
      now: new Date("2026-11-29T12:00:00Z"),
    });
    expect(ws.awaitingReviewHomework.map((h) => h.id)).toEqual(["hw-2"]);
    expect(ws.overdueHomework).toHaveLength(2);
  });
});
