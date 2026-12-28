import type {
  CompetitionRecord,
  CoreIconActionKey,
  DogRecord,
  EquipmentRecord,
  GoalRecord,
  HealthRecord,
  LatLngPoint,
  MediaItemRecord,
  RewardRecord,
  SessionRecord,
  SmartCollectionRecord,
  TimelineAnnotationRecord,
  TimelineSourceType,
} from "@/core/db/schema";
import { resolveCompetitionPhase, sortByOriginalDate } from "@/core/domain/counting";
import {
  formatDurationCompact,
  formatRegionalDate,
  formatRegionalTime,
  getTimelineSectionHeader,
} from "@/core/domain/datetime";
import { formatGoalCategoryLabel } from "@/core/domain/goals";
import { HEALTH_CATEGORY_MAP } from "@/core/domain/health";
import { formatWeightDisplay } from "@/core/domain/units";

export type TimelineCategoryKey =
  | "training"
  | "sc"
  | "health"
  | "goal"
  | "milestone"
  | "competition";

export type TimelinePeriodPreset =
  | "lifetime"
  | "this_year"
  | "last_6_months"
  | "this_month"
  | "custom";

export interface TimelineEntry {
  readonly uid: string;
  readonly sourceType: TimelineSourceType;
  readonly sourceId: string;
  readonly categoryKey: TimelineCategoryKey;
  readonly categoryLabel: string;
  readonly dogId: string;
  readonly dogName: string;
  readonly title: string;
  readonly originalDate: string;
  readonly hasExplicitTime: boolean;
  readonly createdAt: string;
  readonly durationSeconds: number;
  readonly notes: string | null;
  readonly summaryLine: string | null;
  readonly rewardsText: string | null;
  readonly equipmentText: string | null;
  readonly searchableText: string;
  readonly mediaIds: readonly string[];
  readonly attachmentNames: readonly string[];
  readonly hasPhotoOrVideo: boolean;
  readonly hasPhoto: boolean;
  readonly hasVideo: boolean;
  readonly hasDocument: boolean;
  readonly locationLabel: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly gpsRoute: readonly LatLngPoint[] | null;
  readonly isFavourite: boolean;
  readonly isTimelineArchived: boolean;
  readonly archivedAtIso: string | null;
  readonly isOriginalDeleted: boolean;
  readonly healthCategory?: HealthRecord["category"];
  readonly goalStatus?: "active" | "completed" | "paused" | "overdue";
  readonly competitionStatus?: "upcoming" | "completed" | "withdrawn" | "cancelled";
  readonly routeHref: string;
  readonly iconAction: CoreIconActionKey;
}

export interface TimelineBuildInput {
  readonly dogs: readonly DogRecord[];
  readonly sessions: readonly SessionRecord[];
  readonly healthRecords: readonly HealthRecord[];
  readonly goals: readonly GoalRecord[];
  readonly competitions?: readonly CompetitionRecord[];
  readonly annotations: readonly TimelineAnnotationRecord[];
  readonly mediaItems: readonly MediaItemRecord[];
  readonly rewards?: readonly RewardRecord[];
  readonly equipment?: readonly EquipmentRecord[];
  readonly sportPackEnabled?: boolean;
  readonly includeTimelineArchived?: boolean;
}

export function getAuthoritativeRecordHref(
  sourceType: TimelineSourceType,
  sourceId: string,
  dogId: string,
): string {
  if (sourceType === "session") return `/sessions/${sourceId}`;
  if (sourceType === "health") return `/dogs/${dogId}/health/records/${sourceId}`;
  if (sourceType === "goal") return `/goals/${sourceId}`;
  if (sourceType === "milestone") return `/timeline/milestones/${sourceId}`;
  return `/dogs/${dogId}/sport/competitions/${sourceId}`;
}

export function hasExplicitClockTime(iso: string): boolean {
  const idx = iso.indexOf("T");
  if (idx === -1) return false;
  const tail = iso.slice(idx + 1, idx + 6);
  return /^\d{2}:\d{2}$/.test(tail);
}

function isFiniteCoordinate(
  lat: number | null | undefined,
  lng: number | null | undefined,
): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Unifies all distinct eligible Timeline records without ever duplicating linked
 * items or turning Media attachments into standalone phantom Timeline events.
 */
