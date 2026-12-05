import type {
  GoalCategoryKey,
  GoalLinkedRecordRef,
  GoalRecord,
  HealthRecord,
  MediaItemRecord,
  SessionRecord,
} from "@/core/db/schema";

export type ResolvedGoalStatus =
  | "active"
  | "completed"
  | "overdue"
  | "paused"
  | "archived";

export function resolveGoalStatus(
  goal: GoalRecord,
  now = new Date(),
): ResolvedGoalStatus {
  if (goal.isArchived) return "archived";
  if (goal.completedAtIso) return "completed";
  if (goal.pausedAtIso) return "paused";
  if (goal.dueDateIso) {
    const dueMs = new Date(goal.dueDateIso).getTime();
    if (!Number.isNaN(dueMs) && dueMs < now.getTime()) {
      return "overdue";
    }
  }
  return "active";
}

export function formatGoalCategoryLabel(goal: GoalRecord): string {
  if (goal.category === "custom" && goal.customCategoryLabel?.trim()) {
    return goal.customCategoryLabel.trim();
  }
  switch (goal.category) {
    case "sc":
      return "Strength & Conditioning";
    case "health":
      return "Health";
    case "sport":
      return "Sport";
    case "competition":
      return "Competition";
    case "behaviour":
      return "Behaviour";
    case "personal":
      return "Personal";
    case "custom":
      return "Custom";
    case "training":
    default:
      if (goal.linkedRefType === "sc_activity") return "Strength & Conditioning";
      if (goal.linkedRefType === "health" || goal.linkedRefType === "health_record") {
        return "Health";
      }
      if (goal.linkedRefType === "sport") return "Sport";
      return "Training";
  }
}

export function normalizeGoalLinkedRefs(
  goal: GoalRecord,
): readonly GoalLinkedRecordRef[] {
  if (goal.linkedRefs && goal.linkedRefs.length > 0) {
    return goal.linkedRefs;
  }
  if (goal.linkedRefType && goal.linkedRefId) {
    return [
      {
        refType: goal.linkedRefType,
        refId: goal.linkedRefId,
      },
    ];
  }
  return [];
}

export interface QualifyingGoalItem {
  readonly id: string;
  readonly title: string;
  readonly dateIso: string;
  readonly href: string;
}

export interface GoalLiveProgressResult {
  readonly isAutomatic: boolean;
  readonly isOpenEndedWithoutProgressBar: boolean;
  readonly currentCount: number;
  readonly targetCount: number | null;
  readonly percent: number | null;
  readonly unitLabel: string;
  readonly qualifyingItems: readonly QualifyingGoalItem[];
}

/**
 * Single-Source-of-Truth Goal Progress Evaluator (`Dogs & Goals COMPLETE pp. 2-3`):
 * - Automatic Goals count strictly factual recorded sessions/health/media items
 *   matching the goal's selected source & linked records (never simply because an item is linked).
 * - Manual Goals preserve user-controlled values and never invent percentages for open-ended goals.
 */
