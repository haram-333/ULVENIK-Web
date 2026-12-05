import type {
  DistanceUnit,
  ExerciseRecord,
  SCActivityRecord,
  SCMetricKind,
  SessionRecord,
  SkillRecord,
  WeightUnit,
} from "@/core/db/schema";
import { filterByOriginalDateRange, type AnalyticsDateRange } from "./counting";

export interface MonthlyMetricPoint {
  readonly monthKey: string; // YYYY-MM
  readonly label: string; // e.g. Nov 26
  readonly count: number;
}

export interface RankedBarItem {
  readonly id: string;
  readonly label: string;
  readonly sessionCount: number;
}

export interface AnalyticsSectionData {
  readonly primaryStatLabel: string;
  readonly primaryStatValue: string;
  readonly secondaryStatLabel: string;
  readonly secondaryStatValue: string;
  readonly tertiaryStatLabel?: string;
  readonly tertiaryStatValue?: string;
  readonly quaternaryStatLabel?: string;
  readonly quaternaryStatValue?: string;
  readonly monthlySeries: readonly MonthlyMetricPoint[];
  readonly dayCountsByYmd: Readonly<Record<string, number>>;
  readonly weekdayCountsMonToSun: readonly number[]; // length 7
  readonly mostActiveWeekdayLabel: string | null;
  readonly rankingTitle?: string;
  readonly rankedItems: readonly RankedBarItem[];
}

export interface TrainingAnalyticsBundle {
  readonly overview: AnalyticsSectionData;
  readonly skills: AnalyticsSectionData;
  readonly exercises: AnalyticsSectionData;
  readonly locations: AnalyticsSectionData;
}

const WEEKDAY_NAMES_MON_START = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const WEEKDAY_SHORT_MON_START = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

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

function parseYmdParts(isoDate: string): {
  ymd: string;
  monthKey: string;
  monthLabel: string;
  weekdayMonIdx: number;
} | null {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return null;
  const year = dt.getUTCFullYear();
  const monthIdx = dt.getUTCMonth();
  const day = dt.getUTCDate();
  const monthStr = String(monthIdx + 1).padStart(2, "0");
  const dayStr = String(day).padStart(2, "0");
  const jsDay = dt.getUTCDay();
  return {
    ymd: `${year}-${monthStr}-${dayStr}`,
    monthKey: `${year}-${monthStr}`,
    monthLabel: `${MONTH_SHORT[monthIdx]} '${String(year).slice(-2)}`,
    weekdayMonIdx: jsDay === 0 ? 6 : jsDay - 1,
  };
}

function buildMonthlySeriesFromSets(
  buckets: ReadonlyMap<string, { label: string; keys: Set<string> }>,
): MonthlyMetricPoint[] {
  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([monthKey, val]) => ({
      monthKey,
      label: val.label,
      count: val.keys.size,
    }));
}

function pickMostActiveWeekday(counts: readonly number[]): {
  short: string | null;
  full: string | null;
} {
  const maxVal = Math.max(...counts);
  if (maxVal <= 0) return { short: null, full: null };
  const idx = counts.indexOf(maxVal);
  return {
    short: WEEKDAY_SHORT_MON_START[idx] ?? null,
    full: WEEKDAY_NAMES_MON_START[idx] ?? null,
  };
}

/**
 * Computes exact non-double-counted Training Analytics across Overview | Skills | Exercises | Locations.
 * Note: Calendar heatmaps also compute full lifetime daily sets so independent month arrows
 * continue showing historical months regardless of global period selection (Training Remaining Screens v34 p.9).
 */
