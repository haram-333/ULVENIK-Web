import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { formatDogAgeLabel } from "@/core/domain/datetime";
import {
  archiveDog,
  createOrUpdateDog,
  filterAndSortDogs,
  softDeleteDog,
} from "@/core/repositories/dogs-repository";
import {
  addToSchedule,
  cancelScheduledSession,
  completeScheduledSession,
  saveHomeWidgetLayout,
  updateReminderActionStatus,
} from "@/core/repositories/home-repository";
import {
  APPROVED_DASHBOARD_GREETINGS,
  formatDashboardGreeting,
} from "@/features/home/greetings";

const TEST_CTX = { ownerUserId: "user-phase3", deviceId: "web-test-1" };

describe("Phase 3: Home Dashboard, Greetings, Widgets & Dogs Profile Flows", () => {
  beforeEach(async () => {
    const db = getUlvenikDb();
    await db.open();
    await Promise.all([
      db.dogs.clear(),
      db.sessions.clear(),
      db.healthReminders.clear(),
      db.mediaItems.clear(),
      db.mediaBlobs.clear(),
      db.homeWidgets.clear(),
      db.syncOutbox.clear(),
    ]);
  });

  it("creates dog profile with exact 2 years age override and independent Square/Wide crops", async () => {
    const squareBlob = new Blob(["square-img"], { type: "image/webp" });
    const wideBlob = new Blob(["wide-img"], { type: "image/webp" });

    const created = await createOrUpdateDog(TEST_CTX, {
      name: "Bramble",
      breed: "Belgian Malinois",
      sex: "male",
      ownershipGroup: "my_dogs",
      ageYearsOverride: 2,
      thumbnailBlob: squareBlob,
      coverBlob: wideBlob,
    });

    expect(created.name).toBe("Bramble");
    expect(created.ageYearsOverride).toBe(2);
    expect(formatDogAgeLabel(created.dateOfBirthIso, created.ageYearsOverride)).toBe(
      "2 years",
    );
    expect(created.thumbnailMediaId).toBeTruthy();
    expect(created.coverMediaId).toBeTruthy();
    expect(created.thumbnailMediaId).not.toBe(created.coverMediaId);

    const db = getUlvenikDb();
    const storedDog = await db.dogs.get(created.id);
    expect(storedDog?.ageYearsOverride).toBe(2);
  });

  it("filters, sorts, archives, restores, and soft-deletes dogs cleanly", async () => {
    const dogA = await createOrUpdateDog(TEST_CTX, {
      name: "Zelda",
      breed: "German Shepherd",
      sex: "female",
      ownershipGroup: "my_dogs",
      ageYearsOverride: 3,
    });
    const dogB = await createOrUpdateDog(TEST_CTX, {
      name: "Ajax",
      breed: "Dutch Shepherd",
      sex: "male",
      ownershipGroup: "client_dogs",
      ageYearsOverride: 4,
    });

    const db = getUlvenikDb();
    const allDogs = await db.dogs.toArray();

    const alpha = filterAndSortDogs(allDogs, {
      ownershipGroup: "all",
      sort: "alphabetical",
    });
    expect(alpha.map((d) => d.name)).toEqual(["Ajax", "Zelda"]);

    const clientOnly = filterAndSortDogs(allDogs, {
      ownershipGroup: "client_dogs",
      search: "dutch",
    });
    expect(clientOnly.map((d) => d.id)).toEqual([dogB.id]);

    const activityMap = new Map<string, string>([
      [dogA.id, "2026-11-26T12:00:00Z"],
      [dogB.id, "2026-11-25T10:00:00Z"],
    ]);
    const recentFirst = filterAndSortDogs(allDogs, {
      ownershipGroup: "all",
      sort: "recent",
      recentActivityMap: activityMap,
    });
    expect(recentFirst.map((d) => d.name)).toEqual(["Zelda", "Ajax"]);

    await archiveDog(TEST_CTX, dogA.id, true, true);
    const activeAfterArchive = filterAndSortDogs(await db.dogs.toArray(), {
      ownershipGroup: "all",
    });
    expect(activeAfterArchive.map((d) => d.name)).toEqual(["Ajax"]);

    await archiveDog(TEST_CTX, dogA.id, false);
    await softDeleteDog(TEST_CTX, dogB.id);
    const afterDelete = filterAndSortDogs(await db.dogs.toArray(), {
      ownershipGroup: "all",
    });
    expect(afterDelete.map((d) => d.name)).toEqual(["Zelda"]);
  });

  it("handles scheduled sessions and custom reminders through completion and cancellation", async () => {
    const dog = await createOrUpdateDog(TEST_CTX, {
      name: "Koda",
      breed: "Border Collie",
      sex: "male",
      ownershipGroup: "my_dogs",
      ageYearsOverride: 1,
    });

    const scheduledAtIso = "2026-11-26T14:00:00.000Z";
    await addToSchedule(TEST_CTX, {
      kind: "training",
      dogId: dog.id,
      title: "Calmness & Settling",
      scheduledAtIso,
    });
    await addToSchedule(TEST_CTX, {
      kind: "custom_reminder",
      dogId: dog.id,
      title: "Evening Joint Supplement",
      scheduledAtIso,
    });

    const db = getUlvenikDb();
    const sessions = await db.sessions.toArray();
    const reminders = await db.healthReminders.toArray();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].isScheduled).toBe(true);
    expect(reminders).toHaveLength(1);
    expect(reminders[0].actionStatus).toBe("pending");

    await completeScheduledSession(TEST_CTX, sessions[0].id, 20);
    await updateReminderActionStatus(TEST_CTX, reminders[0].id, "completed");

    const updatedSession = await db.sessions.get(sessions[0].id);
    const updatedReminder = await db.healthReminders.get(reminders[0].id);
    expect(updatedSession?.scheduledStatus).toBe("completed");
    expect(updatedSession?.durationSeconds).toBe(1200);
    expect(updatedReminder?.actionStatus).toBe("completed");

    await addToSchedule(TEST_CTX, {
      kind: "sc",
      dogId: dog.id,
      title: "Balance Pad Drill",
      scheduledAtIso: "2026-11-27T10:00:00.000Z",
    });
    const allSessions = await db.sessions.toArray();
    const plannedSc = allSessions.find((s) => s.title === "Balance Pad Drill");
    expect(plannedSc).toBeDefined();
    if (plannedSc) {
      await cancelScheduledSession(TEST_CTX, plannedSc.id);
      const cancelled = await db.sessions.get(plannedSc.id);
      expect(cancelled?.scheduledStatus).toBe("cancelled");
    }
  });

  it("persists draft home widget additions, resizing, dog scoping, and soft-deletes", async () => {
    await saveHomeWidgetLayout(TEST_CTX, [
      { widgetType: "recent_records", size: "medium", scopedDogId: "all_dogs" },
      { widgetType: "active_goals", size: "small", scopedDogId: "dog-123" },
    ]);

    const db = getUlvenikDb();
    const active1 = (await db.homeWidgets.toArray())
      .filter((w) => !w.isDeleted)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    expect(active1).toHaveLength(2);
    expect(active1[0].size).toBe("medium");
    expect(active1[1].scopedDogId).toBe("dog-123");

    await saveHomeWidgetLayout(TEST_CTX, [
      {
        id: active1[0].id,
        widgetType: "recent_records",
        size: "large",
        scopedDogId: "all_dogs",
      },
    ]);

    const allWidgets = await db.homeWidgets.toArray();
    const surviving = allWidgets.filter((w) => !w.isDeleted);
    const removed = allWidgets.filter((w) => w.isDeleted);
    expect(surviving).toHaveLength(1);
    expect(surviving[0].size).toBe("large");
    expect(removed).toHaveLength(1);
  });

  it("provides exact 15 approved dashboard greetings with optional user name formatting", () => {
    expect(APPROVED_DASHBOARD_GREETINGS).toHaveLength(15);
    expect(formatDashboardGreeting(0, "Alex")).toBe("Ready to work, Alex?");
    expect(formatDashboardGreeting(0, "")).toBe("Ready to work?");
    expect(formatDashboardGreeting(5, "Alex")).toBe("Progress is earned.");
  });
});
