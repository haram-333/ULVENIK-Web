import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { getUlvenikDb } from "@/core/db/dexie-db";
import {
  computeMediaStorageStats,
  filterAndSortDogMedia,
} from "@/core/domain/media";
import { createOrUpdateDog } from "@/core/repositories/dogs-repository";
import { upsertHealthRecord } from "@/core/repositories/health-repository";
import {
  addMediaToPersonalCollections,
  createPersonalMediaCollection,
  deleteMediaItemsWithLinks,
  linkMediaToRecords,
  saveSessionMediaFile,
  toggleMediaFavourite,
  unlinkMediaFromRecord,
  updateMediaItemDetails,
} from "@/core/repositories/media-repository";
import { saveOrUpdateSession } from "@/core/repositories/session-repository";
import { upsertSkill } from "@/core/repositories/training-repository";

const CTX = { ownerUserId: "user-phase7", deviceId: "dev-phase7" };

async function clearMediaTables() {
  const db = getUlvenikDb();
  await db.open();
  await Promise.all([
    db.dogs.clear(),
    db.skills.clear(),
    db.exercises.clear(),
    db.scActivities.clear(),
    db.sports.clear(),
    db.sessions.clear(),
    db.healthRecords.clear(),
    db.competitions.clear(),
    db.mediaItems.clear(),
    db.mediaCollections.clear(),
    db.mediaBlobs.clear(),
  ]);
}