export function evaluateGoalLiveProgress(params: {
  readonly goal: GoalRecord;
  readonly sessions: readonly SessionRecord[];
  readonly healthRecords: readonly HealthRecord[];
  readonly mediaItems: readonly MediaItemRecord[];
}): GoalLiveProgressResult {
  const { goal, sessions, healthRecords, mediaItems } = params;
  const linkedRefs = normalizeGoalLinkedRefs(goal);
  const linkedIdSet = new Set(linkedRefs.map((r) => r.refId));

  if (!goal.autoTrackQualifyingSessions) {
    if (goal.mode === "milestone") {
      const totalMs = goal.milestones?.length ?? 0;
      if (totalMs === 0) {
        return {
          isAutomatic: false,
          isOpenEndedWithoutProgressBar: true,
          currentCount: 0,
          targetCount: null,
          percent: null,
          unitLabel: "",
          qualifyingItems: [],
        };
      }
      const doneMs = goal.milestones!.filter((m) => m.completed).length;
      return {
        isAutomatic: false,
        isOpenEndedWithoutProgressBar: false,
        currentCount: doneMs,
        targetCount: totalMs,
        percent: Math.round((doneMs / totalMs) * 100),
        unitLabel: "milestones",
        qualifyingItems: [],
      };
    }

    const target = typeof goal.targetValue === "number" && goal.targetValue > 0 ? goal.targetValue : 100;
    const curr = Math.max(0, Math.min(target, goal.currentValue));
    return {
      isAutomatic: false,
      isOpenEndedWithoutProgressBar: false,
      currentCount: curr,
      targetCount: target,
      percent: Math.round((curr / target) * 100),
      unitLabel: goal.unit ?? "%",
      qualifyingItems: [],
    };
  }

  // Automatic factual calculation
  const completedDogSessions = sessions.filter(
    (s) => s.dogId === goal.dogId && !s.isDeleted && !s.isDraft && !s.isScheduled,
  );
  const dogHealth = healthRecords.filter(
    (h) => h.dogId === goal.dogId && !h.isDeleted && !h.isArchived,
  );
  const dogMedia = mediaItems.filter(
    (m) => m.dogId === goal.dogId && !m.isDeleted && !m.isArchived,
  );

  const target =
    typeof goal.targetValue === "number" && goal.targetValue > 0
      ? goal.targetValue
      : 10;
  const source = goal.autoSource ?? inferDefaultAutoSource(goal);
  const unitLabel = goal.unit?.trim() || "Sessions";

  const qualifying: QualifyingGoalItem[] = [];

  if (
    source === "training_sessions" ||
    source === "skill_sessions" ||
    source === "exercise_sessions"
  ) {
    for (const s of completedDogSessions) {
      if (s.category !== "training") continue;
      if (linkedIdSet.size > 0) {
        const matched = s.trainingItems.some(
          (item) =>
            linkedIdSet.has(item.skillId) ||
            (item.exerciseId ? linkedIdSet.has(item.exerciseId) : false),
        );
        if (!matched) continue;
      }
      qualifying.push({
        id: s.id,
        title: s.title,
        dateIso: s.originalDate,
        href: `/sessions/${s.id}`,
      });
    }
  } else if (source === "sc_sessions" || source === "sc_activity_sessions") {
    for (const s of completedDogSessions) {
      if (s.category !== "sc") continue;
      if (linkedIdSet.size > 0) {
        const matched = s.scItems.some((item) => linkedIdSet.has(item.activityId));
        if (!matched) continue;
      }
      qualifying.push({
        id: s.id,
        title: s.title,
        dateIso: s.originalDate,
        href: `/sessions/${s.id}`,
      });
    }
  } else if (source === "sport_sessions") {
    for (const s of completedDogSessions) {
      if (s.category !== "sport") continue;
      if (linkedIdSet.size > 0) {
        const matched = s.sportItems.some(
          (item) =>
            linkedIdSet.has(item.sportId) ||
            item.skillIds.some((id) => linkedIdSet.has(id)) ||
            item.exerciseIds.some((id) => linkedIdSet.has(id)),
        );
        if (!matched) continue;
      }
      qualifying.push({
        id: s.id,
        title: s.title,
        dateIso: s.originalDate,
        href: `/sessions/${s.id}`,
      });
    }
  } else if (source === "competitions") {
    // Competitions are evaluated externally or linked by goal target; keep count explicit
  } else if (source === "weight_records") {
    for (const h of dogHealth) {
      if (h.category !== "weight") continue;
      qualifying.push({
        id: h.id,
        title: h.title,
        dateIso: h.originalDate,
        href: `/dogs/${goal.dogId}/health/records/${h.id}`,
      });
    }
  } else if (source === "health_records") {
    for (const h of dogHealth) {
      if (linkedIdSet.size > 0 && !linkedIdSet.has(h.id)) continue;
      qualifying.push({
        id: h.id,
        title: h.title,
        dateIso: h.originalDate,
        href: `/dogs/${goal.dogId}/health/records/${h.id}`,
      });
    }
  } else if (source === "photos_uploaded" || source === "videos_uploaded") {
    const targetKind = source === "photos_uploaded" ? "photo" : "video";
    for (const m of dogMedia) {
      if (m.kind !== targetKind) continue;
      qualifying.push({
        id: m.id,
        title: m.title || m.fileName,
        dateIso: m.originalDate,
        href: `/dogs/${goal.dogId}?tab=media`,
      });
    }
  }

  // Sort newest qualifying event first
  qualifying.sort((a, b) => b.dateIso.localeCompare(a.dateIso));

  const count = qualifying.length;
  const pct = Math.min(100, Math.round((count / target) * 100));

  return {
    isAutomatic: true,
    isOpenEndedWithoutProgressBar: false,
    currentCount: count,
    targetCount: target,
    percent: pct,
    unitLabel,
    qualifyingItems: qualifying,
  };
}

function inferDefaultAutoSource(goal: GoalRecord): NonNullable<GoalRecord["autoSource"]> {
  if (goal.category === "sc" || goal.linkedRefType === "sc_activity") {
    return "sc_sessions";
  }
  if (
    goal.category === "health" ||
    goal.linkedRefType === "health" ||
    goal.linkedRefType === "health_record"
  ) {
    return "health_records";
  }
  if (goal.linkedRefType === "exercise") return "exercise_sessions";
  if (goal.linkedRefType === "skill") return "skill_sessions";
  if (goal.category === "sport" || goal.linkedRefType === "sport") {
    return "sport_sessions";
  }
  return "training_sessions";
}

export function detectSimilarGoalTitle(
  goals: readonly GoalRecord[],
  dogId: string,
  candidateTitle: string,
  excludeGoalId?: string,
): GoalRecord | null {
  const clean = candidateTitle.trim().toLowerCase();
  if (!clean) return null;
  return (
    goals.find(
      (g) =>
        g.dogId === dogId &&
        !g.isDeleted &&
        !g.isArchived &&
        g.id !== excludeGoalId &&
        g.title.trim().toLowerCase() === clean,
    ) ?? null
  );
}

export const GOAL_CATEGORIES: ReadonlyArray<{
  readonly key: GoalCategoryKey;
  readonly label: string;
  readonly sportOnly?: boolean;
}> = [
  { key: "training", label: "Training" },
  { key: "sc", label: "Strength & Conditioning" },
  { key: "health", label: "Health" },
  { key: "sport", label: "Sport", sportOnly: true },
  { key: "competition", label: "Competition" },
  { key: "behaviour", label: "Behaviour" },
  { key: "personal", label: "Personal" },
  { key: "custom", label: "Custom" },
];
