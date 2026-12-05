import type {
  CompetitionRecord,
  ExerciseRecord,
  NotificationTimingOption,
  SessionRecord,
  SessionSportItem,
  SkillRecord,
  SportRecord,
} from "@/core/db/schema";
import {
  filterByOriginalDateRange,
  resolveCompetitionPhase,
  type AnalyticsDateRange,
} from "./counting";
import type { MonthlyMetricPoint, RankedBarItem } from "./analytics";

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const WEEKDAY_NAMES_MON_START = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

function parseUtcYmd(iso: string): {
  ymd: string;
  monthKey: string;
  monthLabel: string;
  weekdayMonIdx: number;
} | null {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  const year = dt.getUTCFullYear();
  const monthIdx = dt.getUTCMonth();
  const day = dt.getUTCDate();
  const mStr = String(monthIdx + 1).padStart(2, "0");
  const dStr = String(day).padStart(2, "0");
  const jsDay = dt.getUTCDay();
  return {
    ymd: `${year}-${mStr}-${dStr}`,
    monthKey: `${year}-${mStr}`,
    monthLabel: `${MONTH_SHORT[monthIdx]} '${String(year).slice(-2)}`,
    weekdayMonIdx: jsDay === 0 ? 6 : jsDay - 1,
  };
}

/**
 * Returns active sports belonging to a specific dog (`dogId`), preserving legacy
 * records without a dogId only if their linked skills/sessions/competitions touch that dog.
 */