export function computeTrainingTabAnalytics(params: {
  readonly dogId: string;
  readonly sessions: readonly SessionRecord[];
  readonly skills: readonly SkillRecord[];
  readonly exercises: readonly ExerciseRecord[];
  readonly range: AnalyticsDateRange;
  readonly now?: Date;
}): TrainingAnalyticsBundle & {
  readonly allTimeDailyOverview: Readonly<Record<string, number>>;
  readonly allTimeDailySkills: Readonly<Record<string, number>>;
  readonly allTimeDailyExercises: Readonly<Record<string, number>>;
  readonly allTimeDailyLocations: Readonly<Record<string, number>>;
} {
  const now = params.now ?? new Date();
  const dogTrainingSessions = params.sessions.filter(
    (s) =>
      s.dogId === params.dogId &&
      !s.isDeleted &&
      !s.isDraft &&
      !s.isScheduled &&
      s.category === "training",
  );

  const filtered = filterByOriginalDateRange(dogTrainingSessions, params.range, now);

  const skillNameById = new Map<string, string>();
  for (const sk of params.skills) {
    skillNameById.set(sk.id, sk.name);
  }
  const exerciseById = new Map<string, ExerciseRecord>();
  for (const ex of params.exercises) {
    exerciseById.set(ex.id, ex);
  }

  // Helper to resolve parent skill IDs and snapshots cleanly even if skill/exercise was later deleted
  const extractDistinctSkillsFromSession = (s: SessionRecord) => {
    const map = new Map<string, string>();
    for (const item of s.trainingItems) {
      if (item.skillId) {
        map.set(
          item.skillId,
          skillNameById.get(item.skillId) ?? item.skillNameSnapshot ?? "Skill",
        );
      } else if (item.exerciseId) {
        const ex = exerciseById.get(item.exerciseId);
        if (ex?.skillId) {
          map.set(
            ex.skillId,
            skillNameById.get(ex.skillId) ?? item.skillNameSnapshot ?? "Skill",
          );
        }
      }
    }
    return map;
  };

  const extractDistinctExercisesFromSession = (s: SessionRecord) => {
    const map = new Map<string, string>();
    for (const item of s.trainingItems) {
      if (item.exerciseId) {
        const ex = exerciseById.get(item.exerciseId);
        map.set(
          item.exerciseId,
          ex?.name ?? item.exerciseNameSnapshot ?? "Exercise",
        );
      }
    }
    return map;
  };

  // All-time daily heatmap dictionaries (so independent calendar month navigation never goes blank)
  const ovDailyAll = new Map<string, Set<string>>();
  const skDailyAll = new Map<string, Set<string>>();
  const exDailyAll = new Map<string, Set<string>>();
  const locDailyAll = new Map<string, Set<string>>();

  for (const s of dogTrainingSessions) {
    const parts = parseYmdParts(s.originalDate);
    if (!parts) continue;
    const ovSet = ovDailyAll.get(parts.ymd) ?? new Set<string>();
    ovSet.add(s.id);
    ovDailyAll.set(parts.ymd, ovSet);

    const skMap = extractDistinctSkillsFromSession(s);
    if (skMap.size > 0) {
      const skSet = skDailyAll.get(parts.ymd) ?? new Set<string>();
      skMap.forEach((_, id) => skSet.add(id));
      skDailyAll.set(parts.ymd, skSet);
    }

    const exMap = extractDistinctExercisesFromSession(s);
    if (exMap.size > 0) {
      const exSet = exDailyAll.get(parts.ymd) ?? new Set<string>();
      exMap.forEach((_, id) => exSet.add(id));
      exDailyAll.set(parts.ymd, exSet);
    }

    const loc = s.locationName?.trim();
    if (loc) {
      const locSet = locDailyAll.get(parts.ymd) ?? new Set<string>();
      locSet.add(loc.toLowerCase());
      locDailyAll.set(parts.ymd, locSet);
    }
  }

  const toCountRecord = (m: ReadonlyMap<string, Set<string>>): Record<string, number> => {
    const out: Record<string, number> = {};
    m.forEach((set, key) => {
      out[key] = set.size;
    });
    return out;
  };

  // Period-filtered aggregations
  let totalSec = 0;
  let durationCount = 0;
  let minTs = Number.POSITIVE_INFINITY;

  const ovMonth = new Map<string, { label: string; keys: Set<string> }>();
  const skMonth = new Map<string, { label: string; keys: Set<string> }>();
  const exMonth = new Map<string, { label: string; keys: Set<string> }>();
  const locMonth = new Map<string, { label: string; keys: Set<string> }>();

  const ovWeekCounts = [0, 0, 0, 0, 0, 0, 0];
  const skWeekSets = Array.from({ length: 7 }, () => new Set<string>());
  const exWeekSets = Array.from({ length: 7 }, () => new Set<string>());
  const locWeekSets = Array.from({ length: 7 }, () => new Set<string>());

  const skillSessionSets = new Map<string, { label: string; sessions: Set<string> }>();
  const exSessionSets = new Map<string, { label: string; sessions: Set<string> }>();
  const locSessionSets = new Map<string, { label: string; sessions: Set<string> }>();

  const distinctSkillsPeriod = new Set<string>();
  const distinctExPeriod = new Set<string>();
  const distinctLocPeriod = new Map<string, string>(); // lower -> display label

  for (const s of filtered) {
    if (s.durationSeconds > 0) {
      totalSec += s.durationSeconds;
      durationCount += 1;
    }
    const ts = new Date(s.originalDate).getTime();
    if (!Number.isNaN(ts)) minTs = Math.min(minTs, ts);

    const parts = parseYmdParts(s.originalDate);
    if (!parts) continue;

    // Overview monthly + weekday
    const ovEntry = ovMonth.get(parts.monthKey) ?? {
      label: parts.monthLabel,
      keys: new Set<string>(),
    };
    ovEntry.keys.add(s.id);
    ovMonth.set(parts.monthKey, ovEntry);
    ovWeekCounts[parts.weekdayMonIdx] += 1;

    // Skills (each distinct skill counted once per session/month/day/weekday)
    const skMap = extractDistinctSkillsFromSession(s);
    if (skMap.size > 0) {
      const skEntry = skMonth.get(parts.monthKey) ?? {
        label: parts.monthLabel,
        keys: new Set<string>(),
      };
      skMap.forEach((label, skillId) => {
        distinctSkillsPeriod.add(skillId);
        skEntry.keys.add(skillId);
        skWeekSets[parts.weekdayMonIdx].add(skillId);

        const rank = skillSessionSets.get(skillId) ?? {
          label,
          sessions: new Set<string>(),
        };
        rank.sessions.add(s.id);
        skillSessionSets.set(skillId, rank);
      });
      skMonth.set(parts.monthKey, skEntry);
    }

    // Exercises (each distinct exercise counted once per session/month/day/weekday)
    const exMap = extractDistinctExercisesFromSession(s);
    if (exMap.size > 0) {
      const exEntry = exMonth.get(parts.monthKey) ?? {
        label: parts.monthLabel,
        keys: new Set<string>(),
      };
      exMap.forEach((label, exId) => {
        distinctExPeriod.add(exId);
        exEntry.keys.add(exId);
        exWeekSets[parts.weekdayMonIdx].add(exId);

        const rank = exSessionSets.get(exId) ?? {
          label,
          sessions: new Set<string>(),
        };
        rank.sessions.add(s.id);
        exSessionSets.set(exId, rank);
      });
      exMonth.set(parts.monthKey, exEntry);
    }

    // Explicit user-entered Location only (never inferred from GPS)
    const rawLoc = s.locationName?.trim();
    if (rawLoc) {
      const locKey = rawLoc.toLowerCase();
      if (!distinctLocPeriod.has(locKey)) distinctLocPeriod.set(locKey, rawLoc);
      const displayLoc = distinctLocPeriod.get(locKey) ?? rawLoc;

      const locEntry = locMonth.get(parts.monthKey) ?? {
        label: parts.monthLabel,
        keys: new Set<string>(),
      };
      locEntry.keys.add(locKey);
      locMonth.set(parts.monthKey, locEntry);
      locWeekSets[parts.weekdayMonIdx].add(locKey);

      const rank = locSessionSets.get(locKey) ?? {
        label: displayLoc,
        sessions: new Set<string>(),
      };
      rank.sessions.add(s.id);
      locSessionSets.set(locKey, rank);
    }
  }

  const spanWeeks = Math.max(
    1,
    (now.getTime() - (Number.isFinite(minTs) ? minTs : now.getTime())) /
      (7 * 24 * 60 * 60 * 1000),
  );
  const avgDurationMin =
    durationCount > 0 ? Math.round(totalSec / durationCount / 60) : 0;
  const sessionsPerWeek =
    filtered.length > 0 ? Number((filtered.length / spanWeeks).toFixed(1)) : 0;

  const ovBestDay = pickMostActiveWeekday(ovWeekCounts);

  const toRanked = (
    m: ReadonlyMap<string, { label: string; sessions: Set<string> }>,
  ): RankedBarItem[] =>
    Array.from(m.entries())
      .map(([id, v]) => ({ id, label: v.label, sessionCount: v.sessions.size }))
      .sort((a, b) => b.sessionCount - a.sessionCount || a.label.localeCompare(b.label));

  const rankedSkills = toRanked(skillSessionSets);
  const rankedEx = toRanked(exSessionSets);
  const rankedLoc = toRanked(locSessionSets);

  const skWeekCounts = skWeekSets.map((s) => s.size);
  const exWeekCounts = exWeekSets.map((s) => s.size);
  const locWeekCounts = locWeekSets.map((s) => s.size);

  return {
    overview: {
      primaryStatLabel: "Avg. Duration",
      primaryStatValue: filtered.length > 0 ? `${avgDurationMin}m` : "0m",
      secondaryStatLabel: "Sessions / Week",
      secondaryStatValue: String(sessionsPerWeek),
      tertiaryStatLabel: "Total Sessions",
      tertiaryStatValue: String(filtered.length),
      quaternaryStatLabel: "Most Active Day",
      quaternaryStatValue: ovBestDay.short ?? "—",
      monthlySeries: buildMonthlySeriesFromSets(ovMonth),
      dayCountsByYmd: toCountRecord(ovDailyAll),
      weekdayCountsMonToSun: ovWeekCounts,
      mostActiveWeekdayLabel: ovBestDay.full,
      rankedItems: [],
    },
    skills: {
      primaryStatLabel: "Skills Trained",
      primaryStatValue: String(distinctSkillsPeriod.size),
      secondaryStatLabel: "Most Trained Skill",
      secondaryStatValue: rankedSkills[0]?.label ?? "—",
      monthlySeries: buildMonthlySeriesFromSets(skMonth),
      dayCountsByYmd: toCountRecord(skDailyAll),
      weekdayCountsMonToSun: skWeekCounts,
      mostActiveWeekdayLabel: pickMostActiveWeekday(skWeekCounts).full,
      rankingTitle: "Most Trained Skills",
      rankedItems: rankedSkills,
    },
    exercises: {
      primaryStatLabel: "Exercises Trained",
      primaryStatValue: String(distinctExPeriod.size),
      secondaryStatLabel: "Most Trained Exercise",
      secondaryStatValue: rankedEx[0]?.label ?? "—",
      monthlySeries: buildMonthlySeriesFromSets(exMonth),
      dayCountsByYmd: toCountRecord(exDailyAll),
      weekdayCountsMonToSun: exWeekCounts,
      mostActiveWeekdayLabel: pickMostActiveWeekday(exWeekCounts).full,
      rankingTitle: "Most Trained Exercises",
      rankedItems: rankedEx,
    },
    locations: {
      primaryStatLabel: "Locations Trained",
      primaryStatValue: String(distinctLocPeriod.size),
      secondaryStatLabel: "Most Used Location",
      secondaryStatValue: rankedLoc[0]?.label ?? "—",
      monthlySeries: buildMonthlySeriesFromSets(locMonth),
      dayCountsByYmd: toCountRecord(locDailyAll),
      weekdayCountsMonToSun: locWeekCounts,
      mostActiveWeekdayLabel: pickMostActiveWeekday(locWeekCounts).full,
      rankingTitle: "Most Used Locations",
      rankedItems: rankedLoc,
    },
    allTimeDailyOverview: toCountRecord(ovDailyAll),
    allTimeDailySkills: toCountRecord(skDailyAll),
    allTimeDailyExercises: toCountRecord(exDailyAll),
    allTimeDailyLocations: toCountRecord(locDailyAll),
  };
}

