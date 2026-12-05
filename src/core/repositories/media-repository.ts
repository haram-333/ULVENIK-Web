import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { MediaCollectionRecord, MediaItemRecord } from "@/core/db/schema";
import { generateRecordId } from "@/core/sync/offline-engine";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";

export interface CropAreaPixels {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Generates an aspect-accurate cropped JPEG/WebP blob off the original uploaded image
 * without stretching or altering the original aspect ratio (Dogs & Overview PDF spec).
 */
export async function renderCroppedImageBlob(
  imageSrc: string,
  cropArea: CropAreaPixels,
  outputWidth: number,
  outputHeight: number,
): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Unable to load image for cropping."));
    el.src = imageSrc;
  });

  const canvas = document.createElement("canvas");
  canvas.width = outputWidth;
  canvas.height = outputHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    img,
    cropArea.x,
    cropArea.y,
    cropArea.width,
    cropArea.height,
    0,
    0,
    outputWidth,
    outputHeight,
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to encode cropped image."));
      },
      "image/webp",
      0.9,
    );
  });
}

export async function saveCroppedMediaBlob(params: {
  ctx: WriteMetadataContext;
  dogId: string;
  fileName: string;
  croppedBlob: Blob;
  title?: string;
}): Promise<MediaItemRecord> {
  const db = getUlvenikDb();
  const mediaId = generateRecordId();
  const blobKey = `blob_${mediaId}`;
  const nowIso = new Date().toISOString();

  await db.mediaBlobs.put({
    key: blobKey,
    mediaId,
    ownerUserId: params.ctx.ownerUserId,
    blob: params.croppedBlob,
    createdAt: nowIso,
  });

  const item: MediaItemRecord = {
    ...createBaseFields(params.ctx, nowIso, mediaId),
    dogId: params.dogId,
    kind: "photo",
    title: params.title ?? null,
    fileName: params.fileName,
    mimeType: params.croppedBlob.type || "image/webp",
    sizeBytes: params.croppedBlob.size,
    originalDate: nowIso,
    localBlobKey: blobKey,
    thumbnailBlobKey: blobKey,
    linkedSessionIds: [],
    linkedHealthIds: [],
    linkedCompetitionIds: [],
    collectionIds: [],
    isFavourite: false,
  };

  return commitLocalEntityMutation(db.mediaItems, "media_item", item, "create", 3);
}

export async function saveSessionMediaFile(params: {
  ctx: WriteMetadataContext;
  dogId: string;
  file: Blob;
  fileName: string;
  kind: "photo" | "video" | "document";
  originalDateIso?: string;
  linkedSessionId?: string;
  linkedHealthId?: string;
  linkedCompetitionId?: string;
  collectionIds?: readonly string[];
  notes?: string | null;
  title?: string;
}): Promise<MediaItemRecord> {
  const db = getUlvenikDb();
  const mediaId = generateRecordId();
  const blobKey = `blob_${mediaId}`;
  const nowIso = new Date().toISOString();

  await db.mediaBlobs.put({
    key: blobKey,
    mediaId,
    ownerUserId: params.ctx.ownerUserId,
    blob: params.file,
    createdAt: nowIso,
  });

  const item: MediaItemRecord = {
    ...createBaseFields(params.ctx, nowIso, mediaId),
    dogId: params.dogId,
    kind: params.kind,
    title: params.title?.trim() || null,
    fileName: params.fileName,
    mimeType:
      params.file.type ||
      (params.kind === "video"
        ? "video/mp4"
        : params.kind === "document"
          ? "application/pdf"
          : "image/jpeg"),
    sizeBytes: params.file.size,
    originalDate: params.originalDateIso ?? nowIso,
    localBlobKey: blobKey,
    thumbnailBlobKey: params.kind === "photo" ? blobKey : null,
    linkedSessionIds: params.linkedSessionId ? [params.linkedSessionId] : [],
    linkedHealthIds: params.linkedHealthId ? [params.linkedHealthId] : [],
    linkedCompetitionIds: params.linkedCompetitionId
      ? [params.linkedCompetitionId]
      : [],
    collectionIds: params.collectionIds ? [...params.collectionIds] : [],
    notes: params.notes?.trim() || null,
    isFavourite: false,
  };

  return commitLocalEntityMutation(db.mediaItems, "media_item", item, "create", 3);
}