export function filterDogSports(
  sports: readonly SportRecord[],
  dogId: string,
  options?: { readonly includeArchived?: boolean },
): SportRecord[] {
  return sports
    .filter((s) => {
      if (s.isDeleted) return false;
      if (!options?.includeArchived && s.isArchived) return false;
      if (s.dogId) return s.dogId === dogId;
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface LinkedSportWorkSummary {
  readonly linkedSkills: readonly SkillRecord[];
  readonly linkedExercises: readonly ExerciseRecord[];
}

/**
 * Resolves Core Skills & Exercises associated with a Sport WITHOUT creating duplicate
 * skill or exercise source records (Sport Review v29: single underlying Core record).
 */
export function resolveLinkedWorkForSport(
  sport: SportRecord,
  skills: readonly SkillRecord[],
  exercises: readonly ExerciseRecord[],
): LinkedSportWorkSummary {
  const linkedSkillIdSet = new Set(sport.linkedSkillIds ?? []);
  const linkedExerciseIdSet = new Set(sport.linkedExerciseIds ?? []);

  const linkedSkills = skills
    .filter(
      (sk) =>
        !sk.isDeleted &&
        !sk.isArchived &&
        (!sport.dogId || sk.dogId === sport.dogId) &&
        (sk.sportId === sport.id || linkedSkillIdSet.has(sk.id)),
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  const skillIds = new Set(linkedSkills.map((sk) => sk.id));

  const linkedExercises = exercises
    .filter(
      (ex) =>
        !ex.isDeleted &&
        !ex.isArchived &&
        (!sport.dogId || ex.dogId === sport.dogId) &&
        (linkedExerciseIdSet.has(ex.id) || skillIds.has(ex.skillId)),
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  return { linkedSkills, linkedExercises };
}

/**
 * Returns completed non-draft Sport sessions (`category === "sport"`) for one dog.
 * Each SessionRecord is counted strictly ONCE even when multiple sports are selected.
 */
export function getCompletedSportSessionsForDog(
  sessions: readonly SessionRecord[],
  dogId: string,
): SessionRecord[] {
  return sessions
    .filter(
      (s) =>
        s.dogId === dogId &&
        !s.isDeleted &&
        !s.isDraft &&
        !s.isScheduled &&
        s.category === "sport",
    )
    .sort((a, b) => b.originalDate.localeCompare(a.originalDate));
}

/**
 * Extracts how a single session credits a given sport.
 * When only ONE sport is selected inside a session, the session duration belongs to it.
 * When >=2 sports are selected, only an explicitly allocated `optionalDurationSeconds`
 * is credited to that sport so aggregate sums never exceed/double-count actual time.
 */
export function resolveSportItemInSession(
  session: SessionRecord,
  sportId: string,
): {
  readonly matched: boolean;
  readonly item: SessionSportItem | null;
  readonly attributedDurationSeconds: number;
} {
  const match = session.sportItems.find((item) => item.sportId === sportId) ?? null;
  if (!match) {
    return { matched: false, item: null, attributedDurationSeconds: 0 };
  }
  const multiSport = session.sportItems.length > 1;
  const allocated =
    typeof match.optionalDurationSeconds === "number" &&
    match.optionalDurationSeconds >= 0
      ? match.optionalDurationSeconds
      : multiSport
        ? 0
        : Math.max(0, session.durationSeconds);

  return {
    matched: true,
    item: match,
    attributedDurationSeconds: allocated,
  };
}

export interface SportAnalyticsBundle {
  readonly totalSessions: number;
  readonly totalDurationSeconds: number;
  readonly distinctWorkCount: number;
  readonly monthlySeries: readonly MonthlyMetricPoint[];
  readonly allTimeDailyCounts: Readonly<Record<string, number>>;
  readonly weekdayCountsMonToSun: readonly number[];
  readonly mostActiveWeekdayLabel: string | null;
  readonly rankedWorkItems: readonly RankedBarItem[];
}

export function computeSportProgressAnalytics(params: {
  readonly dogId: string;
  readonly sessions: readonly SessionRecord[];
  readonly skills: readonly SkillRecord[];
  readonly exercises: readonly ExerciseRecord[];
  readonly sportId?: string | null; // omit for aggregate Sport tab; set for single sport
  readonly range: AnalyticsDateRange;
  readonly now?: Date;
}): SportAnalyticsBundle {
  const dogSportSessions = getCompletedSportSessionsForDog(
    params.sessions,
    params.dogId,
  ).filter((s) =>
    params.sportId ? s.sportItems.some((item) => item.sportId === params.sportId) : true,
  );

  const skillMap = new Map(params.skills.map((s) => [s.id, s]));
  const exerciseMap = new Map(params.exercises.map((e) => [e.id, e]));

  const allTimeDaily = new Map<string, Set<string>>();
  for (const s of dogSportSessions) {
    const parts = parseUtcYmd(s.originalDate);
    if (!parts) continue;
    const set = allTimeDaily.get(parts.ymd) ?? new Set<string>();
    set.add(s.id);
    allTimeDaily.set(parts.ymd, set);
  }

  const allTimeDailyCounts: Record<string, number> = {};
  allTimeDaily.forEach((set, ymd) => {
    allTimeDailyCounts[ymd] = set.size;
  });

  const filtered = filterByOriginalDateRange(
    dogSportSessions,
    params.range,
    params.now,
  );

  let totalDurationSeconds = 0;
  const monthBuckets = new Map<string, { label: string; keys: Set<string> }>();
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
  const workSets = new Map<string, { label: string; sessions: Set<string> }>();

  for (const s of filtered) {
    if (params.sportId) {
      totalDurationSeconds += resolveSportItemInSession(
        s,
        params.sportId,
      ).attributedDurationSeconds;
    } else {
      totalDurationSeconds += Math.max(0, s.durationSeconds);
    }

    const parts = parseUtcYmd(s.originalDate);
    if (parts) {
      const mEntry = monthBuckets.get(parts.monthKey) ?? {
        label: parts.monthLabel,
        keys: new Set<string>(),
      };
      mEntry.keys.add(s.id);
      monthBuckets.set(parts.monthKey, mEntry);
      weekdayCounts[parts.weekdayMonIdx] += 1;
    }

    const relevantItems = params.sportId
      ? s.sportItems.filter((item) => item.sportId === params.sportId)
      : s.sportItems;

    for (const item of relevantItems) {
      for (const skId of item.skillIds) {
        const sk = skillMap.get(skId);
        const label = sk?.name ?? "Linked Skill";
        const key = `skill:${skId}`;
        const bucket = workSets.get(key) ?? { label, sessions: new Set<string>() };
        bucket.sessions.add(s.id);
        workSets.set(key, bucket);
      }
      for (const exId of item.exerciseIds) {
        const ex = exerciseMap.get(exId);
        const label = ex?.name ?? "Linked Exercise";
        const key = `exercise:${exId}`;
        const bucket = workSets.get(key) ?? { label, sessions: new Set<string>() };
        bucket.sessions.add(s.id);
        workSets.set(key, bucket);
      }
    }
  }

  const monthlySeries: MonthlyMetricPoint[] = Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, val]) => ({
      monthKey,
      label: val.label,
      count: val.keys.size,
    }));

  const maxWeek = Math.max(...weekdayCounts);
  const mostActiveWeekdayLabel =
    maxWeek > 0
      ? WEEKDAY_NAMES_MON_START[weekdayCounts.indexOf(maxWeek)] ?? null
      : null;

  const rankedWorkItems: RankedBarItem[] = Array.from(workSets.entries())
    .map(([id, val]) => ({
      id,
      label: val.label,
      sessionCount: val.sessions.size,
    }))
    .sort((a, b) => b.sessionCount - a.sessionCount || a.label.localeCompare(b.label));

  return {
    totalSessions: filtered.length,
    totalDurationSeconds,
    distinctWorkCount: rankedWorkItems.length,
    monthlySeries,
    allTimeDailyCounts,
    weekdayCountsMonToSun: weekdayCounts,
    mostActiveWeekdayLabel,
    rankedWorkItems,
  };
}

export interface CompetitionBuckets {
  readonly upcoming: readonly CompetitionRecord[];
  readonly history: readonly CompetitionRecord[];
  readonly archived: readonly CompetitionRecord[];
}

export function partitionCompetitions(
  competitions: readonly CompetitionRecord[],
  now = new Date(),
  sportId?: string | null,
): CompetitionBuckets {
  const upcoming: CompetitionRecord[] = [];
  const history: CompetitionRecord[] = [];
  const archived: CompetitionRecord[] = [];

  for (const c of competitions) {
    if (c.isDeleted) continue;
    if (sportId && c.sportId !== sportId) continue;

    const phase = resolveCompetitionPhase(c, now);
    if (phase === "archived") {
      archived.push(c);
    } else if (phase === "upcoming") {
      upcoming.push(c);
    } else {
      history.push(c);
    }
  }

  upcoming.sort((a, b) => a.originalDate.localeCompare(b.originalDate));
  history.sort((a, b) => b.originalDate.localeCompare(a.originalDate));
  archived.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return { upcoming, history, archived };
}

export function computeCompetitionReminderAtIso(params: {
  readonly eventIso: string;
  readonly leadOption: NotificationTimingOption;
  readonly customLeadMinutes?: number | null;
}): string {
  const eventMs = new Date(params.eventIso).getTime();
  if (Number.isNaN(eventMs)) return params.eventIso;

  let offsetMs = 0;
  if (params.leadOption === "1_hour_before") {
    offsetMs = 60 * 60 * 1000;
  } else if (params.leadOption === "1_day_before") {
    offsetMs = 24 * 60 * 60 * 1000;
  } else if (
    params.leadOption === "custom" &&
    typeof params.customLeadMinutes === "number" &&
    params.customLeadMinutes > 0
  ) {
    offsetMs = params.customLeadMinutes * 60 * 1000;
  }

  return new Date(eventMs - offsetMs).toISOString();
}
