import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  LatLngPoint,
  RecentSearchRecord,
  SmartCollectionRecord,
  SmartCollectionRecordType,
  TimelineAnnotationRecord,
  TimelineSourceType,
} from "@/core/db/schema";
import type { TimelineEntry } from "@/core/domain/timeline";
import { generateRecordId } from "@/core/sync/offline-engine";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";

export interface UpsertManualMilestoneInput {
  readonly id?: string;
  readonly dogId: string;
  readonly title: string;
  readonly originalDate: string;
  readonly notes?: string | null;
  readonly mediaIds?: readonly string[];
  readonly locationLabel?: string | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
}

export async function upsertManualMilestone(
  ctx: WriteMetadataContext,
  input: UpsertManualMilestoneInput,
): Promise<TimelineAnnotationRecord> {
  const db = getUlvenikDb();
  const existing = input.id
    ? await db.timelineAnnotations.get(input.id)
    : undefined;
  const id = existing?.id ?? generateRecordId();
  const nowIso = new Date().toISOString();

  const record: TimelineAnnotationRecord = existing
    ? {
        ...existing,
        dogId: input.dogId,
        sourceType: "milestone",
        sourceId: id,
        title: input.title.trim(),
        snapshotTitle: input.title.trim(),
        originalDate: input.originalDate,
        notes: input.notes?.trim() || null,
        mediaIds: [...(input.mediaIds ?? existing.mediaIds ?? [])],
        locationLabel: input.locationLabel?.trim() || null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso, id),
        dogId: input.dogId,
        sourceType: "milestone",
        sourceId: id,
        originalDate: input.originalDate,
        title: input.title.trim(),
        snapshotTitle: input.title.trim(),
        snapshotSubLabel: "Milestones",
        notes: input.notes?.trim() || null,
        mediaIds: [...(input.mediaIds ?? [])],
        isFavourite: false,
        isTimelineArchived: false,
        archivedAtIso: null,
        locationLabel: input.locationLabel?.trim() || null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
      };

  return commitLocalEntityMutation(
    db.timelineAnnotations,
    "timeline_annotation",
    record,
    existing ? "update" : "create",
    2,
  );
}