export async function renameMediaItem(
  ctx: WriteMetadataContext,
  mediaId: string,
  title: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.mediaItems.get(mediaId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.mediaItems,
    "media_item",
    {
      ...existing,
      title: title.trim() || existing.fileName,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    3,
  );
}

export async function softDeleteMediaItem(
  ctx: WriteMetadataContext,
  mediaId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.mediaItems.get(mediaId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.mediaItems,
    "media_item",
    {
      ...existing,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "soft_delete",
    3,
  );
}

export async function syncMediaLinksForHealth(
  ctx: WriteMetadataContext,
  dogId: string,
  healthId: string,
  activeMediaIds: readonly string[],
): Promise<void> {
  const db = getUlvenikDb();
  const dogMedia = await db.mediaItems
    .where("dogId")
    .equals(dogId)
    .filter((m) => !m.isDeleted)
    .toArray();

  const desiredSet = new Set(activeMediaIds);
  for (const item of dogMedia) {
    const currentlyLinked = item.linkedHealthIds.includes(healthId);
    const shouldBeLinked = desiredSet.has(item.id);
    if (currentlyLinked === shouldBeLinked) continue;

    const nextLinks = shouldBeLinked
      ? [...item.linkedHealthIds, healthId]
      : item.linkedHealthIds.filter((id) => id !== healthId);

    // Keep underlying document/media file intact even if unlinked or record deleted (`v6 p. 18, 25`)
    await commitLocalEntityMutation(
      db.mediaItems,
      "media_item",
      {
        ...item,
        linkedHealthIds: nextLinks,
        lastModifiedByDeviceId: ctx.deviceId,
      },
      "update",
      3,
    );
  }
}

export async function syncMediaLinksForSession(
  ctx: WriteMetadataContext,
  dogId: string,
  sessionId: string,
  activeMediaIds: readonly string[],
): Promise<void> {
  const db = getUlvenikDb();
  const dogMedia = await db.mediaItems
    .where("dogId")
    .equals(dogId)
    .filter((m) => !m.isDeleted)
    .toArray();

  const desiredSet = new Set(activeMediaIds);
  for (const item of dogMedia) {
    const currentlyLinked = item.linkedSessionIds.includes(sessionId);
    const shouldBeLinked = desiredSet.has(item.id);
    if (currentlyLinked === shouldBeLinked) continue;

    const nextLinks = shouldBeLinked
      ? [...item.linkedSessionIds, sessionId]
      : item.linkedSessionIds.filter((id) => id !== sessionId);

    // Preserve media library file cleanly when unlinked from a session
    await commitLocalEntityMutation(
      db.mediaItems,
      "media_item",
      {
        ...item,
        linkedSessionIds: nextLinks,
        lastModifiedByDeviceId: ctx.deviceId,
      },
      "update",
      3,
    );
  }
}

/**
 * React hook resolving a local IndexedDB mediaId into a safe revocable Object URL.
 */
export function useMediaObjectUrl(mediaId?: string | null): string | null {
  const mediaRecord = useLiveQuery(async () => {
    if (!mediaId) return null;
    const db = getUlvenikDb();
    const item = await db.mediaItems.get(mediaId);
    if (!item || item.isDeleted || !item.localBlobKey) return null;
    const blobRec = await db.mediaBlobs.get(item.localBlobKey);
    return blobRec?.blob ?? null;
  }, [mediaId]);

  const [entry, setEntry] = useState<{ blob: Blob; url: string } | null>(null);

  useEffect(() => {
    if (!mediaRecord) {
      return;
    }
    const url = URL.createObjectURL(mediaRecord);
    const frameId = requestAnimationFrame(() => {
      setEntry({ blob: mediaRecord, url });
    });
    return () => {
      cancelAnimationFrame(frameId);
      URL.revokeObjectURL(url);
    };
  }, [mediaRecord]);

  return mediaRecord && entry?.blob === mediaRecord ? entry.url : null;
}

export async function toggleMediaFavourite(
  ctx: WriteMetadataContext,
  mediaId: string,
): Promise<boolean> {
  const db = getUlvenikDb();
  const existing = await db.mediaItems.get(mediaId);
  if (!existing || existing.isDeleted) return false;
  const next = !existing.isFavourite;
  await commitLocalEntityMutation(
    db.mediaItems,
    "media_item",
    {
      ...existing,
      isFavourite: next,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    3,
  );
  return next;
}

export async function updateMediaItemDetails(
  ctx: WriteMetadataContext,
  mediaId: string,
  updates: {
    readonly title?: string | null;
    readonly notes?: string | null;
    readonly originalDate?: string;
  },
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.mediaItems.get(mediaId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.mediaItems,
    "media_item",
    {
      ...existing,
      title:
        updates.title !== undefined
          ? updates.title?.trim() || null
          : existing.title,
      notes:
        updates.notes !== undefined
          ? updates.notes?.trim() || null
          : existing.notes,
      originalDate: updates.originalDate ?? existing.originalDate,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    3,
  );
}

export async function addMediaToPersonalCollections(
  ctx: WriteMetadataContext,
  mediaIds: readonly string[],
  collectionIdsToAdd: readonly string[],
): Promise<void> {
  if (mediaIds.length === 0 || collectionIdsToAdd.length === 0) return;
  const db = getUlvenikDb();
  for (const mediaId of mediaIds) {
    const existing = await db.mediaItems.get(mediaId);
    if (!existing || existing.isDeleted) continue;
    const merged = Array.from(
      new Set([...existing.collectionIds, ...collectionIdsToAdd]),
    );
    await commitLocalEntityMutation(
      db.mediaItems,
      "media_item",
      {
        ...existing,
        collectionIds: merged,
        lastModifiedByDeviceId: ctx.deviceId,
      },
      "update",
      3,
    );
  }
}

export async function removeMediaFromPersonalCollection(
  ctx: WriteMetadataContext,
  mediaId: string,
  collectionId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.mediaItems.get(mediaId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.mediaItems,
    "media_item",
    {
      ...existing,
      collectionIds: existing.collectionIds.filter((c) => c !== collectionId),
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    3,
  );
}

export async function linkMediaToRecords(
  ctx: WriteMetadataContext,
  mediaId: string,
  targets: {
    readonly sessionIds?: readonly string[];
    readonly healthIds?: readonly string[];
    readonly competitionIds?: readonly string[];
  },
): Promise<void> {
  const db = getUlvenikDb();
  const item = await db.mediaItems.get(mediaId);
  if (!item || item.isDeleted) return;

  const nextSessions = Array.from(
    new Set([...item.linkedSessionIds, ...(targets.sessionIds ?? [])]),
  );
  const nextHealth = Array.from(
    new Set([...item.linkedHealthIds, ...(targets.healthIds ?? [])]),
  );
  const nextComp = Array.from(
    new Set([...item.linkedCompetitionIds, ...(targets.competitionIds ?? [])]),
  );

  await commitLocalEntityMutation(
    db.mediaItems,
    "media_item",
    {
      ...item,
      linkedSessionIds: nextSessions,
      linkedHealthIds: nextHealth,
      linkedCompetitionIds: nextComp,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    3,
  );

  for (const sid of targets.sessionIds ?? []) {
    const s = await db.sessions.get(sid);
    if (s && !s.isDeleted && !s.mediaIds.includes(mediaId)) {
      await commitLocalEntityMutation(
        db.sessions,
        "session",
        { ...s, mediaIds: [...s.mediaIds, mediaId], lastModifiedByDeviceId: ctx.deviceId },
        "update",
        2,
      );
    }
  }
  for (const hid of targets.healthIds ?? []) {
    const h = await db.healthRecords.get(hid);
    if (h && !h.isDeleted && !h.mediaIds.includes(mediaId)) {
      await commitLocalEntityMutation(
        db.healthRecords,
        "health_record",
        { ...h, mediaIds: [...h.mediaIds, mediaId], lastModifiedByDeviceId: ctx.deviceId },
        "update",
        2,
      );
    }
  }
  for (const cid of targets.competitionIds ?? []) {
    const c = await db.competitions.get(cid);
    if (c && !c.isDeleted && !c.mediaIds.includes(mediaId)) {
      await commitLocalEntityMutation(
        db.competitions,
        "competition",
        { ...c, mediaIds: [...c.mediaIds, mediaId], lastModifiedByDeviceId: ctx.deviceId },
        "update",
        2,
      );
    }
  }
}

export async function unlinkMediaFromRecord(
  ctx: WriteMetadataContext,
  mediaId: string,
  refType: "session" | "health" | "competition",
  refId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const item = await db.mediaItems.get(mediaId);
  if (!item || item.isDeleted) return;

  await commitLocalEntityMutation(
    db.mediaItems,
    "media_item",
    {
      ...item,
      linkedSessionIds:
        refType === "session"
          ? item.linkedSessionIds.filter((x) => x !== refId)
          : item.linkedSessionIds,
      linkedHealthIds:
        refType === "health"
          ? item.linkedHealthIds.filter((x) => x !== refId)
          : item.linkedHealthIds,
      linkedCompetitionIds:
        refType === "competition"
          ? item.linkedCompetitionIds.filter((x) => x !== refId)
          : item.linkedCompetitionIds,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "update",
    3,
  );

  if (refType === "session") {
    const s = await db.sessions.get(refId);
    if (s && !s.isDeleted && s.mediaIds.includes(mediaId)) {
      await commitLocalEntityMutation(
        db.sessions,
        "session",
        {
          ...s,
          mediaIds: s.mediaIds.filter((m) => m !== mediaId),
          lastModifiedByDeviceId: ctx.deviceId,
        },
        "update",
        2,
      );
    }
  } else if (refType === "health") {
    const h = await db.healthRecords.get(refId);
    if (h && !h.isDeleted && h.mediaIds.includes(mediaId)) {
      await commitLocalEntityMutation(
        db.healthRecords,
        "health_record",
        {
          ...h,
          mediaIds: h.mediaIds.filter((m) => m !== mediaId),
          lastModifiedByDeviceId: ctx.deviceId,
        },
        "update",
        2,
      );
    }
  } else if (refType === "competition") {
    const c = await db.competitions.get(refId);
    if (c && !c.isDeleted && c.mediaIds.includes(mediaId)) {
      await commitLocalEntityMutation(
        db.competitions,
        "competition",
        {
          ...c,
          mediaIds: c.mediaIds.filter((m) => m !== mediaId),
          lastModifiedByDeviceId: ctx.deviceId,
        },
        "update",
        2,
      );
    }
  }
}

export async function deleteMediaItemsWithLinks(
  ctx: WriteMetadataContext,
  mediaIds: readonly string[],
): Promise<void> {
  const db = getUlvenikDb();
  const idSet = new Set(mediaIds);
  for (const mediaId of idSet) {
    const item = await db.mediaItems.get(mediaId);
    if (!item || item.isDeleted) continue;

    for (const sid of item.linkedSessionIds) {
      await unlinkMediaFromRecord(ctx, mediaId, "session", sid);
    }
    for (const hid of item.linkedHealthIds) {
      await unlinkMediaFromRecord(ctx, mediaId, "health", hid);
    }
    for (const cid of item.linkedCompetitionIds) {
      await unlinkMediaFromRecord(ctx, mediaId, "competition", cid);
    }
    await softDeleteMediaItem(ctx, mediaId);
  }
}

export async function createPersonalMediaCollection(
  ctx: WriteMetadataContext,
  dogId: string,
  name: string,
  description?: string | null,
): Promise<MediaCollectionRecord> {
  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();
  const record: MediaCollectionRecord = {
    ...createBaseFields(ctx, nowIso),
    dogId,
    name: name.trim(),
    description: description?.trim() || null,
  };
  return commitLocalEntityMutation(
    db.mediaCollections,
    "media_collection",
    record,
    "create",
    3,
  );
}

export async function deletePersonalMediaCollection(
  ctx: WriteMetadataContext,
  collectionId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.mediaCollections.get(collectionId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.mediaCollections,
    "media_collection",
    {
      ...existing,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "soft_delete",
    3,
  );
}

export async function getMediaBlobForItem(mediaId: string): Promise<Blob | null> {
  const db = getUlvenikDb();
  const item = await db.mediaItems.get(mediaId);
  if (!item || item.isDeleted || !item.localBlobKey) return null;
  const blobRec = await db.mediaBlobs.get(item.localBlobKey);
  return blobRec?.blob ?? null;
}