export function buildTimelineEntries(input: TimelineBuildInput): TimelineEntry[] {
  const dogMap = new Map(input.dogs.map((d) => [d.id, d]));
  const mediaMap = new Map(
    input.mediaItems.filter((m) => !m.isDeleted).map((m) => [m.id, m]),
  );
  const rewardMap = new Map(
    (input.rewards ?? []).filter((r) => !r.isDeleted).map((r) => [r.id, r.name]),
  );
  const equipmentMap = new Map(
    (input.equipment ?? []).filter((e) => !e.isDeleted).map((e) => [e.id, e.name]),
  );

  // Key annotations strictly by `${sourceType}:${sourceId}`
  const annotationMap = new Map<string, TimelineAnnotationRecord>();
  const milestones: TimelineAnnotationRecord[] = [];
  for (const ann of input.annotations) {
    if (ann.isDeleted) continue;
    annotationMap.set(`${ann.sourceType}:${ann.sourceId}`, ann);
    if (ann.sourceType === "milestone") {
      milestones.push(ann);
    }
  }

  const resolveMediaFlags = (ids: readonly string[]) => {
    const names: string[] = [];
    let hasPhoto = false;
    let hasVideo = false;
    let hasDocument = false;
    for (const id of ids) {
      const item = mediaMap.get(id);
      if (!item) continue;
      names.push(item.fileName);
      if (item.kind === "photo") hasPhoto = true;
      else if (item.kind === "video") hasVideo = true;
      else if (item.kind === "document") hasDocument = true;
    }
    return {
      names,
      hasPhoto,
      hasVideo,
      hasDocument,
      hasPhotoOrVideo: hasPhoto || hasVideo,
    };
  };

  const entries: TimelineEntry[] = [];
  const presentKeys = new Set<string>();

  // 1. Sessions (excluding drafts; excluding cancelled planned future placeholders)
  for (const s of input.sessions) {
    if (s.isDeleted || s.isDraft || s.isScheduled) continue;
    if (s.category === "sport" && !input.sportPackEnabled) continue;
    const key = `session:${s.id}`;
    presentKeys.add(key);
    const ann = annotationMap.get(key);
    const dogName = dogMap.get(s.dogId)?.name ?? "Unknown Dog";
    const categoryKey: TimelineCategoryKey =
      s.category === "sc"
        ? "sc"
        : s.category === "sport"
          ? "competition"
          : "training";
    const categoryLabel =
      s.category === "sc"
        ? "S&C"
        : s.category === "sport"
          ? "Sport"
          : "Training";
    const iconAction: CoreIconActionKey =
      s.category === "sc"
        ? "module.sc"
        : s.category === "sport"
          ? "module.goals"
          : "nav.training";

    const linkedNames: string[] = [];
    for (const ti of s.trainingItems) {
      if (ti.skillNameSnapshot) linkedNames.push(ti.skillNameSnapshot);
      if (ti.exerciseNameSnapshot) linkedNames.push(ti.exerciseNameSnapshot);
    }
    for (const sc of s.scItems) {
      if (sc.activityNameSnapshot) linkedNames.push(sc.activityNameSnapshot);
    }
    if (s.category === "sport" && s.sportItems.length > 0) {
      linkedNames.push(`${s.sportItems.length} sport${s.sportItems.length === 1 ? "" : "s"}`);
    }

    const mediaFlags = resolveMediaFlags(s.mediaIds);
    const rewardNames = s.rewardIds
      .map((id) => rewardMap.get(id))
      .filter((v): v is string => Boolean(v));
    const equipNames = s.equipmentIds
      .map((id) => equipmentMap.get(id))
      .filter((v): v is string => Boolean(v));

    const summaryParts: string[] = [];
    if (linkedNames.length > 0) {
      summaryParts.push(Array.from(new Set(linkedNames)).slice(0, 3).join(", "));
    }
    if (s.durationSeconds > 0) {
      summaryParts.push(formatDurationCompact(s.durationSeconds));
    }

    const lat = ann?.latitude ?? s.latitude ?? null;
    const lng = ann?.longitude ?? s.longitude ?? null;
    const loc = ann?.locationLabel ?? s.locationName ?? null;
    const gps = ann?.gpsRoute ?? s.gpsRoute ?? null;

    entries.push({
      uid: key,
      sourceType: "session",
      sourceId: s.id,
      categoryKey,
      categoryLabel,
      dogId: s.dogId,
      dogName,
      title: s.title,
      originalDate: s.originalDate,
      hasExplicitTime: hasExplicitClockTime(s.originalDate),
      createdAt: s.createdAt,
      durationSeconds: s.durationSeconds,
      notes: s.notes ?? null,
      summaryLine: summaryParts.length > 0 ? summaryParts.join(" · ") : null,
      rewardsText: rewardNames.length > 0 ? rewardNames.join(", ") : null,
      equipmentText: equipNames.length > 0 ? equipNames.join(", ") : null,
      searchableText: [
        s.title,
        s.notes ?? "",
        s.purpose ?? "",
        loc ?? "",
        ...linkedNames,
        ...mediaFlags.names,
      ]
        .join(" ")
        .toLowerCase(),
      mediaIds: s.mediaIds,
      attachmentNames: mediaFlags.names,
      hasPhotoOrVideo: mediaFlags.hasPhotoOrVideo,
      hasPhoto: mediaFlags.hasPhoto,
      hasVideo: mediaFlags.hasVideo,
      hasDocument: mediaFlags.hasDocument,
      locationLabel: loc,
      latitude: isFiniteCoordinate(lat, lng) ? lat : null,
      longitude: isFiniteCoordinate(lat, lng) ? lng : null,
      gpsRoute: gps ?? null,
      isFavourite: Boolean(ann?.isFavourite),
      isTimelineArchived: Boolean(ann?.isTimelineArchived),
      archivedAtIso: ann?.archivedAtIso ?? null,
      isOriginalDeleted: false,
      routeHref: getAuthoritativeRecordHref("session", s.id, s.dogId),
      iconAction,
    });
  }

  // 2. Health Records (excluding deleted & record-level archive)
  for (const h of input.healthRecords) {
    if (h.isDeleted || h.isArchived) continue;
    const key = `health:${h.id}`;
    presentKeys.add(key);
    const ann = annotationMap.get(key);
    const dogName = dogMap.get(h.dogId)?.name ?? "Unknown Dog";
    const meta = HEALTH_CATEGORY_MAP[h.category];
    const healthDisplayLabel =
      h.category === "vaccination" && h.details?.subType === "titre_test"
        ? "Titre Test"
        : meta.label;
    const mediaFlags = resolveMediaFlags(h.mediaIds);

    const clinicOrVet =
      h.details?.vetPractice ||
      h.details?.practitionerClinic ||
      h.details?.veterinarian ||
      null;

    let summaryLine: string = healthDisplayLabel;
    if (h.category === "weight" && typeof h.numericValue === "number") {
      const wUnit = h.unit === "lb" ? "lb" : "kg";
      summaryLine = `${healthDisplayLabel} · ${formatWeightDisplay(h.numericValue, wUnit, wUnit)}`;
    } else if (
      h.category === "body_condition" &&
      typeof h.bodyConditionScore === "number"
    ) {
      summaryLine = `${healthDisplayLabel} · BCS ${h.bodyConditionScore}/9`;
    } else if (clinicOrVet) {
      summaryLine = `${healthDisplayLabel} · ${clinicOrVet}`;
    }

    const lat = ann?.latitude ?? null;
    const lng = ann?.longitude ?? null;
    const loc = ann?.locationLabel ?? clinicOrVet ?? null;

    entries.push({
      uid: key,
      sourceType: "health",
      sourceId: h.id,
      categoryKey: "health",
      categoryLabel: "Health",
      dogId: h.dogId,
      dogName,
      title: h.title,
      originalDate: h.originalDate,
      hasExplicitTime: hasExplicitClockTime(h.originalDate),
      createdAt: h.createdAt,
      durationSeconds: 0,
      notes: h.notes ?? null,
      summaryLine,
      rewardsText: null,
      equipmentText: null,
      searchableText: [
        h.title,
        meta.label,
        h.category === "body_condition"
          ? `bcs body condition score ${h.bodyConditionScore ?? ""}`
          : "",
        h.notes ?? "",
        clinicOrVet ?? "",
        ...mediaFlags.names,
      ]
        .join(" ")
        .toLowerCase(),
      mediaIds: h.mediaIds,
      attachmentNames: mediaFlags.names,
      hasPhotoOrVideo: mediaFlags.hasPhotoOrVideo,
      hasPhoto: mediaFlags.hasPhoto,
      hasVideo: mediaFlags.hasVideo,
      hasDocument: mediaFlags.hasDocument,
      locationLabel: loc,
      latitude: isFiniteCoordinate(lat, lng) ? lat : null,
      longitude: isFiniteCoordinate(lat, lng) ? lng : null,
      gpsRoute: null,
      isFavourite: Boolean(ann?.isFavourite),
      isTimelineArchived: Boolean(ann?.isTimelineArchived),
      archivedAtIso: ann?.archivedAtIso ?? null,
      isOriginalDeleted: false,
      healthCategory: h.category,
      routeHref: getAuthoritativeRecordHref("health", h.id, h.dogId),
      iconAction: "module.health",
    });
  }

  // 3. Goals (completed date when achieved; otherwise creation date; zero invented counts)
  for (const g of input.goals) {
    if (g.isDeleted || g.isArchived) continue;
    const key = `goal:${g.id}`;
    presentKeys.add(key);
    const ann = annotationMap.get(key);
    const dogName = dogMap.get(g.dogId)?.name ?? "Unknown Dog";
    const isCompleted = Boolean(g.completedAtIso);
    const originalDate = g.completedAtIso ?? g.createdAt;

    entries.push({
      uid: key,
      sourceType: "goal",
      sourceId: g.id,
      categoryKey: "goal",
      categoryLabel: "Goals",
      dogId: g.dogId,
      dogName,
      title: g.title,
      originalDate,
      hasExplicitTime: false,
      createdAt: g.createdAt,
      durationSeconds: 0,
      notes: g.notes ?? null,
      summaryLine: isCompleted
        ? "Achieved"
        : formatGoalCategoryLabel(g),
      rewardsText: null,
      equipmentText: null,
      searchableText: [g.title, g.notes ?? "", formatGoalCategoryLabel(g)]
        .join(" ")
        .toLowerCase(),
      mediaIds: [],
      attachmentNames: [],
      hasPhotoOrVideo: false,
      hasPhoto: false,
      hasVideo: false,
      hasDocument: false,
      locationLabel: null,
      latitude: null,
      longitude: null,
      gpsRoute: null,
      isFavourite: Boolean(ann?.isFavourite),
      isTimelineArchived: Boolean(ann?.isTimelineArchived),
      archivedAtIso: ann?.archivedAtIso ?? null,
      isOriginalDeleted: false,
      goalStatus: isCompleted
        ? "completed"
        : g.pausedAtIso
          ? "paused"
          : "active",
      routeHref: getAuthoritativeRecordHref("goal", g.id, g.dogId),
      iconAction: "module.goals",
    });
  }

  // 4. Manual Milestones (user-authored milestone originals)
  for (const m of milestones) {
    if (m.isArchived && !m.isTimelineArchived) continue;
    const key = `milestone:${m.sourceId}`;
    presentKeys.add(key);
    const dogName = dogMap.get(m.dogId)?.name ?? "Unknown Dog";
    const mediaFlags = resolveMediaFlags(m.mediaIds ?? []);
    const hasCoords = isFiniteCoordinate(m.latitude, m.longitude);

    entries.push({
      uid: key,
      sourceType: "milestone",
      sourceId: m.sourceId,
      categoryKey: "milestone",
      categoryLabel: "Milestones",
      dogId: m.dogId,
      dogName,
      title: m.title ?? m.snapshotTitle ?? "Milestone",
      originalDate: m.originalDate,
      hasExplicitTime: hasExplicitClockTime(m.originalDate),
      createdAt: m.createdAt,
      durationSeconds: 0,
      notes: m.notes ?? null,
      summaryLine: m.locationLabel ? `Milestone · ${m.locationLabel}` : "Milestone",
      rewardsText: null,
      equipmentText: null,
      searchableText: [
        m.title ?? "",
        m.notes ?? "",
        m.locationLabel ?? "",
        ...mediaFlags.names,
      ]
        .join(" ")
        .toLowerCase(),
      mediaIds: m.mediaIds ?? [],
      attachmentNames: mediaFlags.names,
      hasPhotoOrVideo: mediaFlags.hasPhotoOrVideo,
      hasPhoto: mediaFlags.hasPhoto,
      hasVideo: mediaFlags.hasVideo,
      hasDocument: mediaFlags.hasDocument,
      locationLabel: m.locationLabel ?? null,
      latitude: hasCoords ? (m.latitude ?? null) : null,
      longitude: hasCoords ? (m.longitude ?? null) : null,
      gpsRoute: m.gpsRoute ?? null,
      isFavourite: Boolean(m.isFavourite),
      isTimelineArchived: Boolean(m.isTimelineArchived),
      archivedAtIso: m.archivedAtIso ?? null,
      isOriginalDeleted: false,
      routeHref: getAuthoritativeRecordHref("milestone", m.sourceId, m.dogId),
      iconAction: "module.journey",
    });
  }

  // 5. Competitions (when Sport Pack enabled or actual saved competitions exist)
  for (const c of input.competitions ?? []) {
    if (c.isDeleted || c.isArchived) continue;
    if (!input.sportPackEnabled) continue;
    const key = `competition:${c.id}`;
    presentKeys.add(key);
    const ann = annotationMap.get(key);
    const dogName = dogMap.get(c.dogId)?.name ?? "Unknown Dog";
    const mediaFlags = resolveMediaFlags(c.mediaIds);
    const lat = ann?.latitude ?? null;
    const lng = ann?.longitude ?? null;
    const loc = ann?.locationLabel ?? c.locationName ?? null;
    const firstScore = c.customScores[0]
      ? `${c.customScores[0].label}: ${c.customScores[0].value}`
      : null;

    entries.push({
      uid: key,
      sourceType: "competition",
      sourceId: c.id,
      categoryKey: "competition",
      categoryLabel: "Sport",
      dogId: c.dogId,
      dogName,
      title: c.title,
      originalDate: c.originalDate,
      hasExplicitTime: hasExplicitClockTime(c.originalDate),
      createdAt: c.createdAt,
      durationSeconds: 0,
      notes: c.notes ?? null,
      summaryLine: firstScore ?? loc,
      rewardsText: null,
      equipmentText: null,
      searchableText: [
        c.title,
        c.locationName ?? "",
        firstScore ?? "",
        c.notes ?? "",
        ...mediaFlags.names,
      ]
        .join(" ")
        .toLowerCase(),
      mediaIds: c.mediaIds,
      attachmentNames: mediaFlags.names,
      hasPhotoOrVideo: mediaFlags.hasPhotoOrVideo,
      hasPhoto: mediaFlags.hasPhoto,
      hasVideo: mediaFlags.hasVideo,
      hasDocument: mediaFlags.hasDocument,
      locationLabel: loc,
      latitude: isFiniteCoordinate(lat, lng) ? lat : null,
      longitude: isFiniteCoordinate(lat, lng) ? lng : null,
      gpsRoute: null,
      isFavourite: Boolean(ann?.isFavourite),
      isTimelineArchived: Boolean(ann?.isTimelineArchived),
      archivedAtIso: ann?.archivedAtIso ?? null,
      isOriginalDeleted: false,
      competitionStatus:
        c.statusOverride === "cancelled"
          ? "cancelled"
          : c.statusOverride === "withdrawn"
            ? "withdrawn"
            : c.statusOverride === "completed"
              ? "completed"
              : resolveCompetitionPhase(c) === "history"
                ? "completed"
                : "upcoming",
      routeHref: getAuthoritativeRecordHref("competition", c.id, c.dogId),
      iconAction: "module.goals",
    });
  }

  // 6. Leftover Timeline Archive references whose originating record was permanently deleted
  if (input.includeTimelineArchived) {
    for (const ann of input.annotations) {
      if (ann.isDeleted || !ann.isTimelineArchived || ann.sourceType === "milestone") {
        continue;
      }
      const key = `${ann.sourceType}:${ann.sourceId}`;
      if (presentKeys.has(key)) continue;

      const dogName = dogMap.get(ann.dogId)?.name ?? "Unknown Dog";
      const categoryKey: TimelineCategoryKey =
        ann.sourceType === "health"
          ? "health"
          : ann.sourceType === "goal"
            ? "goal"
            : ann.sourceType === "competition"
              ? "competition"
              : "training";

      entries.push({
        uid: key,
        sourceType: ann.sourceType,
        sourceId: ann.sourceId,
        categoryKey,
        categoryLabel: ann.snapshotSubLabel ?? categoryKey,
        dogId: ann.dogId,
        dogName,
        title: ann.snapshotTitle ?? "Original Record Deleted",
        originalDate: ann.originalDate,
        hasExplicitTime: false,
        createdAt: ann.createdAt,
        durationSeconds: 0,
        notes: null,
        summaryLine: "Original Record Deleted",
        rewardsText: null,
        equipmentText: null,
        searchableText: (ann.snapshotTitle ?? "original record deleted").toLowerCase(),
        mediaIds: [],
        attachmentNames: [],
        hasPhotoOrVideo: false,
        hasPhoto: false,
        hasVideo: false,
        hasDocument: false,
        locationLabel: null,
        latitude: null,
        longitude: null,
        gpsRoute: null,
        isFavourite: false,
        isTimelineArchived: true,
        archivedAtIso: ann.archivedAtIso ?? ann.updatedAt,
        isOriginalDeleted: true,
        routeHref: "/timeline/archive",
        iconAction: "module.history",
      });
    }
  }

  return sortByOriginalDate(entries, "newest");
}

