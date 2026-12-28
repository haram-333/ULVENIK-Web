import type {
  CompetitionRecord,
  GoalRecord,
  SessionRecord,
} from "@/core/db/schema";

export type AnalyticsDateRange =
  | "lifetime"
  | "this_year"
  | "last_6_months"
  | "this_month";

/**
 * Filters active non-draft, non-deleted records strictly by `originalDate` (not `createdAt`).
 * Preserves backdated historical events entered prior to signup.
 */
export function filterByOriginalDateRange<
  T extends { readonly originalDate: string; readonly isDeleted: boolean },
>(records: readonly T[], range: AnalyticsDateRange, now = new Date()): readonly T[] {
  const active = records.filter((r) => !r.isDeleted);
  if (range === "lifetime") return active;

  const nowMs = now.getTime();
  let cutoffMs = 0;

  if (range === "this_year") {
    cutoffMs = Date.UTC(now.getUTCFullYear(), 0, 1);
  } else if (range === "last_6_months") {
    const sixMonthsAgo = new Date(now);
    sixMonthsAgo.setUTCMonth(sixMonthsAgo.getUTCMonth() - 6);
    cutoffMs = sixMonthsAgo.getTime();
  } else if (range === "this_month") {
    cutoffMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  }

  return active.filter((r) => {
    const t = new Date(r.originalDate).getTime();
    return !Number.isNaN(t) && t >= cutoffMs && t <= nowMs + 86_400_000;
  });
}

export function sortByOriginalDate<T extends { readonly originalDate: string }>(
  records: readonly T[],
  direction: "newest" | "oldest" = "newest",
): T[] {
  return [...records].sort((a, b) => {
    const ta = new Date(a.originalDate).getTime();
    const tb = new Date(b.originalDate).getTime();
    return direction === "newest" ? tb - ta : ta - tb;
  });
}

export interface DogSummaryStats {
  readonly totalSessions: number;
  readonly totalDurationSeconds: number;
  readonly activeGoalsCount: number;
}

/**
 * Single-Source-of-Truth Dog Overview Metrics:
 * Counts EACH completed session record ONCE — never multiplies duration or counts by
 * the number of skills, exercises, S&C activities, or sports linked inside that session.
 */
export function computeDogSummaryStats(
  sessions: readonly SessionRecord[],
  goals: readonly GoalRecord[],
  dogId: string,
): DogSummaryStats {
  const uniqueSessionIds = new Set<string>();
  let totalDurationSeconds = 0;

  for (const s of sessions) {
    if (s.dogId !== dogId || s.isDeleted || s.isDraft) continue;
    if (uniqueSessionIds.has(s.id)) continue;
    uniqueSessionIds.add(s.id);
    totalDurationSeconds += Math.max(0, s.durationSeconds);
  }

  const activeGoalsCount = goals.filter(
    (g) => g.dogId === dogId && !g.isDeleted && !g.isArchived && !g.completedAtIso,
  ).length;

  return {
    totalSessions: uniqueSessionIds.size,
    totalDurationSeconds,
    activeGoalsCount,
  };
}

export interface TrainingAnalyticsOverview {
  readonly totalSessions: number;
  readonly avgDurationMinutes: number;
  readonly sessionsPerWeek: number;
  readonly mostActiveWeekdayIndex: number | null; // 0 = Mon .. 6 = Sun
  readonly weekdayCountsMonToSun: readonly number[];
}

