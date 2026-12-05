import type {
  CompetitionRecord,
  ExerciseRecord,
  HealthRecord,
  MediaCollectionRecord,
  MediaItemRecord,
  MediaKind,
  SessionRecord,
  SkillRecord,
  SportRecord,
  SCActivityRecord,
} from "@/core/db/schema";

export type MediaTabKind = "all" | MediaKind;
export type MediaSourceFilter =
  | "all"
  | "training"
  | "sc"
  | "health"
  | "sport"
  | "direct";
export type MediaSortOption = "newest" | "oldest" | "recently_added";

export interface AutomaticMediaCollection {
  readonly id: string; // e.g. "auto:skill:<id>"
  readonly kind: "skill" | "exercise" | "sc" | "sport" | "health";
  readonly refId: string;
  readonly name: string;
  readonly mediaIds: readonly string[];
  readonly count: number;
}

export interface MediaLinkedRecordSummary {
  readonly refType: "session" | "health" | "competition";
  readonly refId: string;
  readonly categoryLabel: "Training" | "S&C" | "Health" | "Sport";
  readonly title: string;
  readonly dateIso: string;
  readonly href: string;
}

export interface MediaLibraryFilterInput {
  readonly dogId: string;
  readonly mediaItems: readonly MediaItemRecord[];
  readonly sessions: readonly SessionRecord[];
  readonly skills: readonly SkillRecord[];
  readonly exercises: readonly ExerciseRecord[];
  readonly scActivities: readonly SCActivityRecord[];
  readonly sports: readonly SportRecord[];
  readonly healthRecords: readonly HealthRecord[];
  readonly competitions?: readonly CompetitionRecord[];
  readonly personalCollections: readonly MediaCollectionRecord[];
  readonly tabKind?: MediaTabKind;
  readonly query?: string;
  readonly sourceFilter?: MediaSourceFilter;
  readonly dateStartYmd?: string;
  readonly dateEndYmd?: string;
  readonly collectionIdFilter?: string; // "all" | personal id | auto:* id
  readonly favouritesOnly?: boolean;
  readonly sortBy?: MediaSortOption;
}

