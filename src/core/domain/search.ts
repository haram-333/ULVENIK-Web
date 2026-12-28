import type {
  CoreIconActionKey,
  DogRecord,
  EquipmentRecord,
  ExerciseRecord,
  MediaItemRecord,
  RewardRecord,
  SCActivityRecord,
  SkillRecord,
} from "@/core/db/schema";
import { formatRegionalDate } from "@/core/domain/datetime";
import type { TimelineEntry } from "@/core/domain/timeline";

export type GlobalSearchResultKind =
  | "dog"
  | "session"
  | "skill"
  | "exercise"
  | "sc_activity"
  | "health"
  | "goal"
  | "milestone"
  | "competition"
  | "media"
  | "equipment"
  | "reward"
  | "location";

export interface GlobalSearchResultItem {
  readonly id: string;
  readonly kind: GlobalSearchResultKind;
  readonly groupLabel: string;
  readonly categoryLabel: string;
  readonly title: string;
  readonly dogName?: string | null;
  readonly dateDisplay?: string | null;
  readonly matchedReason: string;
  readonly supportingInfo?: string | null;
  readonly mediaBadges?: string | null;
  readonly href: string;
  readonly iconAction: CoreIconActionKey;
  readonly score: number;
  readonly sortDate: string;
}

export interface GlobalSearchInput {
  readonly query: string;
  readonly dogs: readonly DogRecord[];
  readonly timelineEntries: readonly TimelineEntry[];
  readonly skills: readonly SkillRecord[];
  readonly exercises: readonly ExerciseRecord[];
  readonly scActivities: readonly SCActivityRecord[];
  readonly mediaItems: readonly MediaItemRecord[];
  readonly equipment: readonly EquipmentRecord[];
  readonly rewards: readonly RewardRecord[];
  readonly categoryFilter?: GlobalSearchResultKind | "all";
  readonly dogFilterId?: string | "all";
  readonly dateFormat: "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD";
  readonly timeZoneIana: string;
}

function scoreField(
  q: string,
  title: string,
  secondary: readonly (string | null | undefined)[],
  dogName?: string | null,
): { readonly score: number; readonly matchedReason: string } | null {
  const titleL = title.toLowerCase();
  if (titleL === q) return { score: 120, matchedReason: `Exact title match: ${title}` };
  if (titleL.startsWith(q)) return { score: 95, matchedReason: `Matched title: ${title}` };
  if (titleL.includes(q)) return { score: 75, matchedReason: `Matched title: ${title}` };

  if (dogName && dogName.toLowerCase().includes(q)) {
    return { score: 55, matchedReason: `Matched dog: ${dogName}` };
  }

  for (const field of secondary) {
    if (field && field.toLowerCase().includes(q)) {
      const snippet = field.trim().slice(0, 44);
      return { score: 40, matchedReason: `Matched details: ${snippet}` };
    }
  }
  return null;
}