export async function softDeleteManualMilestone(
  ctx: WriteMetadataContext,
  milestoneId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.timelineAnnotations.get(milestoneId);
  if (!existing || existing.isDeleted) return;
  const nowIso = new Date().toISOString();
  await commitLocalEntityMutation(
    db.timelineAnnotations,
    "timeline_annotation",
    {
      ...existing,
      isDeleted: true,
      deletedAt: nowIso,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "soft_delete",
    2,
  );
}

async function getOrInitAnnotation(
  ctx: WriteMetadataContext,
  entry: Pick<
    TimelineEntry,
    | "dogId"
    | "sourceType"
    | "sourceId"
    | "originalDate"
    | "title"
    | "categoryLabel"
    | "latitude"
    | "longitude"
    | "locationLabel"
  >,
): Promise<{ readonly record: TimelineAnnotationRecord; readonly isNew: boolean }> {
  const db = getUlvenikDb();
  const existing = await db.timelineAnnotations
    .filter(
      (a) =>
        !a.isDeleted &&
        a.sourceType === entry.sourceType &&
        a.sourceId === entry.sourceId,
    )
    .first();

  if (existing) {
    return { record: existing, isNew: false };
  }

  const nowIso = new Date().toISOString();
  const created: TimelineAnnotationRecord = {
    ...createBaseFields(ctx, nowIso),
    dogId: entry.dogId,
    sourceType: entry.sourceType,
    sourceId: entry.sourceId,
    originalDate: entry.originalDate,
    snapshotTitle: entry.title,
    snapshotSubLabel: entry.categoryLabel,
    isFavourite: false,
    isTimelineArchived: false,
    archivedAtIso: null,
    latitude: entry.latitude,
    longitude: entry.longitude,
    locationLabel: entry.locationLabel,
  };
  return { record: created, isNew: true };
}

export async function toggleTimelineEventFavourite(
  ctx: WriteMetadataContext,
  entry: TimelineEntry,
): Promise<boolean> {
  const db = getUlvenikDb();
  const { record, isNew } = await getOrInitAnnotation(ctx, entry);
  const nextValue = !record.isFavourite;

  await commitLocalEntityMutation(
    db.timelineAnnotations,
    "timeline_annotation",
    {
      ...record,
      isFavourite: nextValue,
      snapshotTitle: entry.title,
      snapshotSubLabel: entry.categoryLabel,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    isNew ? "create" : "update",
    2,
  );
  return nextValue;
}

export async function archiveTimelineEvent(
  ctx: WriteMetadataContext,
  entry: TimelineEntry,
): Promise<void> {
  const db = getUlvenikDb();
  const { record, isNew } = await getOrInitAnnotation(ctx, entry);
  const nowIso = new Date().toISOString();

  await commitLocalEntityMutation(
    db.timelineAnnotations,
    "timeline_annotation",
    {
      ...record,
      isTimelineArchived: true,
      archivedAtIso: nowIso,
      snapshotTitle: entry.title,
      snapshotSubLabel: entry.categoryLabel,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    isNew ? "create" : "archive",
    2,
  );
}

export async function restoreTimelineEvents(
  ctx: WriteMetadataContext,
  targets: readonly { readonly sourceType: TimelineSourceType; readonly sourceId: string }[],
): Promise<{ readonly restoredCount: number; readonly failedIds: readonly string[] }> {
  const db = getUlvenikDb();
  let restoredCount = 0;
  const failedIds: string[] = [];

  for (const t of targets) {
    try {
      const ann = await db.timelineAnnotations
        .filter(
          (a) =>
            !a.isDeleted &&
            a.sourceType === t.sourceType &&
            a.sourceId === t.sourceId,
        )
        .first();
      if (!ann) {
        failedIds.push(t.sourceId);
        continue;
      }
      await commitLocalEntityMutation(
        db.timelineAnnotations,
        "timeline_annotation",
        {
          ...ann,
          isTimelineArchived: false,
          archivedAtIso: null,
          lastModifiedByDeviceId: ctx.deviceId,
        },
        "restore",
        2,
      );
      restoredCount += 1;
    } catch {
      failedIds.push(t.sourceId);
    }
  }

  return { restoredCount, failedIds };
}

export async function removeDeletedTimelineReference(
  ctx: WriteMetadataContext,
  sourceType: TimelineSourceType,
  sourceId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const ann = await db.timelineAnnotations
    .filter(
      (a) => !a.isDeleted && a.sourceType === sourceType && a.sourceId === sourceId,
    )
    .first();
  if (!ann) return;
  const nowIso = new Date().toISOString();
  await commitLocalEntityMutation(
    db.timelineAnnotations,
    "timeline_annotation",
    {
      ...ann,
      isDeleted: true,
      deletedAt: nowIso,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "soft_delete",
    2,
  );
}

export async function updateTimelineEventLocation(
  ctx: WriteMetadataContext,
  entry: TimelineEntry,
  locationLabel: string | null,
  latitude: number | null,
  longitude: number | null,
  gpsRoute?: readonly LatLngPoint[] | null,
): Promise<void> {
  const db = getUlvenikDb();
  const { record, isNew } = await getOrInitAnnotation(ctx, entry);
  await commitLocalEntityMutation(
    db.timelineAnnotations,
    "timeline_annotation",
    {
      ...record,
      locationLabel: locationLabel?.trim() || null,
      latitude,
      longitude,
      gpsRoute: gpsRoute ?? record.gpsRoute ?? null,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    isNew ? "create" : "update",
    2,
  );
}

export interface UpsertSmartCollectionInput {
  readonly id?: string;
  readonly dogId: string;
  readonly name: string;
  readonly recordType: SmartCollectionRecordType;
  readonly requireMedia: boolean;
  readonly minDurationMinutes?: number | null;
}

export async function upsertSmartCollection(
  ctx: WriteMetadataContext,
  input: UpsertSmartCollectionInput,
): Promise<SmartCollectionRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.smartCollections.get(input.id) : undefined;
  const nowIso = new Date().toISOString();
  const supportsDuration =
    input.recordType === "training" || input.recordType === "sc";

  const record: SmartCollectionRecord = existing
    ? {
        ...existing,
        dogId: input.dogId,
        name: input.name.trim(),
        recordType: input.recordType,
        requireMedia: input.requireMedia,
        minDurationMinutes:
          supportsDuration &&
          typeof input.minDurationMinutes === "number" &&
          input.minDurationMinutes > 0
            ? Math.round(input.minDurationMinutes)
            : null,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        dogId: input.dogId,
        name: input.name.trim(),
        recordType: input.recordType,
        requireMedia: input.requireMedia,
        minDurationMinutes:
          supportsDuration &&
          typeof input.minDurationMinutes === "number" &&
          input.minDurationMinutes > 0
            ? Math.round(input.minDurationMinutes)
            : null,
        isPinned: false,
      };

  return commitLocalEntityMutation(
    db.smartCollections,
    "smart_collection",
    record,
    existing ? "update" : "create",
    2,
  );
}

export async function togglePinSmartCollection(
  ctx: WriteMetadataContext,
  collectionId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.smartCollections.get(collectionId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.smartCollections,
    "smart_collection",
    {
      ...existing,
      isPinned: !existing.isPinned,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    2,
  );
}

export async function archiveSmartCollection(
  ctx: WriteMetadataContext,
  collectionId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.smartCollections.get(collectionId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.smartCollections,
    "smart_collection",
    {
      ...existing,
      isArchived: true,
      isPinned: false,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "archive",
    2,
  );
}

export async function restoreSmartCollection(
  ctx: WriteMetadataContext,
  collectionId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.smartCollections.get(collectionId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.smartCollections,
    "smart_collection",
    {
      ...existing,
      isArchived: false,
      isPinned: false,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "restore",
    2,
  );
}

export async function saveRecentSearchQuery(
  ownerUserId: string,
  scope: "global" | "calendar",
  dogId: string | null,
  rawQuery: string,
): Promise<void> {
  const query = rawQuery.trim();
  if (!query) return;

  const db = getUlvenikDb();
  const existing = await db.recentSearches
    .where("[ownerUserId+scope]")
    .equals([ownerUserId, scope])
    .toArray();

  const lower = query.toLowerCase();
  const matching = existing.filter(
    (r) =>
      r.query.toLowerCase() === lower &&
      (scope === "global" || r.dogId === dogId),
  );
  if (matching.length > 0) {
    await db.recentSearches.bulkDelete(matching.map((m) => m.id));
  }

  const record: RecentSearchRecord = {
    id: generateRecordId(),
    ownerUserId,
    scope,
    dogId,
    query,
    createdAt: new Date().toISOString(),
  };
  await db.recentSearches.put(record);

  const cap = scope === "calendar" ? 5 : 10;
  const scopedList = (
    await db.recentSearches
      .where("[ownerUserId+scope]")
      .equals([ownerUserId, scope])
      .toArray()
  )
    .filter((r) => scope === "global" || r.dogId === dogId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  if (scopedList.length > cap) {
    await db.recentSearches.bulkDelete(scopedList.slice(cap).map((r) => r.id));
  }
}

export async function recordRecentlyViewedItem(
  ownerUserId: string,
  title: string,
  targetRoute: string,
  targetSubLabel: string,
  dogId?: string | null,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.recentSearches
    .where("[ownerUserId+scope]")
    .equals([ownerUserId, "viewed"])
    .toArray();

  const dup = existing.filter((r) => r.targetRoute === targetRoute);
  if (dup.length > 0) {
    await db.recentSearches.bulkDelete(dup.map((d) => d.id));
  }

  await db.recentSearches.put({
    id: generateRecordId(),
    ownerUserId,
    scope: "viewed",
    dogId: dogId ?? null,
    query: title,
    targetRoute,
    targetSubLabel,
    createdAt: new Date().toISOString(),
  });

  const sorted = (
    await db.recentSearches
      .where("[ownerUserId+scope]")
      .equals([ownerUserId, "viewed"])
      .toArray()
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (sorted.length > 8) {
    await db.recentSearches.bulkDelete(sorted.slice(8).map((r) => r.id));
  }
}

export async function removeRecentSearchEntry(id: string): Promise<void> {
  await getUlvenikDb().recentSearches.delete(id);
}

export async function clearRecentSearches(
  ownerUserId: string,
  scope: "global" | "calendar" | "viewed",
  dogId?: string | null,
): Promise<void> {
  const db = getUlvenikDb();
  const items = await db.recentSearches
    .where("[ownerUserId+scope]")
    .equals([ownerUserId, scope])
    .toArray();

  const toRemove = items
    .filter((i) => scope !== "calendar" || !dogId || i.dogId === dogId)
    .map((i) => i.id);

  if (toRemove.length > 0) {
    await db.recentSearches.bulkDelete(toRemove);
  }
}