export function computeAutomaticMediaCollections(params: {
  readonly dogId: string;
  readonly mediaItems: readonly MediaItemRecord[];
  readonly sessions: readonly SessionRecord[];
  readonly skills: readonly SkillRecord[];
  readonly exercises: readonly ExerciseRecord[];
  readonly scActivities: readonly SCActivityRecord[];
  readonly sports: readonly SportRecord[];
  readonly healthRecords: readonly HealthRecord[];
  readonly competitions?: readonly CompetitionRecord[];
}): AutomaticMediaCollection[] {
  const dogMedia = params.mediaItems.filter(
    (m) => !m.isDeleted && m.dogId === params.dogId,
  );
  const mediaById = new Map(dogMedia.map((m) => [m.id, m]));
  const sessionMap = new Map(
    params.sessions
      .filter((s) => !s.isDeleted && s.dogId === params.dogId)
      .map((s) => [s.id, s]),
  );
  const healthMap = new Map(
    params.healthRecords
      .filter((h) => !h.isDeleted && h.dogId === params.dogId)
      .map((h) => [h.id, h]),
  );
  const compMap = new Map(
    (params.competitions ?? [])
      .filter((c) => !c.isDeleted && c.dogId === params.dogId)
      .map((c) => [c.id, c]),
  );

  const buckets = new Map<
    string,
    {
      readonly kind: AutomaticMediaCollection["kind"];
      readonly refId: string;
      readonly name: string;
      readonly ids: Set<string>;
    }
  >();

  const addHit = (
    kind: AutomaticMediaCollection["kind"],
    refId: string,
    name: string,
    mediaId: string,
  ) => {
    if (!mediaById.has(mediaId)) return;
    const key = `auto:${kind}:${refId}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.ids.add(mediaId);
    } else {
      buckets.set(key, { kind, refId, name, ids: new Set([mediaId]) });
    }
  };

  const skillMap = new Map(
    params.skills
      .filter((s) => !s.isDeleted && s.dogId === params.dogId)
      .map((s) => [s.id, s]),
  );
  const exMap = new Map(
    params.exercises
      .filter((e) => !e.isDeleted && e.dogId === params.dogId)
      .map((e) => [e.id, e]),
  );
  const actMap = new Map(
    params.scActivities
      .filter((a) => !a.isDeleted && a.dogId === params.dogId)
      .map((a) => [a.id, a]),
  );
  const sportMap = new Map(
    params.sports.filter((sp) => !sp.isDeleted).map((sp) => [sp.id, sp]),
  );

  for (const item of dogMedia) {
    // 1. Linked Sessions (Training Skills/Exercises, S&C Activities, Sport items)
    const sessionIds = new Set(item.linkedSessionIds);
    for (const s of sessionMap.values()) {
      if (s.mediaIds.includes(item.id)) sessionIds.add(s.id);
    }

    for (const sid of sessionIds) {
      const s = sessionMap.get(sid);
      if (!s) continue;
      for (const ti of s.trainingItems) {
        const sk = skillMap.get(ti.skillId);
        if (sk) addHit("skill", sk.id, sk.name, item.id);
        if (ti.exerciseId) {
          const ex = exMap.get(ti.exerciseId);
          if (ex) addHit("exercise", ex.id, ex.name, item.id);
        }
      }
      for (const sci of s.scItems) {
        const act = actMap.get(sci.activityId);
        if (act) addHit("sc", act.id, act.name, item.id);
      }
      for (const sp of s.sportItems) {
        const sport = sportMap.get(sp.sportId);
        if (sport) addHit("sport", sport.id, sport.name, item.id);
      }
    }

    // 2. Linked Health Records
    const healthIds = new Set(item.linkedHealthIds);
    for (const h of healthMap.values()) {
      if (h.mediaIds.includes(item.id)) healthIds.add(h.id);
    }
    for (const hid of healthIds) {
      const h = healthMap.get(hid);
      if (h) addHit("health", h.id, h.title, item.id);
    }

    // 3. Linked Competitions
    const compIds = new Set(item.linkedCompetitionIds);
    for (const c of compMap.values()) {
      if (c.mediaIds.includes(item.id)) compIds.add(c.id);
    }
    for (const cid of compIds) {
      const c = compMap.get(cid);
      if (!c) continue;
      const sport = sportMap.get(c.sportId);
      if (sport) addHit("sport", sport.id, sport.name, item.id);
    }
  }

  return Array.from(buckets.entries())
    .map(([id, b]) => ({
      id,
      kind: b.kind,
      refId: b.refId,
      name: b.name,
      mediaIds: Array.from(b.ids),
      count: b.ids.size,
    }))
    .filter((c) => c.count > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function resolveMediaItemLinksAndSources(params: {
  readonly item: MediaItemRecord;
  readonly sessions: readonly SessionRecord[];
  readonly skills: readonly SkillRecord[];
  readonly exercises: readonly ExerciseRecord[];
  readonly scActivities: readonly SCActivityRecord[];
  readonly sports: readonly SportRecord[];
  readonly healthRecords: readonly HealthRecord[];
  readonly competitions?: readonly CompetitionRecord[];
}): {
  readonly links: readonly MediaLinkedRecordSummary[];
  readonly sources: ReadonlySet<MediaSourceFilter>;
  readonly searchableLinkedTerms: string;
} {
  const { item } = params;
  const links: MediaLinkedRecordSummary[] = [];
  const sources = new Set<MediaSourceFilter>();
  const terms: string[] = [];

  const seenRefs = new Set<string>();
  const skillNames = new Map(params.skills.map((s) => [s.id, s.name]));
  const exNames = new Map(params.exercises.map((e) => [e.id, e.name]));
  const actNames = new Map(params.scActivities.map((a) => [a.id, a.name]));
  const sportNames = new Map(params.sports.map((s) => [s.id, s.name]));

  for (const s of params.sessions) {
    if (s.isDeleted || s.dogId !== item.dogId) continue;
    const isLinked =
      item.linkedSessionIds.includes(s.id) || s.mediaIds.includes(item.id);
    if (!isLinked || seenRefs.has(`session:${s.id}`)) continue;
    seenRefs.add(`session:${s.id}`);

    const catLabel: MediaLinkedRecordSummary["categoryLabel"] =
      s.category === "sc"
        ? "S&C"
        : s.category === "sport"
          ? "Sport"
          : "Training";
    sources.add(
      s.category === "sc" ? "sc" : s.category === "sport" ? "sport" : "training",
    );

    terms.push(s.title, s.purpose ?? "", s.notes ?? "");
    for (const ti of s.trainingItems) {
      terms.push(ti.skillNameSnapshot ?? skillNames.get(ti.skillId) ?? "");
      if (ti.exerciseId) {
        terms.push(ti.exerciseNameSnapshot ?? exNames.get(ti.exerciseId) ?? "");
      }
    }
    for (const sci of s.scItems) {
      terms.push(sci.activityNameSnapshot ?? actNames.get(sci.activityId) ?? "");
    }
    for (const spi of s.sportItems) {
      terms.push(sportNames.get(spi.sportId) ?? "");
    }

    links.push({
      refType: "session",
      refId: s.id,
      categoryLabel: catLabel,
      title: s.title,
      dateIso: s.originalDate,
      href: `/sessions/${s.id}`,
    });
  }

  for (const h of params.healthRecords) {
    if (h.isDeleted || h.dogId !== item.dogId) continue;
    const isLinked =
      item.linkedHealthIds.includes(h.id) || h.mediaIds.includes(item.id);
    if (!isLinked || seenRefs.has(`health:${h.id}`)) continue;
    seenRefs.add(`health:${h.id}`);

    sources.add("health");
    terms.push(h.title, h.notes ?? "");
    links.push({
      refType: "health",
      refId: h.id,
      categoryLabel: "Health",
      title: h.title,
      dateIso: h.originalDate,
      href: `/dogs/${item.dogId}/health/records/${h.id}`,
    });
  }

  for (const c of params.competitions ?? []) {
    if (c.isDeleted || c.dogId !== item.dogId) continue;
    const isLinked =
      item.linkedCompetitionIds.includes(c.id) || c.mediaIds.includes(item.id);
    if (!isLinked || seenRefs.has(`comp:${c.id}`)) continue;
    seenRefs.add(`comp:${c.id}`);

    sources.add("sport");
    terms.push(c.title, sportNames.get(c.sportId) ?? "", c.notes ?? "");
    links.push({
      refType: "competition",
      refId: c.id,
      categoryLabel: "Sport",
      title: c.title,
      dateIso: c.originalDate,
      href: `/competitions/${c.id}`,
    });
  }

  if (links.length === 0) {
    sources.add("direct");
  }

  return {
    links: links.sort((a, b) => b.dateIso.localeCompare(a.dateIso)),
    sources,
    searchableLinkedTerms: terms.filter(Boolean).join(" ").toLowerCase(),
  };
}

export function filterAndSortDogMedia(input: MediaLibraryFilterInput): {
  readonly items: readonly MediaItemRecord[];
  readonly autoCollections: readonly AutomaticMediaCollection[];
  readonly totalUnfilteredCount: number;
} {
  const dogMedia = input.mediaItems.filter(
    (m) => !m.isDeleted && m.dogId === input.dogId,
  );
  const autoCollections = computeAutomaticMediaCollections({
    dogId: input.dogId,
    mediaItems: dogMedia,
    sessions: input.sessions,
    skills: input.skills,
    exercises: input.exercises,
    scActivities: input.scActivities,
    sports: input.sports,
    healthRecords: input.healthRecords,
    competitions: input.competitions,
  });

  const q = (input.query ?? "").trim().toLowerCase();
  const tabKind = input.tabKind ?? "all";
  const sourceFilter = input.sourceFilter ?? "all";
  const collectionFilter = input.collectionIdFilter ?? "all";
  const autoCollectionMatchSet =
    collectionFilter.startsWith("auto:")
      ? new Set(
          autoCollections.find((c) => c.id === collectionFilter)?.mediaIds ?? [],
        )
      : null;

  const filtered = dogMedia.filter((item) => {
    if (tabKind !== "all" && item.kind !== tabKind) return false;
    if (input.favouritesOnly && !item.isFavourite) return false;

    const ymd = item.originalDate.slice(0, 10);
    if (input.dateStartYmd && ymd < input.dateStartYmd) return false;
    if (input.dateEndYmd && ymd > input.dateEndYmd) return false;

    if (collectionFilter !== "all") {
      if (autoCollectionMatchSet) {
        if (!autoCollectionMatchSet.has(item.id)) return false;
      } else if (!item.collectionIds.includes(collectionFilter)) {
        return false;
      }
    }

    if (sourceFilter !== "all" || q) {
      const meta = resolveMediaItemLinksAndSources({
        item,
        sessions: input.sessions,
        skills: input.skills,
        exercises: input.exercises,
        scActivities: input.scActivities,
        sports: input.sports,
        healthRecords: input.healthRecords,
        competitions: input.competitions,
      });

      if (sourceFilter !== "all" && !meta.sources.has(sourceFilter)) {
        return false;
      }

      if (q) {
        const hay = `${item.title ?? ""} ${item.fileName} ${item.notes ?? ""} ${meta.searchableLinkedTerms}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
    }

    return true;
  });

  const sortBy = input.sortBy ?? "newest";
  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "oldest") {
      const d = a.originalDate.localeCompare(b.originalDate);
      return d !== 0 ? d : a.createdAt.localeCompare(b.createdAt);
    }
    if (sortBy === "recently_added") {
      const d = b.createdAt.localeCompare(a.createdAt);
      return d !== 0 ? d : b.originalDate.localeCompare(a.originalDate);
    }
    // newest by media originalDate
    const d = b.originalDate.localeCompare(a.originalDate);
    return d !== 0 ? d : b.createdAt.localeCompare(a.createdAt);
  });

  return {
    items: sorted,
    autoCollections,
    totalUnfilteredCount: dogMedia.length,
  };
}

