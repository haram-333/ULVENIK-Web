import { getUlvenikDb } from "@/core/db/dexie-db";
import type { DogRecord, DogSex } from "@/core/db/schema";
import type { DogOwnershipGroup } from "@/core/permissions/rbac";
import { saveCroppedMediaBlob } from "@/core/repositories/media-repository";
import { generateRecordId } from "@/core/sync/offline-engine";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";

export interface DogListFilters {
  readonly ownershipGroup: DogOwnershipGroup | "all";
  readonly search?: string;
  readonly breed?: string;
  readonly sex?: DogSex | "all";
  readonly sort?: "alphabetical" | "recent";
  readonly recentActivityMap?: ReadonlyMap<string, string>;
}

export interface UpsertDogInput {
  readonly id?: string;
  readonly name: string;
  readonly breed: string;
  readonly sex: DogSex;
  readonly ownershipGroup: DogOwnershipGroup;
  readonly dateOfBirthIso?: string | null;
  readonly ageYearsOverride?: number | null;
  readonly isMemorial?: boolean;
  readonly thumbnailBlob?: Blob | null;
  readonly coverBlob?: Blob | null;
  readonly keepExistingThumbnailId?: string | null;
  readonly keepExistingCoverId?: string | null;
}

export async function createOrUpdateDog(
  ctx: WriteMetadataContext,
  input: UpsertDogInput,
): Promise<DogRecord> {
  const db = getUlvenikDb();
  const existing = input.id ? await db.dogs.get(input.id) : undefined;
  const dogId = existing?.id ?? generateRecordId();
  const nowIso = new Date().toISOString();

  let thumbnailMediaId =
    input.keepExistingThumbnailId !== undefined
      ? input.keepExistingThumbnailId
      : (existing?.thumbnailMediaId ?? null);

  let coverMediaId =
    input.keepExistingCoverId !== undefined
      ? input.keepExistingCoverId
      : (existing?.coverMediaId ?? null);

  if (input.thumbnailBlob) {
    const thumbItem = await saveCroppedMediaBlob({
      ctx,
      dogId,
      fileName: `${input.name.trim()}-square.webp`,
      croppedBlob: input.thumbnailBlob,
      title: `${input.name.trim()} Photo`,
    });
    thumbnailMediaId = thumbItem.id;
  }
  if (input.coverBlob) {
    const coverItem = await saveCroppedMediaBlob({
      ctx,
      dogId,
      fileName: `${input.name.trim()}-cover.webp`,
      croppedBlob: input.coverBlob,
      title: `${input.name.trim()} Cover`,
    });
    coverMediaId = coverItem.id;
  } else if (input.thumbnailBlob && !coverMediaId) {
    coverMediaId = thumbnailMediaId;
  }

  const record: DogRecord = existing
    ? {
        ...existing,
        name: input.name.trim(),
        breed: input.breed.trim(),
        sex: input.sex,
        ownershipGroup: input.ownershipGroup,
        dateOfBirthIso: input.dateOfBirthIso ?? null,
        ageYearsOverride: input.ageYearsOverride ?? null,
        isMemorial: Boolean(input.isMemorial),
        thumbnailMediaId,
        coverMediaId,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso, dogId),
        name: input.name.trim(),
        breed: input.breed.trim(),
        sex: input.sex,
        ownershipGroup: input.ownershipGroup,
        dateOfBirthIso: input.dateOfBirthIso ?? null,
        ageYearsOverride: input.ageYearsOverride ?? null,
        isMemorial: Boolean(input.isMemorial),
        thumbnailMediaId,
        coverMediaId,
      };

  return commitLocalEntityMutation(
    db.dogs,
    "dog",
    record,
    existing ? "update" : "create",
    1,
  );
}

export async function archiveDog(
  ctx: WriteMetadataContext,
  dogId: string,
  archived: boolean,
  isMemorial?: boolean,
): Promise<DogRecord | null> {
  const db = getUlvenikDb();
  const dog = await db.dogs.get(dogId);
  if (!dog || dog.isDeleted) return null;

  return commitLocalEntityMutation(
    db.dogs,
    "dog",
    {
      ...dog,
      isArchived: archived,
      isMemorial: isMemorial !== undefined ? isMemorial : dog.isMemorial,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    archived ? "archive" : "restore",
    1,
  );
}

export async function softDeleteDog(
  ctx: WriteMetadataContext,
  dogId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const dog = await db.dogs.get(dogId);
  if (!dog) return;
  const nowIso = new Date().toISOString();

  await commitLocalEntityMutation(
    db.dogs,
    "dog",
    {
      ...dog,
      isDeleted: true,
      deletedAt: nowIso,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "soft_delete",
    1,
  );
}

export function filterAndSortDogs(
  dogs: readonly DogRecord[],
  filters: DogListFilters,
): DogRecord[] {
  const q = (filters.search ?? "").trim().toLowerCase();
  const breedFilter = (filters.breed ?? "").trim().toLowerCase();

  const matching = dogs.filter((d) => {
    if (d.isDeleted || d.isArchived) return false;
    if (
      filters.ownershipGroup !== "all" &&
      d.ownershipGroup !== filters.ownershipGroup
    ) {
      return false;
    }
    if (filters.sex && filters.sex !== "all" && d.sex !== filters.sex) {
      return false;
    }
    if (breedFilter && d.breed.toLowerCase() !== breedFilter) {
      return false;
    }
    if (q) {
      const hay = `${d.name} ${d.breed}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (filters.sort === "recent" && filters.recentActivityMap) {
    const map = filters.recentActivityMap;
    return [...matching].sort((a, b) => {
      const ta = map.get(a.id) ?? "";
      const tb = map.get(b.id) ?? "";
      if (ta !== tb) return tb.localeCompare(ta);
      return a.name.localeCompare(b.name);
    });
  }

  return [...matching].sort((a, b) => a.name.localeCompare(b.name));
}