export function isIsoInTimelinePeriod(
  isoDate: string,
  period: TimelinePeriodPreset,
  customStartYmd: string,
  customEndYmd: string,
  now = new Date(),
): boolean {
  const ymd = isoDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;

  if (period === "lifetime") return true;

  const yearNow = now.getUTCFullYear();
  const monthNow = now.getUTCMonth() + 1;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const todayYmd = `${yearNow}-${pad2(monthNow)}-${pad2(now.getUTCDate())}`;

  if (period === "this_year") {
    return ymd >= `${yearNow}-01-01` && ymd <= todayYmd;
  }
  if (period === "this_month") {
    return ymd >= `${yearNow}-${pad2(monthNow)}-01` && ymd <= todayYmd;
  }
  if (period === "last_6_months") {
    const start = new Date(Date.UTC(yearNow, now.getUTCMonth() - 5, 1));
    const startYmd = `${start.getUTCFullYear()}-${pad2(start.getUTCMonth() + 1)}-01`;
    return ymd >= startYmd && ymd <= todayYmd;
  }

  // custom inclusive
  if (customStartYmd && ymd < customStartYmd) return false;
  if (customEndYmd && ymd > customEndYmd) return false;
  return true;
}

export interface TimelineChronoGroup {
  readonly header: string;
  readonly entries: readonly TimelineEntry[];
}