export function computeTrainingAnalyticsOverview(
  sessions: readonly SessionRecord[],
  now = new Date(),
): TrainingAnalyticsOverview {
  const valid = sessions.filter(
    (s) => !s.isDeleted && !s.isDraft && s.category === "training",
  );

  if (valid.length === 0) {
    return {
      totalSessions: 0,
      avgDurationMinutes: 0,
      sessionsPerWeek: 0,
      mostActiveWeekdayIndex: null,
      weekdayCountsMonToSun: [0, 0, 0, 0, 0, 0, 0],
    };
  }

  let totalSec = 0;
  let minTs = Number.POSITIVE_INFINITY;
  const weekdayBuckets = [0, 0, 0, 0, 0, 0, 0];

  for (const s of valid) {
    totalSec += Math.max(0, s.durationSeconds);
    const dt = new Date(s.originalDate);
    if (!Number.isNaN(dt.getTime())) {
      minTs = Math.min(minTs, dt.getTime());
      const jsDay = dt.getUTCDay(); // 0 Sun..6 Sat
      const monIdx = jsDay === 0 ? 6 : jsDay - 1;
      weekdayBuckets[monIdx] += 1;
    }
  }

  const maxBucket = Math.max(...weekdayBuckets);
  const mostActiveWeekdayIndex =
    maxBucket > 0 ? weekdayBuckets.indexOf(maxBucket) : null;

  const spanWeeks = Math.max(
    1,
    (now.getTime() - (Number.isFinite(minTs) ? minTs : now.getTime())) /
      (7 * 24 * 60 * 60 * 1000),
  );

  return {
    totalSessions: valid.length,
    avgDurationMinutes: Math.round(totalSec / valid.length / 60),
    sessionsPerWeek: Number((valid.length / spanWeeks).toFixed(1)),
    mostActiveWeekdayIndex,
    weekdayCountsMonToSun: weekdayBuckets,
  };
}

/**
 * Automatic Competition lifecycle transition (Sport v29 pp.34-35):
 * Competitions whose originalDate has passed transition to "history" automatically
 * while preserving explicit manual Archive.
 */
export function resolveCompetitionPhase(
  comp: CompetitionRecord,
  now = new Date(),
): "archived" | "upcoming" | "history" {
  if (comp.isArchived) return "archived";
  if (
    comp.statusOverride === "completed" ||
    comp.statusOverride === "cancelled" ||
    comp.statusOverride === "withdrawn"
  ) {
    return "history";
  }
  const dt = new Date(comp.originalDate).getTime();
  if (Number.isNaN(dt)) return "upcoming";
  return dt < now.getTime() ? "history" : "upcoming";
}

/**
 * Only explicitly opted-in linked goals advance automatically from a saved session.
 * Milestone goals & manual goals stay strictly user-controlled.
 */
export function evaluateQualifyingGoalsAfterSession(
  goals: readonly GoalRecord[],
  session: SessionRecord,
): readonly GoalRecord[] {
  if (session.isDraft || session.isDeleted) return [];

  const linkedIds = new Set<string>();
  for (const item of session.trainingItems) {
    linkedIds.add(item.skillId);
    if (item.exerciseId) linkedIds.add(item.exerciseId);
  }
  for (const item of session.scItems) {
    linkedIds.add(item.activityId);
  }
  for (const item of session.sportItems) {
    linkedIds.add(item.sportId);
    item.skillIds.forEach((id) => linkedIds.add(id));
    item.exerciseIds.forEach((id) => linkedIds.add(id));
  }

  const updated: GoalRecord[] = [];
  for (const g of goals) {
    if (
      g.dogId !== session.dogId ||
      g.isDeleted ||
      g.isArchived ||
      g.mode !== "measurable" ||
      !g.autoTrackQualifyingSessions
    ) {
      continue;
    }

    const matchesTarget =
      g.linkedRefType === "dog" ||
      (g.linkedRefId !== null &&
        g.linkedRefId !== undefined &&
        linkedIds.has(g.linkedRefId));

    if (matchesTarget) {
      const nextValue = g.currentValue + 1;
      const reachedTarget =
        typeof g.targetValue === "number" && nextValue >= g.targetValue;
      updated.push({
        ...g,
        currentValue: nextValue,
        completedAtIso: reachedTarget
          ? g.completedAtIso ?? new Date().toISOString()
          : g.completedAtIso,
      });
    }
  }
  return updated;
}
