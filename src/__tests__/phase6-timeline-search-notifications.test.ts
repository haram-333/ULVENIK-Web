import "fake-indexeddb/auto";
import { describe, expect, it, beforeEach } from "vitest";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  DogRecord,
  HealthRecord,
  HealthReminderRecord,
  MediaItemRecord,
  SessionRecord,
} from "@/core/db/schema";
import { generateCompareExportFile, generateTimelineExportFile } from "@/core/domain/exports";
import { buildNotificationInbox } from "@/core/domain/notifications";
import { searchAllWorkspaceRecords } from "@/core/domain/search";
import {
  buildLocationClusters,
  buildTimelineEntries,
  computeComparePeriods,
  computeTimelineStats,
  findMemoryGroups,
  matchBuiltInSmartCollection,
} from "@/core/domain/timeline";
import { createOrUpdateDog } from "@/core/repositories/dogs-repository";
import { upsertHealthRecord } from "@/core/repositories/health-repository";
import { saveSessionMediaFile } from "@/core/repositories/media-repository";
import {
  dismissNotifications,
} from "@/core/repositories/notifications-repository";
import { saveOrUpdateSession } from "@/core/repositories/session-repository";
import {
  archiveTimelineEvent,
  removeDeletedTimelineReference,
  restoreTimelineEvents,
  upsertManualMilestone,
} from "@/core/repositories/timeline-repository";

const CTX = { ownerUserId: "user-phase6", deviceId: "dev-phase6" };

async function clearAllTables() {
  const db = getUlvenikDb();
  await db.open();
  await Promise.all([
    db.dogs.clear(),
    db.sessions.clear(),
    db.healthRecords.clear(),
    db.healthReminders.clear(),
    db.goals.clear(),
    db.competitions.clear(),
    db.mediaItems.clear(),
    db.mediaBlobs.clear(),
    db.timelineAnnotations.clear(),
    db.smartCollections.clear(),
    db.notifications.clear(),
    db.recentSearches.clear(),
    db.skills.clear(),
    db.exercises.clear(),
    db.scActivities.clear(),
    db.rewards.clear(),
    db.equipment.clear(),
  ]);
}