export function computeMediaStorageStats(
  mediaItems: readonly MediaItemRecord[],
  dogId?: string | null,
): {
  readonly totalBytes: number;
  readonly totalCount: number;
  readonly photoBytes: number;
  readonly photoCount: number;
  readonly videoBytes: number;
  readonly videoCount: number;
  readonly documentBytes: number;
  readonly documentCount: number;
} {
  let totalBytes = 0;
  let totalCount = 0;
  let photoBytes = 0;
  let photoCount = 0;
  let videoBytes = 0;
  let videoCount = 0;
  let documentBytes = 0;
  let documentCount = 0;

  for (const m of mediaItems) {
    if (m.isDeleted) continue;
    if (dogId && m.dogId !== dogId) continue;
    const size = Math.max(0, m.sizeBytes || 0);
    totalBytes += size;
    totalCount += 1;
    if (m.kind === "photo") {
      photoBytes += size;
      photoCount += 1;
    } else if (m.kind === "video") {
      videoBytes += size;
      videoCount += 1;
    } else {
      documentBytes += size;
      documentCount += 1;
    }
  }

  return {
    totalBytes,
    totalCount,
    photoBytes,
    photoCount,
    videoBytes,
    videoCount,
    documentBytes,
    documentCount,
  };
}

export function formatStorageBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
