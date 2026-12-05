import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { UlvenikDatabase } from "@/core/db/dexie-db";
import type { SessionRecord, SkillRecord } from "@/core/db/schema";
import { computeDogSummaryStats } from "@/core/domain/counting";
import { computeRetryDelayMs, generateRecordId } from "@/core/sync/offline-engine";
import { buildRetryOutboxState, createBaseFields } from "@/core/sync/sync-engine";

describe("Offline-First Normalized IndexedDB & Sync Outbox Integrity", () => {
  let db: UlvenikDatabase;

  beforeEach(async () => {
    db = new UlvenikDatabase(`ulvenik_test_${generateRecordId()}`);
    await db.open();
  });

  it("persists normalized records and queues idempotent outbox operations atomically", async () => {
    const ctx = { ownerUserId: "user-1", deviceId: "web-1" };
    const dogId = generateRecordId();
    const skillId = generateRecordId();

    const skill: SkillRecord = {
      ...createBaseFields(ctx, "2026-11-26T09:00:00Z", skillId),
      dogId,
      name: "Precision Heelwork",
      isFocusArea: true,
    };

    const session: SessionRecord = {
      ...createBaseFields(ctx, "2026-11-26T09:30:00Z"),
      dogId,
      category: "training",
      title: "Morning Heelwork",
      originalDate: "2026-11-26T09:30:00Z",
      durationSeconds: 900,
      timerUsed: true,
      trainingItems: [{ skillId, successRatePercent: 95 }],
      scItems: [],
      sportItems: [],
      rewardIds: [],
      equipmentIds: [],
      mediaIds: [],
      isDraft: false,
    };

    await db.transaction("rw", db.skills, db.sessions, db.syncOutbox, async () => {
      await db.skills.put(skill);
      await db.sessions.put(session);
      await db.syncOutbox.put({
        operationId: generateRecordId(),
        recordId: session.id,
        recordType: "session",
        actionType: "create",
        createdAt: session.createdAt,
        recordVersion: 1,
        syncStatus: "waiting_to_sync",
        retryCount: 0,
        nextRetryAtMs: Date.now(),
        priority: 1,
      });
    });

    const outbox = await db.syncOutbox.toArray();
    expect(outbox).toHaveLength(1);
    expect(outbox[0].priority).toBe(1);

    // Simulate soft-deleting a Skill definition while preserving recorded session history
    await db.skills.update(skillId, {
      isDeleted: true,
      deletedAt: "2026-11-26T10:00:00Z",
    });

    const remainingSkills = await db.skills
      .where("dogId")
      .equals(dogId)
      .filter((s) => !s.isDeleted)
      .toArray();
    expect(remainingSkills).toHaveLength(0);

    const preservedSessions = await db.sessions.where("dogId").equals(dogId).toArray();
    expect(preservedSessions).toHaveLength(1);

    const summary = computeDogSummaryStats(preservedSessions, [], dogId);
    expect(summary.totalSessions).toBe(1);
    expect(summary.totalDurationSeconds).toBe(900);
  });

  it("handles recoverable drafts and outbox retry backoff safely", async () => {
    await db.formDrafts.put({
      formKey: "session:dog-1",
      ownerUserId: "user-1",
      dogId: "dog-1",
      entityType: "session",
      payloadJson: JSON.stringify({ title: "Draft Session", notes: "Half finished" }),
      updatedAt: "2026-11-26T10:00:00Z",
    });

    const recovered = await db.formDrafts.get("session:dog-1");
    expect(recovered?.entityType).toBe("session");

    const retried = buildRetryOutboxState(
      {
        operationId: "op-1",
        recordId: "rec-1",
        recordType: "session",
        actionType: "create",
        createdAt: "2026-11-26T10:00:00Z",
        recordVersion: 1,
        syncStatus: "waiting_to_sync",
        retryCount: 0,
        nextRetryAtMs: 0,
        priority: 1,
      },
      100_000,
    );

    expect(retried.syncStatus).toBe("retry_pending");
    expect(retried.retryCount).toBe(1);
    expect(retried.nextRetryAtMs).toBeGreaterThanOrEqual(
      100_000 + computeRetryDelayMs(1, 1500, 60_000, 0),
    );
  });
});