describe("Phase 7 — Dog Profile Media Library, Collections, Search, Linking & Storage", () => {
  beforeEach(async () => {
    await clearMediaTables();
  });

  it("keeps multi-linked items single-tile, separates backdated sort vs upload sort, and searches linked skill names", async () => {
    const dog = await createOrUpdateDog(CTX, {
      name: "Koda",
      breed: "Malinois",
      sex: "male",
      ownershipGroup: "my_dogs",
    });

    const skill = await upsertSkill(CTX, {
      dogId: dog.id,
      name: "Heelwork",
    });

    const session = await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      title: "Morning Line Work",
      originalDate: "2026-11-15T09:00:00Z",
      durationSeconds: 1200,
      timerUsed: false,
      trainingItems: [{ skillId: skill.id }],
      isDraft: false,
    });

    const health = await upsertHealthRecord(CTX, {
      dogId: dog.id,
      category: "vet_visit",
      title: "Orthopedic Check",
      originalDate: "2026-11-16",
    });

    // Older recorded media uploaded BEFORE newer recorded media -> tests Newest (media date) vs Recently Added (upload date)
    const recentFileRecordedToday = await saveSessionMediaFile({
      ctx: CTX,
      dogId: dog.id,
      file: new Blob(["today-photo"], { type: "image/jpeg" }),
      fileName: "field.jpg",
      kind: "photo",
      originalDateIso: "2026-11-28T10:00:00Z",
    });

    // Ensure distinct createdAt tick
    await new Promise((r) => setTimeout(r, 15));

    const backdatedClip = await saveSessionMediaFile({
      ctx: CTX,
      dogId: dog.id,
      file: new Blob(["backdated-video"], { type: "video/mp4" }),
      fileName: "clip_01.mp4",
      kind: "video",
      originalDateIso: "2026-10-05T10:00:00Z",
    });

    // Link backdated untitled clip to BOTH a Training Session (skill Heelwork) and a Health Record
    await linkMediaToRecords(CTX, backdatedClip.id, {
      sessionIds: [session.id],
      healthIds: [health.id],
    });

    const db = getUlvenikDb();
    const loadInputs = async () => ({
      dogId: dog.id,
      mediaItems: await db.mediaItems.toArray(),
      sessions: await db.sessions.toArray(),
      skills: await db.skills.toArray(),
      exercises: await db.exercises.toArray(),
      scActivities: await db.scActivities.toArray(),
      sports: await db.sports.toArray(),
      healthRecords: await db.healthRecords.toArray(),
      competitions: await db.competitions.toArray(),
      personalCollections: await db.mediaCollections.toArray(),
    });

    // 1. Appears ONCE in All despite 2 linked records
    const newestOrder = filterAndSortDogMedia({
      ...(await loadInputs()),
      tabKind: "all",
      sortBy: "newest",
    });
    expect(newestOrder.items).toHaveLength(2);
    expect(newestOrder.items[0].id).toBe(recentFileRecordedToday.id);
    expect(newestOrder.items[1].id).toBe(backdatedClip.id);

    // 2. Recently Added puts backdated clip FIRST because it was uploaded later
    const recentlyAddedOrder = filterAndSortDogMedia({
      ...(await loadInputs()),
      tabKind: "all",
      sortBy: "recently_added",
    });
    expect(recentlyAddedOrder.items[0].id).toBe(backdatedClip.id);

    // 3. Searching "heelwork" finds the untitled clip via its linked session's skill!
    const linkedSearch = filterAndSortDogMedia({
      ...(await loadInputs()),
      query: "heelwork",
    });
    expect(linkedSearch.items).toHaveLength(1);
    expect(linkedSearch.items[0].id).toBe(backdatedClip.id);

    // 4. Rename Skill "Heelwork" -> "Precision Heel" -> automatic collection label updates live!
    await upsertSkill(CTX, {
      id: skill.id,
      dogId: dog.id,
      name: "Precision Heel",
    });
    const refreshedAuto = filterAndSortDogMedia(await loadInputs());
    expect(refreshedAuto.autoCollections.some((c) => c.name === "Precision Heel")).toBe(
      true,
    );
  });

  it("manages Personal & Automatic Collections, Favourite toggles, Storage stats, and safe Unlink vs Delete", async () => {
    const dog = await createOrUpdateDog(CTX, {
      name: "Bramble",
      breed: "Collie",
      sex: "female",
      ownershipGroup: "my_dogs",
    });
    const dog2 = await createOrUpdateDog(CTX, {
      name: "Other",
      breed: "Lab",
      sex: "male",
      ownershipGroup: "my_dogs",
    });

    const skill = await upsertSkill(CTX, { dogId: dog.id, name: "Recall" });
    const session = await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      title: "Park Recall",
      originalDate: "2026-11-20T09:00:00Z",
      durationSeconds: 900,
      timerUsed: false,
      trainingItems: [{ skillId: skill.id }],
      isDraft: false,
    });

    const pdf = await saveSessionMediaFile({
      ctx: CTX,
      dogId: dog.id,
      file: new Blob(["%PDF-1.4 demo document payload"], { type: "application/pdf" }),
      fileName: "vaccine_cert.pdf",
      kind: "document",
      linkedSessionId: session.id,
    });

    const otherMedia = await saveSessionMediaFile({
      ctx: CTX,
      dogId: dog2.id,
      file: new Blob(["dog2-img"], { type: "image/png" }),
      fileName: "dog2.png",
      kind: "photo",
    });
    expect(otherMedia.dogId).toBe(dog2.id);

    const personalCol = await createPersonalMediaCollection(CTX, dog.id, "Competition Prep");
    await addMediaToPersonalCollections(CTX, [pdf.id], [personalCol.id]);
    await toggleMediaFavourite(CTX, pdf.id);
    await updateMediaItemDetails(CTX, pdf.id, { title: "Updated Cert" });

    const db = getUlvenikDb();
    const updatedPdf = await db.mediaItems.get(pdf.id);
    expect(updatedPdf?.isFavourite).toBe(true);
    expect(updatedPdf?.title).toBe("Updated Cert");

    // Unlink from session -> removes automatic "Recall" membership while keeping file & Personal collection!
    await unlinkMediaFromRecord(CTX, pdf.id, "session", session.id);
    const afterUnlink = filterAndSortDogMedia({
      dogId: dog.id,
      mediaItems: await db.mediaItems.toArray(),
      sessions: await db.sessions.toArray(),
      skills: await db.skills.toArray(),
      exercises: [],
      scActivities: [],
      sports: [],
      healthRecords: [],
      personalCollections: await db.mediaCollections.toArray(),
      collectionIdFilter: personalCol.id,
    });
    expect(afterUnlink.items).toHaveLength(1);
    expect(afterUnlink.autoCollections).toHaveLength(0);

    // Storage calculation per dog vs overall
    const storageStats = computeMediaStorageStats(await db.mediaItems.toArray(), dog.id);
    expect(storageStats.documentCount).toBe(1);
    expect(storageStats.photoCount).toBe(0);
    expect(storageStats.totalBytes).toBeGreaterThan(10);

    // Bulk delete cleans up links cleanly
    await linkMediaToRecords(CTX, pdf.id, { sessionIds: [session.id] });
    await deleteMediaItemsWithLinks(CTX, [pdf.id]);
    const sessionAfterDelete = await db.sessions.get(session.id);
    expect(sessionAfterDelete?.mediaIds).toHaveLength(0);
    expect((await db.mediaItems.get(pdf.id))?.isDeleted).toBe(true);
  });
});