export function groupEntriesByTimelineSection(
  entries: readonly TimelineEntry[],
  timeZoneIana: string,
  now = new Date(),
): TimelineChronoGroup[] {
  const groups = new Map<string, TimelineEntry[]>();
  for (const entry of entries) {
    const header = getTimelineSectionHeader(entry.originalDate, timeZoneIana, now);
    const list = groups.get(header) ?? [];
    list.push(entry);
    groups.set(header, list);
  }
  return Array.from(groups.entries()).map(([header, items]) => ({
    header,
    entries: items,
  }));
}

export interface TimelineStatBucket {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly isPartial: boolean;
}

export interface TimelineStatisticsSummary {
  readonly total: number;
  readonly granularity: "daily" | "monthly" | "yearly";
  readonly byCategory: readonly {
    readonly key: TimelineCategoryKey;
    readonly label: string;
    readonly iconAction: CoreIconActionKey;
    readonly count: number;
  }[];
  readonly buckets: readonly TimelineStatBucket[];
}

const STAT_CATEGORY_ORDER: readonly {
  readonly key: TimelineCategoryKey;
  readonly label: string;
  readonly iconAction: CoreIconActionKey;
}[] = [
  { key: "training", label: "Training", iconAction: "nav.training" },
  { key: "sc", label: "S&C", iconAction: "module.sc" },
  { key: "health", label: "Health", iconAction: "module.health" },
  { key: "goal", label: "Goals", iconAction: "module.goals" },
  { key: "milestone", label: "Milestones", iconAction: "module.journey" },
  { key: "competition", label: "Sport", iconAction: "module.goals" },
];