export function searchAllWorkspaceRecords(
  input: GlobalSearchInput,
): GlobalSearchResultItem[] {
  const q = input.query.trim().toLowerCase();
  if (!q) return [];

  const dogMap = new Map(input.dogs.map((d) => [d.id, d.name]));
  const catFilter = input.categoryFilter ?? "all";
  const dogFilter = input.dogFilterId ?? "all";
  const results: GlobalSearchResultItem[] = [];

  // 1. Dogs
  if (catFilter === "all" || catFilter === "dog") {
    for (const d of input.dogs) {
      if (d.isDeleted || d.isArchived) continue;
      if (dogFilter !== "all" && d.id !== dogFilter) continue;
      const match = scoreField(q, d.name, [d.breed]);
      if (!match) continue;
      results.push({
        id: `dog:${d.id}`,
        kind: "dog",
        groupLabel: "Dogs",
        categoryLabel: "Dog Profile",
        title: d.name,
        dogName: d.breed,
        matchedReason: match.matchedReason,
        href: `/dogs/${d.id}`,
        iconAction: "nav.dogs",
        score: match.score,
        sortDate: d.updatedAt,
      });
    }
  }

  // 2. Unified Timeline / Original Records (Sessions, Health, Goals, Milestones, Competitions)
  const seenLocations = new Set<string>();
  for (const e of input.timelineEntries) {
    if (e.isOriginalDeleted) continue;
    if (dogFilter !== "all" && e.dogId !== dogFilter) continue;

    const mappedKind: GlobalSearchResultKind =
      e.categoryKey === "competition"
        ? "competition"
        : e.sourceType === "session"
          ? "session"
          : e.sourceType === "health"
            ? "health"
            : e.sourceType === "goal"
              ? "goal"
              : e.sourceType === "milestone"
                ? "milestone"
                : "competition";

    if (catFilter === "all" || catFilter === mappedKind) {
      const match = scoreField(
        q,
        e.title,
        [
          e.summaryLine,
          e.notes,
          e.locationLabel,
          ...e.attachmentNames,
          e.rewardsText,
          e.equipmentText,
        ],
        e.dogName,
      );
      if (match) {
        const badgeParts: string[] = [];
        if (e.hasPhoto) badgeParts.push("Photos");
        if (e.hasVideo) badgeParts.push("Videos");
        if (e.hasDocument) badgeParts.push("Files");
        results.push({
          id: e.uid,
          kind: mappedKind,
          groupLabel:
            mappedKind === "session"
              ? "Training"
              : mappedKind === "health"
                ? "Health Records"
                : mappedKind === "goal"
                  ? "Goals"
                  : mappedKind === "milestone"
                    ? "Milestones"
                    : "Sport",
          categoryLabel: e.categoryLabel,
          title: e.title,
          dogName: e.dogName,
          dateDisplay: formatRegionalDate(
            e.originalDate,
            input.dateFormat,
            input.timeZoneIana,
          ),
          matchedReason: match.matchedReason,
          supportingInfo: e.summaryLine,
          mediaBadges: badgeParts.length > 0 ? badgeParts.join(" · ") : null,
          href: e.routeHref,
          iconAction: e.iconAction,
          score: match.score,
          sortDate: e.originalDate,
        });
      }
    }

    if (
      (catFilter === "all" || catFilter === "location") &&
      e.locationLabel
    ) {
      const locKey = `${e.locationLabel.toLowerCase()}@${e.dogId}`;
      if (!seenLocations.has(locKey)) {
        const locMatch = scoreField(q, e.locationLabel, [], e.dogName);
        if (locMatch) {
          seenLocations.add(locKey);
          const hasCoords = e.latitude !== null && e.longitude !== null;
          results.push({
            id: `location:${locKey}`,
            kind: "location",
            groupLabel: "Locations",
            categoryLabel: hasCoords ? "Mapped Location" : "Location / Venue",
            title: e.locationLabel,
            dogName: e.dogName,
            dateDisplay: formatRegionalDate(
              e.originalDate,
              input.dateFormat,
              input.timeZoneIana,
            ),
            matchedReason: locMatch.matchedReason,
            href: hasCoords
              ? `/timeline/map?dogId=${encodeURIComponent(e.dogId)}`
              : e.routeHref,
            iconAction: "module.journey",
            score: locMatch.score - 5,
            sortDate: e.originalDate,
          });
        }
      }
    }
  }

  // 3. Skills & Exercises & S&C Activities
  if (catFilter === "all" || catFilter === "skill") {
    for (const sk of input.skills) {
      if (sk.isDeleted || sk.isArchived) continue;
      if (dogFilter !== "all" && sk.dogId !== dogFilter) continue;
      const dogName = dogMap.get(sk.dogId);
      const match = scoreField(q, sk.name, [sk.notes], dogName);
      if (!match) continue;
      results.push({
        id: `skill:${sk.id}`,
        kind: "skill",
        groupLabel: "Skills",
        categoryLabel: "Skill",
        title: sk.name,
        dogName,
        matchedReason: match.matchedReason,
        href: `/dogs/${sk.dogId}/skills/${sk.id}`,
        iconAction: "module.skills",
        score: match.score,
        sortDate: sk.updatedAt,
      });
    }
  }

  if (catFilter === "all" || catFilter === "exercise") {
    for (const ex of input.exercises) {
      if (ex.isDeleted || ex.isArchived) continue;
      if (dogFilter !== "all" && ex.dogId !== dogFilter) continue;
      const dogName = dogMap.get(ex.dogId);
      const match = scoreField(q, ex.name, [ex.notes], dogName);
      if (!match) continue;
      results.push({
        id: `exercise:${ex.id}`,
        kind: "exercise",
        groupLabel: "Exercises",
        categoryLabel: "Exercise",
        title: ex.name,
        dogName,
        matchedReason: match.matchedReason,
        href: `/dogs/${ex.dogId}/exercises/${ex.id}`,
        iconAction: "module.exercises",
        score: match.score,
        sortDate: ex.updatedAt,
      });
    }
  }

  if (catFilter === "all" || catFilter === "sc_activity") {
    for (const act of input.scActivities) {
      if (act.isDeleted || act.isArchived) continue;
      if (dogFilter !== "all" && act.dogId !== dogFilter) continue;
      const dogName = dogMap.get(act.dogId);
      const match = scoreField(q, act.name, [act.description], dogName);
      if (!match) continue;
      results.push({
        id: `sc:${act.id}`,
        kind: "sc_activity",
        groupLabel: "S&C Activities",
        categoryLabel: "S&C Activity",
        title: act.name,
        dogName,
        matchedReason: match.matchedReason,
        href: `/dogs/${act.dogId}/sc/activities/${act.id}`,
        iconAction: "module.sc",
        score: match.score,
        sortDate: act.updatedAt,
      });
    }
  }

  // 4. Media Items
  if (catFilter === "all" || catFilter === "media") {
    for (const m of input.mediaItems) {
      if (m.isDeleted) continue;
      if (dogFilter !== "all" && m.dogId !== dogFilter) continue;
      const dogName = dogMap.get(m.dogId);
      const label = m.title?.trim() || m.fileName;
      const match = scoreField(q, label, [m.fileName, m.notes], dogName);
      if (!match) continue;
      const href = `/dogs/${m.dogId}/media/${m.id}`;
      results.push({
        id: `media:${m.id}`,
        kind: "media",
        groupLabel: "Media",
        categoryLabel: m.kind === "video" ? "Video" : m.kind === "photo" ? "Photo" : "Document",
        title: label,
        dogName,
        dateDisplay: formatRegionalDate(
          m.originalDate,
          input.dateFormat,
          input.timeZoneIana,
        ),
        matchedReason: match.matchedReason,
        supportingInfo: m.fileName,
        href,
        iconAction: m.kind === "video" ? "action.play" : "view.card",
        score: match.score,
        sortDate: m.originalDate,
      });
    }
  }

  // 5. Rewards & Equipment (user-created libraries)
  if (catFilter === "all" || catFilter === "equipment") {
    for (const eq of input.equipment) {
      if (eq.isDeleted || eq.isArchived) continue;
      const match = scoreField(q, eq.name, [eq.notes]);
      if (!match) continue;
      results.push({
        id: `eq:${eq.id}`,
        kind: "equipment",
        groupLabel: "Equipment",
        categoryLabel: "Equipment",
        title: eq.name,
        matchedReason: match.matchedReason,
        href: "/more",
        iconAction: "module.equipment",
        score: match.score - 10,
        sortDate: eq.updatedAt,
      });
    }
  }

  if (catFilter === "all" || catFilter === "reward") {
    for (const rw of input.rewards) {
      if (rw.isDeleted || rw.isArchived) continue;
      const match = scoreField(q, rw.name, [rw.rewardType, rw.notes]);
      if (!match) continue;
      results.push({
        id: `rw:${rw.id}`,
        kind: "reward",
        groupLabel: "Rewards",
        categoryLabel: "Reward",
        title: rw.name,
        matchedReason: match.matchedReason,
        href: "/more",
        iconAction: "module.rewards",
        score: match.score - 10,
        sortDate: rw.updatedAt,
      });
    }
  }

  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.sortDate.localeCompare(a.sortDate);
  });
}
