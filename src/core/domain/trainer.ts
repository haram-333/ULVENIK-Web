import type {
  ClientPermissions,
  ClientRelationRecord,
  DogRecord,
  HomeworkProgressStatus,
  HomeworkRecord,
  SessionRecord,
  SharedRecordEntry,
  TrainerAccessPreset,
  TrainerNoteRecord,
} from "@/core/db/schema";

export const READ_ONLY_PERMISSIONS: ClientPermissions = {
  preset: "read_only",
  viewDogProfile: true,
  editDogProfile: false,
  changeDogPhoto: false,
  viewTraining: true,
  addTrainingSessions: false,
  editTrainingSessions: false,
  deleteTrainerSessions: false,
  viewSC: true,
  addSCSessions: false,
  editSCSessions: false,
  deleteSCSessions: false,
  viewSport: true,
  addSportSessions: false,
  editSportSessions: false,
  viewHealth: true,
  addHealthRecords: false,
  editHealthRecords: false,
  viewGoals: true,
  createGoals: false,
  editGoals: false,
  completeGoals: false,
  viewHomework: true,
  createHomework: false,
  editHomework: false,
  archiveHomework: false,
  viewMedia: true,
  uploadMedia: false,
  deleteTrainerMedia: false,
  viewTimeline: true,
  viewReports: true,
  createReports: false,
  shareRecords: false,
};

export const TRAINING_HOMEWORK_PERMISSIONS: ClientPermissions = {
  preset: "training_homework",
  viewDogProfile: true,
  editDogProfile: false,
  changeDogPhoto: false,
  viewTraining: true,
  addTrainingSessions: true,
  editTrainingSessions: true,
  deleteTrainerSessions: false,
  viewSC: true,
  addSCSessions: true,
  editSCSessions: false,
  deleteSCSessions: false,
  viewSport: true,
  addSportSessions: true,
  editSportSessions: false,
  viewHealth: true,
  addHealthRecords: false,
  editHealthRecords: false,
  viewGoals: true,
  createGoals: true,
  editGoals: true,
  completeGoals: true,
  viewHomework: true,
  createHomework: true,
  editHomework: true,
  archiveHomework: true,
  viewMedia: true,
  uploadMedia: true,
  deleteTrainerMedia: false,
  viewTimeline: true,
  viewReports: true,
  createReports: true,
  shareRecords: true,
};

export function buildPresetPermissions(
  preset: TrainerAccessPreset,
  current?: ClientPermissions,
): ClientPermissions {
  const nowIso = new Date().toISOString();
  if (preset === "read_only") {
    return { ...READ_ONLY_PERMISSIONS, updatedAtIso: nowIso };
  }
  if (preset === "training_homework") {
    return { ...TRAINING_HOMEWORK_PERMISSIONS, updatedAtIso: nowIso };
  }
  return {
    ...(current ?? READ_ONLY_PERMISSIONS),
    preset: "custom",
    updatedAtIso: nowIso,
  };
}

/**
 * Enforces rule from Permissions Spec:
 * Viewing must be enabled before Create/Edit/Delete actions inside any module.
 */
export function normalizeClientPermissions(
  draft: ClientPermissions,
): ClientPermissions {
  const viewDogProfile = Boolean(draft.viewDogProfile ?? true);
  const viewTraining = Boolean(draft.viewTraining);
  const viewSC = Boolean(draft.viewSC);
  const viewSport = Boolean(draft.viewSport ?? true);
  const viewHealth = Boolean(draft.viewHealth);
  const viewGoals = Boolean(draft.viewGoals);
  const viewHomework = Boolean(draft.viewHomework ?? true);
  const viewMedia = Boolean(draft.viewMedia);
  const viewTimeline = Boolean(draft.viewTimeline);
  const viewReports = Boolean(draft.viewReports);

  const normalized: ClientPermissions = {
    viewDogProfile,
    editDogProfile: viewDogProfile && Boolean(draft.editDogProfile),
    changeDogPhoto: viewDogProfile && Boolean(draft.changeDogPhoto),
    viewTraining,
    addTrainingSessions: viewTraining && Boolean(draft.addTrainingSessions),
    editTrainingSessions: viewTraining && Boolean(draft.editTrainingSessions),
    deleteTrainerSessions: viewTraining && Boolean(draft.deleteTrainerSessions),
    viewSC,
    addSCSessions: viewSC && Boolean(draft.addSCSessions),
    editSCSessions: viewSC && Boolean(draft.editSCSessions),
    deleteSCSessions: viewSC && Boolean(draft.deleteSCSessions),
    viewSport,
    addSportSessions: viewSport && Boolean(draft.addSportSessions),
    editSportSessions: viewSport && Boolean(draft.editSportSessions),
    viewHealth,
    addHealthRecords: viewHealth && Boolean(draft.addHealthRecords),
    editHealthRecords: viewHealth && Boolean(draft.editHealthRecords),
    viewGoals,
    createGoals: viewGoals && Boolean(draft.createGoals),
    editGoals: viewGoals && Boolean(draft.editGoals),
    completeGoals: viewGoals && Boolean(draft.completeGoals),
    viewHomework,
    createHomework: viewHomework && Boolean(draft.createHomework),
    editHomework: viewHomework && Boolean(draft.editHomework),
    archiveHomework: viewHomework && Boolean(draft.archiveHomework),
    viewMedia,
    uploadMedia: viewMedia && Boolean(draft.uploadMedia),
    deleteTrainerMedia: viewMedia && Boolean(draft.deleteTrainerMedia),
    viewTimeline,
    viewReports,
    createReports: viewReports && Boolean(draft.createReports),
    shareRecords: viewReports && Boolean(draft.shareRecords),
  };

  return {
    ...normalized,
    preset: detectPermissionPreset(normalized),
    updatedAtIso: draft.updatedAtIso ?? null,
  };
}