export interface SCProgressReading {
  readonly sessionId: string;
  readonly sessionTitle: string;
  readonly originalDate: string;
  readonly value: number;
  readonly unitLabel: string;
}

/**
 * Computes Strength & Conditioning Analytics (`Overview | Activities | Progress`)
 * matching S&C Developer Handover v49/v53 strictly (zero double-counting, 2 overview stats only).
 */
export function computeSCAnalytics(params: {
  readonly dogId: string;
  readonly sessions: readonly SessionRecord[];
  readonly activities: readonly SCActivityRecord[];
  readonly range: AnalyticsDateRange;
  readonly now?: Date;
}): {
  readonly overviewTotalSessions: number;
  readonly overviewTotalDurationSeconds: number;
  readonly overviewMonthlySeries: readonly MonthlyMetricPoint[];
  readonly overviewDayCountsAllTime: Readonly<Record<string, number>>;
  readonly overviewWeekdayCounts: readonly number[];
  readonly overviewMostActiveWeekday: string | null;
  readonly activitiesAnalytics: AnalyticsSectionData;
} {
  const now = params.now ?? new Date();
  const dogSCSessions = params.sessions.filter(
    (s) =>
      s.dogId === params.dogId &&
      !s.isDeleted &&
      !s.isDraft &&
      !s.isScheduled &&
      s.category === "sc",
  );

  const filtered = filterByOriginalDateRange(dogSCSessions, params.range, now);
  const actNameById = new Map<string, string>();
  for (const a of params.activities) actNameById.set(a.id, a.name);

  const ovDailyAll = new Map<string, Set<string>>();
  const actDailyAll = new Map<string, Set<string>>();

  for (const s of dogSCSessions) {
    const parts = parseYmdParts(s.originalDate);
    if (!parts) continue;

    const ovSet = ovDailyAll.get(parts.ymd) ?? new Set<string>();
    ovSet.add(s.id);
    ovDailyAll.set(parts.ymd, ovSet);

    const actSet = actDailyAll.get(parts.ymd) ?? new Set<string>();
    for (const item of s.scItems) actSet.add(item.activityId);
    if (actSet.size > 0) actDailyAll.set(parts.ymd, actSet);
  }

  const toCountRecord = (m: ReadonlyMap<string, Set<string>>): Record<string, number> => {
    const out: Record<string, number> = {};
    m.forEach((set, key) => {
      out[key] = set.size;
    });
    return out;
  };

  let totalDurationSec = 0;
  const ovMonth = new Map<string, { label: string; keys: Set<string> }>();
  const actMonth = new Map<string, { label: string; keys: Set<string> }>();
  const ovWeekCounts = [0, 0, 0, 0, 0, 0, 0];
  const actWeekSets = Array.from({ length: 7 }, () => new Set<string>());
  const distinctActPeriod = new Set<string>();
  const actSessionSets = new Map<string, { label: string; sessions: Set<string> }>();

  for (const s of filtered) {
    if (s.durationSeconds > 0) totalDurationSec += s.durationSeconds;
    const parts = parseYmdParts(s.originalDate);
    if (!parts) continue;

    const ovEntry = ovMonth.get(parts.monthKey) ?? {
      label: parts.monthLabel,
      keys: new Set<string>(),
    };
    ovEntry.keys.add(s.id);
    ovMonth.set(parts.monthKey, ovEntry);
    ovWeekCounts[parts.weekdayMonIdx] += 1;

    const actEntry = actMonth.get(parts.monthKey) ?? {
      label: parts.monthLabel,
      keys: new Set<string>(),
    };
    const seenInSession = new Set<string>();
    for (const item of s.scItems) {
      if (seenInSession.has(item.activityId)) continue;
      seenInSession.add(item.activityId);
      const label =
        actNameById.get(item.activityId) ?? item.activityNameSnapshot ?? "Activity";
      distinctActPeriod.add(item.activityId);
      actEntry.keys.add(item.activityId);
      actWeekSets[parts.weekdayMonIdx].add(item.activityId);

      const rank = actSessionSets.get(item.activityId) ?? {
        label,
        sessions: new Set<string>(),
      };
      rank.sessions.add(s.id);
      actSessionSets.set(item.activityId, rank);
    }
    if (seenInSession.size > 0) actMonth.set(parts.monthKey, actEntry);
  }

  const rankedActs: RankedBarItem[] = Array.from(actSessionSets.entries())
    .map(([id, v]) => ({ id, label: v.label, sessionCount: v.sessions.size }))
    .sort((a, b) => b.sessionCount - a.sessionCount || a.label.localeCompare(b.label));
  const actWeekCounts = actWeekSets.map((set) => set.size);

  return {
    overviewTotalSessions: filtered.length,
    overviewTotalDurationSeconds: totalDurationSec,
    overviewMonthlySeries: buildMonthlySeriesFromSets(ovMonth),
    overviewDayCountsAllTime: toCountRecord(ovDailyAll),
    overviewWeekdayCounts: ovWeekCounts,
    overviewMostActiveWeekday: pickMostActiveWeekday(ovWeekCounts).full,
    activitiesAnalytics: {
      primaryStatLabel: "Activities Trained",
      primaryStatValue: String(distinctActPeriod.size),
      secondaryStatLabel: "Most Trained Activity",
      secondaryStatValue: rankedActs[0]?.label ?? "—",
      monthlySeries: buildMonthlySeriesFromSets(actMonth),
      dayCountsByYmd: toCountRecord(actDailyAll),
      weekdayCountsMonToSun: actWeekCounts,
      mostActiveWeekdayLabel: pickMostActiveWeekday(actWeekCounts).full,
      rankingTitle: "Most Trained Activities",
      rankedItems: rankedActs,
    },
  };
}