describe("Phase 6 — Timeline, Calendar, Search, Notifications & Real Exports", () => {
  beforeEach(async () => {
    await clearAllTables();
  });

  it("unifies Timeline records without inventing attachment events and enforces Timeline Archive deleted-original boundary", async () => {
    const dog = await createOrUpdateDog(CTX, {
      name: "Koda",
      breed: "Malinois",
      sex: "male",
      ownershipGroup: "my_dogs",
    });

    const media = await saveSessionMediaFile({
      ctx: CTX,
      dogId: dog.id,
      file: new Blob(["photo"], { type: "image/png" }),
      fileName: "heelwork.png",
      kind: "photo",
      originalDateIso: "2026-11-10T09:00:00Z",
    });

    const session = await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      title: "Morning Heelwork",
      originalDate: "2026-11-10T09:00:00Z",
      durationSeconds: 1800,
      timerUsed: false,
      mediaIds: [media.id],
      isDraft: false,
      latitude: 51.5074,
      longitude: -0.1278,
      locationName: "Hyde Park",
    });

    const milestone = await upsertManualMilestone(CTX, {
      dogId: dog.id,
      title: "First Off-Lead Walk",
      originalDate: "2025-11-28",
      notes: "Zero recalls missed.",
    });

    const db = getUlvenikDb();
    let entries = buildTimelineEntries({
      dogs: [dog],
      sessions: await db.sessions.toArray(),
      healthRecords: await db.healthRecords.toArray(),
      goals: [],
      annotations: await db.timelineAnnotations.toArray(),
      mediaItems: await db.mediaItems.toArray(),
      includeTimelineArchived: false,
    });

    // Strictly 2 distinct originals (1 session + 1 manual milestone) — NEVER a separate attachment upload event
    expect(entries).toHaveLength(2);
    const sEntry = entries.find((e) => e.sourceId === session.id)!;
    expect(sEntry.hasPhotoOrVideo).toBe(true);
    expect(sEntry.routeHref).toBe(`/sessions/${session.id}`);
    expect(entries.find((e) => e.sourceId === milestone.id)?.routeHref).toBe(
      `/timeline/milestones/${milestone.id}`,
    );

    // Archive from Timeline -> hides on main Timeline without altering underlying session
    await archiveTimelineEvent(CTX, sEntry);
    const rawSessionAfterArchive = await db.sessions.get(session.id);
    expect(rawSessionAfterArchive?.isArchived).toBe(false);

    // Permanently soft-delete the original session while keeping Timeline Archive entry
    await db.sessions.update(session.id, { isDeleted: true });
    entries = buildTimelineEntries({
      dogs: [dog],
      sessions: await db.sessions.filter((s) => !s.isDeleted).toArray(),
      healthRecords: [],
      goals: [],
      annotations: await db.timelineAnnotations.filter((a) => !a.isDeleted).toArray(),
      mediaItems: await db.mediaItems.toArray(),
      includeTimelineArchived: true,
    });
    const deletedArchiveRow = entries.find((e) => e.sourceId === session.id)!;
    expect(deletedArchiveRow.isOriginalDeleted).toBe(true);
    expect(deletedArchiveRow.title).toBe("Morning Heelwork");

    // Removing leftover reference preserves independent Media item intact
    await removeDeletedTimelineReference(CTX, "session", session.id);
    const mediaStillPresent = await db.mediaItems.get(media.id);
    expect(mediaStillPresent?.isDeleted).toBe(false);

    // Restore non-deleted milestone from archive roundtrip
    const milestoneEntry = entries.find((e) => e.sourceId === milestone.id)!;
    await archiveTimelineEvent(CTX, milestoneEntry);
    const res = await restoreTimelineEvents(CTX, [
      { sourceType: "milestone", sourceId: milestone.id },
    ]);
    expect(res.restoredCount).toBe(1);
  });

  it("computes Statistics, Compare periods, Smart Collections, Memories, and Map Clusters accurately", async () => {
    const dog: DogRecord = await createOrUpdateDog(CTX, {
      name: "Bramble",
      breed: "Border Collie",
      sex: "female",
      ownershipGroup: "my_dogs",
    });

    await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      title: "Oct Tracking",
      originalDate: "2026-10-15T08:30:00Z",
      durationSeconds: 1200,
      timerUsed: false,
      latitude: 52.2053,
      longitude: 0.1218,
      locationName: "Cambridge Field",
      isDraft: false,
    });
    await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "sc",
      title: "Nov Swim",
      originalDate: "2026-11-28T10:00:00Z",
      durationSeconds: 900,
      timerUsed: false,
      locationName: "Untagged Text Only",
      isDraft: false,
    });
    await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      title: "Anniversary Walk",
      originalDate: "2024-11-28T07:45:00Z",
      durationSeconds: 2400,
      timerUsed: false,
      isDraft: false,
    });
    const health: HealthRecord = await upsertHealthRecord(CTX, {
      dogId: dog.id,
      category: "weight",
      title: "Weight Check",
      originalDate: "2025-11-28",
      numericValue: 22.4,
      unit: "kg",
    });
    expect(health.category).toBe("weight");

    const db = getUlvenikDb();
    const entries = buildTimelineEntries({
      dogs: [dog],
      sessions: await db.sessions.filter((s) => !s.isDeleted).toArray(),
      healthRecords: await db.healthRecords.filter((h) => !h.isDeleted).toArray(),
      goals: [],
      annotations: await db.timelineAnnotations.filter((a) => !a.isDeleted).toArray(),
      mediaItems: [] as MediaItemRecord[],
      includeTimelineArchived: false,
    });

    const now = new Date("2026-11-28T12:00:00Z");
    const stats = computeTimelineStats(entries, "lifetime", "", "", false, now);
    expect(stats.total).toBe(4);
    expect(stats.byCategory.reduce((acc, c) => acc + c.count, 0)).toBe(4);

    // Compare Nov vs Oct
    const cmp = computeComparePeriods(
      entries,
      "2026-11-01",
      "2026-11-30",
      "2026-10-01",
      "2026-10-31",
      "all",
      false,
    );
    expect(cmp.firstTotal).toBe(1);
    expect(cmp.secondTotal).toBe(1);
    expect(cmp.rows[0].diff).toBe(0);

    // Smart collection 'This Month' respects year AND month (must NOT include 2024-11-28 or 2025-11-28!)
    const thisMonthMatches = matchBuiltInSmartCollection(
      "builtin_this_month",
      entries,
      dog.id,
      now,
    );
    expect(thisMonthMatches).toHaveLength(1);
    expect(thisMonthMatches[0].title).toBe("Nov Swim");

    // Smart collection 'Added Recently' uses createdAt within last 7d -> captures newly saved historic entry
    const addedRecently = matchBuiltInSmartCollection(
      "builtin_added_recently",
      entries,
      dog.id,
      now,
    );
    expect(addedRecently).toHaveLength(4);

    // Memories on 2026-11-28 resurfaces 2024 & 2025 anniversary records cleanly
    const memories = findMemoryGroups(entries, dog.id, now, "UTC");
    expect(memories.onThisDay).toHaveLength(2);
    expect(memories.availableYears).toEqual([2025, 2024]);

    // Activity Map skips text-only locations and clusters only genuine finite coordinates
    const mapClusters = buildLocationClusters(entries);
    expect(mapClusters.totalLocations).toBe(1);
    expect(mapClusters.mostRecordedLocation?.name).toBe("Cambridge Field");
  });

  it("generates genuine PDF (pdf-lib header) and RFC-4180 escaped CSV exports", async () => {
    const dog: DogRecord = await createOrUpdateDog(CTX, {
      name: "Luna",
      breed: "Whippet",
      sex: "female",
      ownershipGroup: "my_dogs",
    });
    const s: SessionRecord = await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      title: 'Steady "Stay", Park',
      originalDate: "2026-11-20T09:00:00Z",
      durationSeconds: 600,
      timerUsed: false,
      notes: 'Line 1\nLine "2"',
      isDraft: false,
    });
    const entries = buildTimelineEntries({
      dogs: [dog],
      sessions: [s],
      healthRecords: [],
      goals: [],
      annotations: [],
      mediaItems: [],
      includeTimelineArchived: false,
    });

    const csvOut = await generateTimelineExportFile({
      scopeLabel: dog.name,
      entries,
      format: "csv",
      dateFormat: "DD/MM/YYYY",
      timeFormat: "24h",
      timeZoneIana: "UTC",
      exportDateIso: "2026-11-28T00:00:00Z",
    });
    const csvText = new TextDecoder().decode(csvOut.bytes);
    expect(csvOut.filename).toBe("Ulvenik_Timeline_Luna_2026-11-28.csv");
    expect(csvText).toContain('"Steady ""Stay"", Park"');

    const pdfOut = await generateTimelineExportFile({
      scopeLabel: dog.name,
      entries,
      format: "pdf",
      dateFormat: "DD/MM/YYYY",
      timeFormat: "24h",
      timeZoneIana: "UTC",
      exportDateIso: "2026-11-28T00:00:00Z",
    });
    const pdfMagic = new TextDecoder().decode(pdfOut.bytes.slice(0, 5));
    expect(pdfMagic).toBe("%PDF-");

    const cmpOut = await generateCompareExportFile({
      dogName: dog.name,
      categoryLabel: "All Categories",
      firstRangeLabel: "01/11/2026 - 28/11/2026",
      secondRangeLabel: "01/10/2026 - 31/10/2026",
      result: computeComparePeriods(
        entries,
        "2026-11-01",
        "2026-11-28",
        "2026-10-01",
        "2026-10-31",
        "all",
        false,
      ),
      format: "csv",
      exportDateIso: "2026-11-28T00:00:00Z",
    });
    expect(cmpOut.byteSize).toBeGreaterThan(20);
  });

  it("ranks Global Search results accurately and dismisses Notifications without mutating reminders", async () => {
    const dog = await createOrUpdateDog(CTX, {
      name: "Bramble",
      breed: "Collie",
      sex: "male",
      ownershipGroup: "my_dogs",
    });
    const session = await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      title: "Recall Foundations",
      originalDate: "2026-11-28T08:00:00Z",
      durationSeconds: 900,
      timerUsed: false,
      notes: "Great recall turnaround.",
      isDraft: false,
    });

    const entries = buildTimelineEntries({
      dogs: [dog],
      sessions: [session],
      healthRecords: [],
      goals: [],
      annotations: [],
      mediaItems: [],
    });

    const searchHits = searchAllWorkspaceRecords({
      query: "recall",
      dogs: [dog],
      timelineEntries: entries,
      skills: [],
      exercises: [],
      scActivities: [],
      mediaItems: [],
      equipment: [],
      rewards: [],
      dateFormat: "DD/MM/YYYY",
      timeZoneIana: "UTC",
    });
    expect(searchHits).toHaveLength(1);
    expect(searchHits[0].href).toBe(`/sessions/${session.id}`);

    // Notification inbox derives factual reminder & dismissing notification keeps reminder pending
    const reminder: HealthReminderRecord = {
      id: "rem-1",
      ownerUserId: CTX.ownerUserId,
      createdAt: "2026-11-28T06:00:00Z",
      updatedAt: "2026-11-28T06:00:00Z",
      createdByDeviceId: CTX.deviceId,
      lastModifiedByDeviceId: CTX.deviceId,
      syncStatus: "synced",
      version: 1,
      isArchived: false,
      isDeleted: false,
      dogId: dog.id,
      title: "Morning Joint Supplement",
      category: "medication",
      dueAtIso: "2026-11-28T07:00:00Z",
      repeatRule: "none",
      actionStatus: "pending",
    };
    const db = getUlvenikDb();
    await db.healthReminders.put(reminder);

    const inbox1 = buildNotificationInbox({
      storedNotifications: [],
      reminders: [reminder],
      scheduledSessions: [],
      goals: [],
      dogs: [dog],
      timeZoneIana: "UTC",
      now: new Date("2026-11-28T08:00:00Z"),
    });
    expect(inbox1.overdueRemindersCount).toBe(1);
    expect(inbox1.items[0].targetHref).toBe(`/dogs/${dog.id}/health/reminders`);

    await dismissNotifications(CTX, [inbox1.items[0]]);
    const rawRemAfterDismiss = await db.healthReminders.get(reminder.id);
    expect(rawRemAfterDismiss?.actionStatus).toBe("pending");
    const inbox2 = buildNotificationInbox({
      storedNotifications: await db.notifications.toArray(),
      reminders: [reminder],
      scheduledSessions: [],
      goals: [],
      dogs: [dog],
      timeZoneIana: "UTC",
      now: new Date("2026-11-28T08:00:00Z"),
    });
    expect(inbox2.unreadCount).toBe(0);
    expect(inbox2.items[0].isDismissed).toBe(true);
  });
});