const PERMISSION_BOOLEAN_KEYS: readonly (keyof Omit<
  ClientPermissions,
  "preset" | "updatedAtIso"
>)[] = [
  "viewDogProfile",
  "editDogProfile",
  "changeDogPhoto",
  "viewTraining",
  "addTrainingSessions",
  "editTrainingSessions",
  "deleteTrainerSessions",
  "viewSC",
  "addSCSessions",
  "editSCSessions",
  "deleteSCSessions",
  "viewSport",
  "addSportSessions",
  "editSportSessions",
  "viewHealth",
  "addHealthRecords",
  "editHealthRecords",
  "viewGoals",
  "createGoals",
  "editGoals",
  "completeGoals",
  "viewHomework",
  "createHomework",
  "editHomework",
  "archiveHomework",
  "viewMedia",
  "uploadMedia",
  "deleteTrainerMedia",
  "viewTimeline",
  "viewReports",
  "createReports",
  "shareRecords",
];

export function clientPermissionsEqual(
  a: ClientPermissions,
  b: ClientPermissions,
): boolean {
  return PERMISSION_BOOLEAN_KEYS.every(
    (k) => Boolean(a[k]) === Boolean(b[k]),
  );
}

export function detectPermissionPreset(
  perms: ClientPermissions,
): TrainerAccessPreset {
  if (clientPermissionsEqual(perms, READ_ONLY_PERMISSIONS)) {
    return "read_only";
  }
  if (clientPermissionsEqual(perms, TRAINING_HOMEWORK_PERMISSIONS)) {
    return "training_homework";
  }
  return "custom";
}

export function formatPermissionPresetLabel(
  preset: TrainerAccessPreset | undefined,
): string {
  if (preset === "read_only") return "Read Only";
  if (preset === "training_homework") return "Training & Homework";
  return "Custom";
}

/**
 * Resolves ONLY real active client dogs owned/linked to this client (`ownershipGroup === "client_dogs"`).
 */