/**
 * Extracts chronological recorded S&C measurement points without mixing unlike units
 * or fabricating zeroes for unrecorded sessions (S&C Handover v53 pp.4-8).
 */
export function extractSCActivityProgressSeries(params: {
  readonly dogId: string;
  readonly sessions: readonly SessionRecord[];
  readonly activityId: string;
  readonly metricKind: SCMetricKind;
  readonly preferredUnit?: WeightUnit | DistanceUnit | null;
  readonly range: AnalyticsDateRange;
  readonly now?: Date;
}): {
  readonly readings: readonly SCProgressReading[];
  readonly availableUnits: readonly string[];
  readonly activeUnit: string;
} {
  const scSessions = params.sessions.filter(
    (s) =>
      s.dogId === params.dogId &&
      !s.isDeleted &&
      !s.isDraft &&
      !s.isScheduled &&
      s.category === "sc",
  );
  const inRange = filterByOriginalDateRange(
    scSessions,
    params.range,
    params.now ?? new Date(),
  );

  const rawPoints: SCProgressReading[] = [];
  const unitsSet = new Set<string>();

  for (const s of inRange) {
    const match = s.scItems.find((i) => i.activityId === params.activityId);
    if (!match) continue;
    const m = match.measurements;

    if (params.metricKind === "repetitions" && typeof m.repetitions === "number") {
      rawPoints.push({
        sessionId: s.id,
        sessionTitle: s.title,
        originalDate: s.originalDate,
        value: m.repetitions,
        unitLabel: "reps",
      });
      unitsSet.add("reps");
    } else if (params.metricKind === "sets" && typeof m.sets === "number") {
      rawPoints.push({
        sessionId: s.id,
        sessionTitle: s.title,
        originalDate: s.originalDate,
        value: m.sets,
        unitLabel: "sets",
      });
      unitsSet.add("sets");
    } else if (
      params.metricKind === "duration_seconds" &&
      typeof m.durationSeconds === "number"
    ) {
      rawPoints.push({
        sessionId: s.id,
        sessionTitle: s.title,
        originalDate: s.originalDate,
        value: Number((m.durationSeconds / 60).toFixed(1)),
        unitLabel: "min",
      });
      unitsSet.add("min");
    } else if (
      params.metricKind === "distance" &&
      typeof m.distanceValue === "number"
    ) {
      const unit = m.distanceUnit ?? "m";
      rawPoints.push({
        sessionId: s.id,
        sessionTitle: s.title,
        originalDate: s.originalDate,
        value: m.distanceValue,
        unitLabel: unit,
      });
      unitsSet.add(unit);
    } else if (
      params.metricKind === "resistance_weight" &&
      typeof m.weightValue === "number"
    ) {
      const unit = m.weightUnit ?? "kg";
      rawPoints.push({
        sessionId: s.id,
        sessionTitle: s.title,
        originalDate: s.originalDate,
        value: m.weightValue,
        unitLabel: unit,
      });
      unitsSet.add(unit);
    }
  }

  rawPoints.sort((a, b) => a.originalDate.localeCompare(b.originalDate));
  const availableUnits = Array.from(unitsSet).sort((a, b) => a.localeCompare(b));
  const activeUnit =
    params.preferredUnit && availableUnits.includes(params.preferredUnit)
      ? params.preferredUnit
      : (availableUnits[0] ?? "");

  // Never plot unlike units on the same series line
  const readings = activeUnit
    ? rawPoints.filter((pt) => pt.unitLabel === activeUnit)
    : [];

  return { readings, availableUnits, activeUnit };
}