export function computeTimelineStats(
  entries: readonly TimelineEntry[],
  period: TimelinePeriodPreset,
  customStartYmd: string,
  customEndYmd: string,
  sportPackEnabled: boolean,
  now = new Date(),
): TimelineStatisticsSummary {
  const yearNow = now.getUTCFullYear();
  const monthNow = now.getUTCMonth() + 1;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const todayYmd = `${yearNow}-${pad2(monthNow)}-${pad2(now.getUTCDate())}`;

  const matching = entries.filter(
    (e) =>
      !e.isTimelineArchived &&
      !e.isOriginalDeleted &&
      e.originalDate.slice(0, 10) <= todayYmd &&
      e.competitionStatus !== "upcoming" &&
      isIsoInTimelinePeriod(e.originalDate, period, customStartYmd, customEndYmd, now),
  );

  const catCounts = new Map<TimelineCategoryKey, number>();
  for (const e of matching) {
    catCounts.set(e.categoryKey, (catCounts.get(e.categoryKey) ?? 0) + 1);
  }

  const byCategory = STAT_CATEGORY_ORDER.filter(
    (c) =>
      c.key !== "competition" ||
      sportPackEnabled ||
      (catCounts.get("competition") ?? 0) > 0,
  ).map((c) => ({
    ...c,
    count: catCounts.get(c.key) ?? 0,
  }));

  // Determine effective date bounds (no future buckets!)
  let minYmd = todayYmd;
  let maxYmd = todayYmd;
  if (period === "this_month") {
    minYmd = `${yearNow}-${pad2(monthNow)}-01`;
  } else if (period === "last_6_months") {
    const start = new Date(Date.UTC(yearNow, now.getUTCMonth() - 5, 1));
    minYmd = `${start.getUTCFullYear()}-${pad2(start.getUTCMonth() + 1)}-01`;
  } else if (period === "this_year") {
    minYmd = `${yearNow}-01-01`;
  } else if (period === "custom" && customStartYmd && customEndYmd) {
    minYmd = customStartYmd;
    maxYmd = customEndYmd > todayYmd ? todayYmd : customEndYmd;
  } else if (matching.length > 0) {
    const sortedAsc = [...matching].sort((a, b) =>
      a.originalDate.localeCompare(b.originalDate),
    );
    minYmd = sortedAsc[0].originalDate.slice(0, 10);
    const lastYmd = sortedAsc[sortedAsc.length - 1].originalDate.slice(0, 10);
    maxYmd = lastYmd > todayYmd ? todayYmd : lastYmd;
  }

  const startMs = Date.parse(`${minYmd}T00:00:00Z`);
  const endMs = Date.parse(`${maxYmd}T00:00:00Z`);
  const daySpan =
    Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(1, Math.round((endMs - startMs) / 86400000) + 1)
      : 31;

  const granularity: TimelineStatisticsSummary["granularity"] =
    period === "lifetime" || daySpan > 366
      ? "yearly"
      : daySpan <= 31
        ? "daily"
        : "monthly";

  const bucketMap = new Map<string, number>();
  for (const e of matching) {
    const ymd = e.originalDate.slice(0, 10);
    const key =
      granularity === "daily"
        ? ymd
        : granularity === "monthly"
          ? ymd.slice(0, 7)
          : ymd.slice(0, 4);
    bucketMap.set(key, (bucketMap.get(key) ?? 0) + 1);
  }

  const buckets: TimelineStatBucket[] = [];
  if (granularity === "daily") {
    const cur = new Date(`${minYmd}T00:00:00Z`);
    const end = new Date(`${maxYmd}T00:00:00Z`);
    while (cur <= end && buckets.length < 32) {
      const k = cur.toISOString().slice(0, 10);
      buckets.push({
        key: k,
        label: new Intl.DateTimeFormat("en-GB", {
          day: "numeric",
          month: "short",
          timeZone: "UTC",
        }).format(cur),
        count: bucketMap.get(k) ?? 0,
        isPartial: k === todayYmd,
      });
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
  } else if (granularity === "monthly") {
    const [sy, sm] = minYmd.split("-").map(Number);
    const [ey, em] = maxYmd.split("-").map(Number);
    let y = sy;
    let m = sm;
    const currentYm = `${yearNow}-${pad2(monthNow)}`;
    while ((y < ey || (y === ey && m <= em)) && buckets.length < 13) {
      const k = `${y}-${pad2(m)}`;
      const dt = new Date(Date.UTC(y, m - 1, 1));
      buckets.push({
        key: k,
        label: new Intl.DateTimeFormat("en-GB", {
          month: "short",
          year: "2-digit",
          timeZone: "UTC",
        }).format(dt),
        count: bucketMap.get(k) ?? 0,
        isPartial: k === currentYm,
      });
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
  } else {
    const sy = Number(minYmd.slice(0, 4));
    const ey = Number(maxYmd.slice(0, 4));
    for (let y = sy; y <= ey; y += 1) {
      const k = String(y);
      buckets.push({
        key: k,
        label: k,
        count: bucketMap.get(k) ?? 0,
        isPartial: y === yearNow,
      });
    }
  }

  return {
    total: matching.length,
    granularity,
    byCategory,
    buckets,
  };
}

export interface ComparePeriodRow {
  readonly key: "total" | TimelineCategoryKey;
  readonly label: string;
  readonly firstCount: number;
  readonly secondCount: number;
  readonly diff: number;
}

export interface ComparePeriodsResult {
  readonly firstDays: number;
  readonly secondDays: number;
  readonly rangesOverlap: boolean;
  readonly differentLengths: boolean;
  readonly rows: readonly ComparePeriodRow[];
  readonly firstTotal: number;
  readonly secondTotal: number;
}

function countInclusiveDays(startYmd: string, endYmd: string): number {
  const s = Date.parse(`${startYmd}T00:00:00Z`);
  const e = Date.parse(`${endYmd}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 0;
  return Math.round((e - s) / 86400000) + 1;
}

export function getDefaultCompareMonthRanges(now = new Date()): {
  readonly firstStart: string;
  readonly firstEnd: string;
  readonly secondStart: string;
  readonly secondEnd: string;
} {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth(); // 0-based current month
  const pad2 = (n: number) => String(n).padStart(2, "0");

  // Last complete month
  const firstEndDate = new Date(Date.UTC(y, m, 0));
  const firstStartDate = new Date(
    Date.UTC(firstEndDate.getUTCFullYear(), firstEndDate.getUTCMonth(), 1),
  );
  // Previous complete month
  const secondEndDate = new Date(
    Date.UTC(firstStartDate.getUTCFullYear(), firstStartDate.getUTCMonth(), 0),
  );
  const secondStartDate = new Date(
    Date.UTC(secondEndDate.getUTCFullYear(), secondEndDate.getUTCMonth(), 1),
  );

  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;

  return {
    firstStart: fmt(firstStartDate),
    firstEnd: fmt(firstEndDate),
    secondStart: fmt(secondStartDate),
    secondEnd: fmt(secondEndDate),
  };
}

export function computeComparePeriods(
  entries: readonly TimelineEntry[],
  firstStart: string,
  firstEnd: string,
  secondStart: string,
  secondEnd: string,
  categoryFilter: TimelineCategoryKey | "all",
  sportPackEnabled: boolean,
): ComparePeriodsResult {
  const active = entries.filter(
    (e) =>
      !e.isTimelineArchived &&
      !e.isOriginalDeleted &&
      (categoryFilter === "all" || e.categoryKey === categoryFilter),
  );

  const inRange = (ymd: string, start: string, end: string) =>
    Boolean(start && end && ymd >= start && ymd <= end);

  const firstList = active.filter((e) =>
    inRange(e.originalDate.slice(0, 10), firstStart, firstEnd),
  );
  const secondList = active.filter((e) =>
    inRange(e.originalDate.slice(0, 10), secondStart, secondEnd),
  );

  const countBy = (list: readonly TimelineEntry[], cat: TimelineCategoryKey) =>
    list.filter((e) => e.categoryKey === cat).length;

  const categories = STAT_CATEGORY_ORDER.filter(
    (c) =>
      (categoryFilter === "all" || categoryFilter === c.key) &&
      (c.key !== "competition" ||
        sportPackEnabled ||
        countBy(firstList, "competition") > 0 ||
        countBy(secondList, "competition") > 0),
  );

  const rows: ComparePeriodRow[] = [
    {
      key: "total",
      label: "Total Recorded Events",
      firstCount: firstList.length,
      secondCount: secondList.length,
      diff: firstList.length - secondList.length,
    },
    ...categories.map((c) => {
      const f = countBy(firstList, c.key);
      const s = countBy(secondList, c.key);
      return {
        key: c.key,
        label: c.label,
        firstCount: f,
        secondCount: s,
        diff: f - s,
      };
    }),
  ];

  const firstDays = countInclusiveDays(firstStart, firstEnd);
  const secondDays = countInclusiveDays(secondStart, secondEnd);
  const rangesOverlap =
    Boolean(firstStart && firstEnd && secondStart && secondEnd) &&
    firstStart <= secondEnd &&
    secondStart <= firstEnd;

  return {
    firstDays,
    secondDays,
    rangesOverlap,
    differentLengths: firstDays !== secondDays,
    rows,
    firstTotal: firstList.length,
    secondTotal: secondList.length,
  };
}

export interface BuiltInSmartCollectionMeta {
  readonly id: string;
  readonly group: "by_date" | "with_attachments" | "by_type" | "health";
  readonly groupLabel: string;
  readonly name: string;
  readonly helper: string;
  readonly iconAction: CoreIconActionKey;
}

export const BUILT_IN_SMART_COLLECTIONS: readonly BuiltInSmartCollectionMeta[] = [
  {
    id: "builtin_this_week",
    group: "by_date",
    groupLabel: "By Date",
    name: "This Week",
    helper: "Records with original dates in the current calendar week",
    iconAction: "module.calendar",
  },
  {
    id: "builtin_this_month",
    group: "by_date",
    groupLabel: "By Date",
    name: "This Month",
    helper: "Records with original dates in the current month and year",
    iconAction: "module.calendar",
  },
  {
    id: "builtin_last_month",
    group: "by_date",
    groupLabel: "By Date",
    name: "Last Month",
    helper: "Records from the previous calendar month",
    iconAction: "module.calendar",
  },
  {
    id: "builtin_this_year",
    group: "by_date",
    groupLabel: "By Date",
    name: "This Year",
    helper: "Records with original dates in the current calendar year",
    iconAction: "module.calendar",
  },
  {
    id: "builtin_added_recently",
    group: "by_date",
    groupLabel: "By Date",
    name: "Added Recently",
    helper: "Records created within the last 7 days, including historical entries",
    iconAction: "module.history",
  },
  {
    id: "builtin_with_photos",
    group: "with_attachments",
    groupLabel: "With Attachments",
    name: "Events with Photos",
    helper: "Distinct records with at least one photo attachment",
    iconAction: "view.card",
  },
  {
    id: "builtin_with_videos",
    group: "with_attachments",
    groupLabel: "With Attachments",
    name: "Events with Videos",
    helper: "Distinct records with at least one video attachment",
    iconAction: "action.play",
  },
  {
    id: "builtin_with_documents",
    group: "with_attachments",
    groupLabel: "With Attachments",
    name: "Events with Documents",
    helper: "Distinct records with attached files or documents",
    iconAction: "action.recordSession",
  },
  {
    id: "builtin_training",
    group: "by_type",
    groupLabel: "By Record Type",
    name: "Training Records",
    helper: "All saved Training sessions",
    iconAction: "nav.training",
  },
  {
    id: "builtin_sc",
    group: "by_type",
    groupLabel: "By Record Type",
    name: "S&C Records",
    helper: "All saved Strength & Conditioning sessions",
    iconAction: "module.sc",
  },
  {
    id: "builtin_goals",
    group: "by_type",
    groupLabel: "By Record Type",
    name: "Goals",
    helper: "Active and achieved Goals",
    iconAction: "module.goals",
  },
  {
    id: "builtin_milestones",
    group: "by_type",
    groupLabel: "By Record Type",
    name: "Milestones",
    helper: "Saved manual milestones",
    iconAction: "module.journey",
  },
  {
    id: "builtin_health",
    group: "health",
    groupLabel: "Health",
    name: "Health Records",
    helper: "All saved Health entries",
    iconAction: "module.health",
  },
  {
    id: "builtin_weight",
    group: "health",
    groupLabel: "Health",
    name: "Weight Records",
    helper: "Saved weight measurements",
    iconAction: "module.health",
  },
  {
    id: "builtin_vet_visits",
    group: "health",
    groupLabel: "Health",
    name: "Vet Visit Records",
    helper: "Saved vet visit records",
    iconAction: "module.health",
  },
];

export function matchBuiltInSmartCollection(
  builtinId: string,
  entries: readonly TimelineEntry[],
  dogId: string,
  now = new Date(),
): TimelineEntry[] {
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const yearNow = now.getUTCFullYear();
  const monthNow = now.getUTCMonth() + 1;
  const currentYm = `${yearNow}-${pad2(monthNow)}`;
  const lastMonthDate = new Date(Date.UTC(yearNow, now.getUTCMonth() - 1, 1));
  const lastYm = `${lastMonthDate.getUTCFullYear()}-${pad2(lastMonthDate.getUTCMonth() + 1)}`;

  // Monday-Sunday current week
  const dow = now.getUTCDay() === 0 ? 7 : now.getUTCDay();
  const weekStart = new Date(Date.UTC(yearNow, now.getUTCMonth(), now.getUTCDate() - (dow - 1)));
  const weekEnd = new Date(weekStart.getTime() + 6 * 86400000);
  const weekStartYmd = weekStart.toISOString().slice(0, 10);
  const weekEndYmd = weekEnd.toISOString().slice(0, 10);

  const sevenDaysAgoIso = new Date(now.getTime() - 7 * 86400000).toISOString();

  const pool = entries.filter(
    (e) =>
      e.dogId === dogId &&
      !e.isTimelineArchived &&
      !e.isOriginalDeleted,
  );

  return pool.filter((e) => {
    const origYmd = e.originalDate.slice(0, 10);
    switch (builtinId) {
      case "builtin_this_week":
        return origYmd >= weekStartYmd && origYmd <= weekEndYmd;
      case "builtin_this_month":
        return origYmd.slice(0, 7) === currentYm;
      case "builtin_last_month":
        return origYmd.slice(0, 7) === lastYm;
      case "builtin_this_year":
        return origYmd.slice(0, 4) === String(yearNow);
      case "builtin_added_recently":
        return e.createdAt >= sevenDaysAgoIso;
      case "builtin_with_photos":
        return e.hasPhoto;
      case "builtin_with_videos":
        return e.hasVideo;
      case "builtin_with_documents":
        return e.hasDocument;
      case "builtin_training":
        return e.categoryKey === "training";
      case "builtin_sc":
        return e.categoryKey === "sc";
      case "builtin_goals":
        return e.categoryKey === "goal";
      case "builtin_milestones":
        return e.categoryKey === "milestone";
      case "builtin_health":
        return e.categoryKey === "health";
      case "builtin_weight":
        return e.categoryKey === "health" && e.healthCategory === "weight";
      case "builtin_vet_visits":
        return e.categoryKey === "health" && e.healthCategory === "vet_visit";
      default:
        return false;
    }
  });
}

export function matchCustomSmartCollection(
  collection: SmartCollectionRecord,
  entries: readonly TimelineEntry[],
): TimelineEntry[] {
  return entries.filter((e) => {
    if (e.dogId !== collection.dogId || e.isTimelineArchived || e.isOriginalDeleted) {
      return false;
    }
    if (collection.recordType !== "all" && e.categoryKey !== collection.recordType) {
      return false;
    }
    if (collection.requireMedia && !e.hasPhotoOrVideo) {
      return false;
    }
    if (
      typeof collection.minDurationMinutes === "number" &&
      collection.minDurationMinutes > 0
    ) {
      if (e.durationSeconds < collection.minDurationMinutes * 60) {
        return false;
      }
    }
    return true;
  });
}

export function formatCustomCollectionRuleSummary(
  collection: Pick<
    SmartCollectionRecord,
    "recordType" | "requireMedia" | "minDurationMinutes"
  >,
): string {
  const typeLabel =
    collection.recordType === "all"
      ? "All records"
      : collection.recordType === "training"
        ? "Training records"
        : collection.recordType === "sc"
          ? "S&C records"
          : collection.recordType === "health"
            ? "Health records"
            : collection.recordType === "goal"
              ? "Goals"
              : collection.recordType === "milestone"
                ? "Milestones"
                : "Sport records";
  const parts: string[] = [typeLabel];
  if (collection.requireMedia) parts.push("with photos or videos");
  if (
    typeof collection.minDurationMinutes === "number" &&
    collection.minDurationMinutes > 0
  ) {
    parts.push(`lasting at least ${collection.minDurationMinutes} minutes`);
  }
  return parts.join(", ");
}

export interface MemoryItem {
  readonly entry: TimelineEntry;
  readonly yearsAgo: number;
  readonly section: "on_this_day" | "this_month";
  readonly anniversaryLabel: string;
}

export function findMemoryGroups(
  entries: readonly TimelineEntry[],
  dogId: string,
  now = new Date(),
  timeZoneIana = "Europe/London",
): {
  readonly onThisDay: readonly MemoryItem[];
  readonly thisMonth: readonly MemoryItem[];
  readonly availableYears: readonly number[];
  readonly totalMemories: number;
} {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZoneIana,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const nowParts = fmt.format(now).split("-").map(Number);
  const nowYear = nowParts[0];
  const nowMonth = nowParts[1];
  const nowDay = nowParts[2];

  const onThisDay: MemoryItem[] = [];
  const thisMonth: MemoryItem[] = [];
  const years = new Set<number>();

  for (const e of entries) {
    if (e.dogId !== dogId || e.isTimelineArchived || e.isOriginalDeleted) continue;
    const origDt = new Date(e.originalDate);
    if (Number.isNaN(origDt.getTime())) continue;
    const parts = fmt.format(origDt).split("-").map(Number);
    const origYear = parts[0];
    const origMonth = parts[1];
    const origDay = parts[2];

    if (origYear >= nowYear) continue;
    const yearsAgo = nowYear - origYear;
    const anniversaryLabel =
      yearsAgo === 1 ? "1 year ago" : `${yearsAgo} years ago`;

    if (origMonth === nowMonth && origDay === nowDay) {
      years.add(origYear);
      onThisDay.push({
        entry: e,
        yearsAgo,
        section: "on_this_day",
        anniversaryLabel,
      });
    } else if (origMonth === nowMonth) {
      years.add(origYear);
      thisMonth.push({
        entry: e,
        yearsAgo,
        section: "this_month",
        anniversaryLabel,
      });
    }
  }

  return {
    onThisDay,
    thisMonth,
    availableYears: Array.from(years).sort((a, b) => b - a),
    totalMemories: onThisDay.length + thisMonth.length,
  };
}

export interface LocationCluster {
  readonly key: string;
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly eventCount: number;
  readonly firstRecordedIso: string;
  readonly lastRecordedIso: string;
  readonly events: readonly TimelineEntry[];
}

export function buildLocationClusters(entries: readonly TimelineEntry[]): {
  readonly clusters: readonly LocationCluster[];
  readonly totalLocations: number;
  readonly totalMappedEvents: number;
  readonly mostRecordedLocation: LocationCluster | null;
} {
  const groups = new Map<string, TimelineEntry[]>();
  let totalMappedEvents = 0;

  for (const e of entries) {
    if (e.isTimelineArchived || e.isOriginalDeleted) continue;
    if (
      typeof e.latitude !== "number" ||
      typeof e.longitude !== "number" ||
      !isFiniteCoordinate(e.latitude, e.longitude)
    ) {
      continue;
    }
    totalMappedEvents += 1;
    const key = `${e.latitude.toFixed(4)}:${e.longitude.toFixed(4)}`;
    const bucket = groups.get(key) ?? [];
    bucket.push(e);
    groups.set(key, bucket);
  }

  const clusters: LocationCluster[] = [];
  for (const [key, list] of groups.entries()) {
    const newest = sortByOriginalDate(list, "newest");
    const oldest = sortByOriginalDate(list, "oldest");
    const primary = newest[0];
    const label =
      newest.find((x) => x.locationLabel && x.locationLabel.trim())?.locationLabel ??
      `${primary.latitude!.toFixed(3)}, ${primary.longitude!.toFixed(3)}`;

    clusters.push({
      key,
      name: label,
      latitude: primary.latitude!,
      longitude: primary.longitude!,
      eventCount: newest.length,
      firstRecordedIso: oldest[0].originalDate,
      lastRecordedIso: newest[0].originalDate,
      events: newest,
    });
  }

  const ranked = [...clusters].sort((a, b) => {
    if (b.eventCount !== a.eventCount) return b.eventCount - a.eventCount;
    const dtDiff = b.lastRecordedIso.localeCompare(a.lastRecordedIso);
    if (dtDiff !== 0) return dtDiff;
    return a.name.localeCompare(b.name);
  });

  return {
    clusters: ranked,
    totalLocations: ranked.length,
    totalMappedEvents,
    mostRecordedLocation: ranked[0] ?? null,
  };
}

export function formatEntryDateDisplay(
  entry: TimelineEntry,
  dateFormat: "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD",
  timeFormat: "24h" | "12h",
  timeZoneIana: string,
): string {
  const datePart = formatRegionalDate(entry.originalDate, dateFormat, timeZoneIana);
  if (!entry.hasExplicitTime) return datePart;
  const timePart = formatRegionalTime(entry.originalDate, timeFormat, timeZoneIana);
  return timePart ? `${datePart} · ${timePart}` : datePart;
}