export function resolveEligibleClientDogs(
  client: ClientRelationRecord | null | undefined,
  allDogs: readonly DogRecord[],
): DogRecord[] {
  if (!client) return [];
  const dogIdSet = new Set(client.dogIds);
  return allDogs
    .filter(
      (d) =>
        !d.isDeleted &&
        !d.isArchived &&
        dogIdSet.has(d.id) &&
        d.ownershipGroup === "client_dogs",
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface ClientDirectoryFilterOptions {
  readonly searchQuery: string;
  readonly relationshipFilter: "all" | "active" | "inactive";
  readonly scheduleFilter: "all" | "today" | "upcoming";
  readonly flagFilter: "all" | "pinned" | "outstanding_homework" | "training_plan";
  readonly sortBy: "pinned_name" | "name_asc" | "recent_activity" | "newest";
}

export function sortAndFilterClients(params: {
  readonly clients: readonly ClientRelationRecord[];
  readonly dogs: readonly DogRecord[];
  readonly homework: readonly HomeworkRecord[];
  readonly sessions: readonly SessionRecord[];
  readonly todayYmd: string;
  readonly options: ClientDirectoryFilterOptions;
}): ClientRelationRecord[] {
  const { clients, dogs, homework, sessions, todayYmd, options } = params;
  const q = options.searchQuery.trim().toLowerCase();

  const dogById = new Map(dogs.map((d) => [d.id, d]));

  const filtered = clients.filter((c) => {
    if (c.isDeleted || c.isArchived) return false;

    const status = c.relationshipStatus ?? "active";
    if (options.relationshipFilter !== "all" && status !== options.relationshipFilter) {
      return false;
    }

    const clientDogs = c.dogIds
      .map((id) => dogById.get(id))
      .filter((d): d is DogRecord => Boolean(d && !d.isDeleted && !d.isArchived));

    if (options.scheduleFilter !== "all") {
      const clientDogIds = new Set(clientDogs.map((d) => d.id));
      const hasMatch = sessions.some((s) => {
        if (s.isDeleted || s.isDraft || !clientDogIds.has(s.dogId)) return false;
        const ymd = (s.scheduledAtIso ?? s.originalDate).slice(0, 10);
        if (options.scheduleFilter === "today") return ymd === todayYmd;
        return Boolean(s.isScheduled && s.scheduledStatus === "planned" && ymd > todayYmd);
      });
      if (!hasMatch) return false;
    }

    if (options.flagFilter === "pinned" && !c.isPinned) return false;
    if (options.flagFilter === "training_plan" && !c.hasTrainingPlan) return false;
    if (options.flagFilter === "outstanding_homework") {
      const hasOpenHw = homework.some(
        (h) =>
          h.clientId === c.id &&
          !h.isDeleted &&
          !h.isArchived &&
          !h.isDraft &&
          h.progressStatus !== "completed",
      );
      if (!hasOpenHw) return false;
    }

    if (q) {
      const haystack = [
        c.clientName,
        c.preferredName ?? "",
        c.companyName ?? "",
        c.clientEmail ?? "",
        c.phone ?? "",
        ...clientDogs.map((d) => `${d.name} ${d.breed}`),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  return filtered.sort((a, b) => {
    if (options.sortBy === "pinned_name") {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return a.clientName.localeCompare(b.clientName);
    }
    if (options.sortBy === "name_asc") {
      return a.clientName.localeCompare(b.clientName);
    }
    if (options.sortBy === "newest") {
      return b.createdAt.localeCompare(a.createdAt);
    }
    const la = a.lastActivityAtIso ?? a.updatedAt;
    const lb = b.lastActivityAtIso ?? b.updatedAt;
    return lb.localeCompare(la);
  });
}

export function resolveHomeworkTimingState(
  hw: HomeworkRecord,
  now = new Date(),
): {
  readonly isOverdue: boolean;
  readonly label: string;
} {
  if (hw.isDraft) return { isOverdue: false, label: "Draft" };
  if (hw.progressStatus === "completed") {
    return { isOverdue: false, label: "Completed" };
  }
  const isOverdue = Boolean(
    hw.dueDateIso &&
      !Number.isNaN(new Date(hw.dueDateIso).getTime()) &&
      new Date(hw.dueDateIso).getTime() < now.getTime(),
  );
  const progressLabels: Record<HomeworkProgressStatus, string> = {
    not_started: "Not Started",
    in_progress: "In Progress",
    awaiting_review: "Awaiting Review",
    completed: "Completed",
  };
  return {
    isOverdue,
    label: progressLabels[hw.progressStatus],
  };
}

/**
 * Security boundary (`Client Notes & Reports Review`):
 * Filters out all Private Trainer Notes and revoked/unpermitted records before
 * preparing any client-facing preview, shared export, or Trainer Report payload.
 */
export function buildClientShareSafeReportFilter(params: {
  readonly permissions: ClientPermissions;
  readonly sessions: readonly SessionRecord[];
  readonly notes: readonly TrainerNoteRecord[];
  readonly sharedRecords: readonly SharedRecordEntry[];
  readonly startDateIso?: string | null;
  readonly endDateIso?: string | null;
  readonly dogIds: readonly string[];
}): {
  readonly eligibleSessions: readonly SessionRecord[];
  readonly excludedPrivateNotesCount: number;
  readonly activeSharedIds: ReadonlySet<string>;
} {
  const dogSet = new Set(params.dogIds);
  const startMs = params.startDateIso ? new Date(params.startDateIso).getTime() : null;
  const endMs = params.endDateIso ? new Date(params.endDateIso).getTime() : null;

  const activeSharedIds = new Set(
    params.sharedRecords
      .filter(
        (s) =>
          !s.isDeleted &&
          s.shareStatus !== "revoked" &&
          s.shareStatus !== "access_expired",
      )
      .map((s) => s.sourceId),
  );

  const eligibleSessions = params.sessions.filter((s) => {
    if (s.isDeleted || s.isDraft || s.isScheduled) return false;
    if (!dogSet.has(s.dogId)) return false;

    if (s.category === "training" && !params.permissions.viewTraining) return false;
    if (s.category === "sc" && !params.permissions.viewSC) return false;
    if (s.category === "sport" && !(params.permissions.viewSport ?? true)) return false;

    const dtMs = new Date(s.originalDate).getTime();
    if (startMs && !Number.isNaN(startMs) && dtMs < startMs) return false;
    if (endMs && !Number.isNaN(endMs) && dtMs > endMs + 86_400_000) return false;
    return true;
  });

  // Private trainer notes are ALWAYS excluded regardless of toggle attempts.
  const excludedPrivateNotesCount = params.notes.filter((n) => !n.isDeleted).length;

  return {
    eligibleSessions: eligibleSessions.sort((a, b) =>
      b.originalDate.localeCompare(a.originalDate),
    ),
    excludedPrivateNotesCount,
    activeSharedIds,
  };
}

export interface TrainerWorkspaceSummary {
  readonly activeClientsCount: number;
  readonly clientDogsCount: number;
  readonly pendingInvitationsCount: number;
  readonly awaitingReviewHomework: readonly HomeworkRecord[];
  readonly overdueHomework: readonly HomeworkRecord[];
  readonly todaySessions: readonly SessionRecord[];
  readonly thisWeekSessionsCount: number;
  readonly recentClientSessions: readonly SessionRecord[];
}

export function computeTrainerWorkspaceSummary(params: {
  readonly clients: readonly ClientRelationRecord[];
  readonly dogs: readonly DogRecord[];
  readonly homework: readonly HomeworkRecord[];
  readonly sessions: readonly SessionRecord[];
  readonly todayYmd: string;
  readonly now?: Date;
}): TrainerWorkspaceSummary {
  const now = params.now ?? new Date();
  const activeClients = params.clients.filter(
    (c) => !c.isDeleted && !c.isArchived && (c.relationshipStatus ?? "active") === "active",
  );
  const clientDogIds = new Set<string>();
  for (const c of activeClients) {
    for (const id of c.dogIds) {
      clientDogIds.add(id);
    }
  }
  const activeClientDogs = params.dogs.filter(
    (d) =>
      !d.isDeleted &&
      !d.isArchived &&
      d.ownershipGroup === "client_dogs" &&
      clientDogIds.has(d.id),
  );
  const activeDogIdSet = new Set(activeClientDogs.map((d) => d.id));

  const awaitingReviewHomework = params.homework.filter(
    (h) =>
      !h.isDeleted &&
      !h.isArchived &&
      !h.isDraft &&
      h.progressStatus === "awaiting_review",
  );

  const overdueHomework = params.homework.filter((h) => {
    if (h.isDeleted || h.isArchived || h.isDraft) return false;
    return resolveHomeworkTimingState(h, now).isOverdue;
  });

  const clientSessions = params.sessions.filter(
    (s) => !s.isDeleted && !s.isDraft && activeDogIdSet.has(s.dogId),
  );

  const todaySessions = clientSessions
    .filter((s) => {
      const ymd = (s.scheduledAtIso ?? s.originalDate).slice(0, 10);
      return ymd === params.todayYmd;
    })
    .sort((a, b) =>
      (a.scheduledAtIso ?? a.originalDate).localeCompare(
        b.scheduledAtIso ?? b.originalDate,
      ),
    );

  const weekAgoMs = now.getTime() - 7 * 86_400_000;
  const completedClientSessions = clientSessions.filter((s) => !s.isScheduled);
  const thisWeekSessionsCount = completedClientSessions.filter((s) => {
    const t = new Date(s.originalDate).getTime();
    return !Number.isNaN(t) && t >= weekAgoMs && t <= now.getTime() + 86_400_000;
  }).length;

  const recentClientSessions = [...completedClientSessions]
    .sort((a, b) => b.originalDate.localeCompare(a.originalDate))
    .slice(0, 6);

  return {
    activeClientsCount: activeClients.length,
    clientDogsCount: activeClientDogs.length,
    pendingInvitationsCount: activeClients.filter(
      (c) => (c.invitationStatus ?? "not_invited") === "pending",
    ).length,
    awaitingReviewHomework,
    overdueHomework,
    todaySessions,
    thisWeekSessionsCount,
    recentClientSessions,
  };
}
