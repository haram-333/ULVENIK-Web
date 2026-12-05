import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { evaluateGoalLiveProgress, resolveGoalStatus } from "@/core/domain/goals";
import { computeDogHealthOverview } from "@/core/domain/health";
import { createOrUpdateDog } from "@/core/repositories/dogs-repository";
import { upsertGoalRecord } from "@/core/repositories/goals-repository";
import {
  completeHealthReminderWithRecurrence,
  completeHealthTreatmentCourse,
  logMedicationDose,
  softDeleteHealthRecord,
  upsertHealthRecord,
  upsertHealthReminder,
} from "@/core/repositories/health-repository";
import { saveSessionMediaFile } from "@/core/repositories/media-repository";
import { saveOrUpdateSession } from "@/core/repositories/session-repository";
import { upsertSkill } from "@/core/repositories/training-repository";

const CTX = {
  ownerUserId: "phase5-test-user",
  deviceId: "phase5-test-device",
};

async function clearDb() {
  const db = getUlvenikDb();
  await Promise.all(db.tables.map((t) => t.clear()));
}

describe("Phase 5: 12-Category Health Module, Reminders, Shared Docs & Unified Goals", () => {
  beforeEach(async () => {
    await clearDb();
  });

  it("computes accurate Health Overview (2 stats, weight delta, manual BCS, deduplicated max-3 upcoming)", async () => {
    const koda = await createOrUpdateDog(CTX, {
      name: "Koda",
      breed: "Belgian Malinois",
      sex: "male",
      ownershipGroup: "my_dogs",
      ageYearsOverride: 3,
    });
    const otherDog = await createOrUpdateDog(CTX, {
      name: "Nova",
      breed: "GSD",
      sex: "female",
      ownershipGroup: "my_dogs",
      ageYearsOverride: 2,
    });

    // Weight entries across mixed units (28.0 kg followed by 66.1 lb ~ 30.0 kg -> +2.0 kg)
    await upsertHealthRecord(CTX, {
      dogId: koda.id,
      category: "weight",
      originalDate: "2026-10-01T10:00:00.000Z",
      title: "Oct Weight",
      numericValue: 28.0,
      unit: "kg",
    });
    await upsertHealthRecord(CTX, {
      dogId: koda.id,
      category: "weight",
      originalDate: "2026-11-01T10:00:00.000Z",
      title: "Nov Weight",
      numericValue: 66.1387,
      unit: "lb",
    });
    await upsertHealthRecord(CTX, {
      dogId: otherDog.id,
      category: "weight",
      originalDate: "2026-11-02T10:00:00.000Z",
      title: "Other Weight",
      numericValue: 18,
      unit: "kg",
    });

    await upsertHealthRecord(CTX, {
      dogId: koda.id,
      category: "body_condition",
      originalDate: "2026-11-05T10:00:00.000Z",
      title: "BCS",
      bodyConditionScore: 5,
    });

    // Future vet visit WITH linked reminder -> must NOT duplicate in Upcoming Health
    await upsertHealthRecord(CTX, {
      dogId: koda.id,
      category: "vet_visit",
      originalDate: "2026-12-01T09:00:00.000Z",
      title: "Annual Checkup",
      details: { vetPractice: "Alpine Vet" },
      createOrSyncReminder: {
        enabled: true,
        dueAtIso: "2026-12-01T09:00:00.000Z",
      },
    });
    // 3 extra upcoming reminders so total combined upcoming = 4, capped at 3 soonest
    await upsertHealthReminder(CTX, {
      dogId: koda.id,
      title: "Ear Check",
      category: "other",
      dueAtIso: "2026-12-02T09:00:00.000Z",
    });
    await upsertHealthReminder(CTX, {
      dogId: koda.id,
      title: "Tick Tablet",
      category: "parasite_prevention",
      dueAtIso: "2026-12-05T09:00:00.000Z",
    });
    await upsertHealthReminder(CTX, {
      dogId: koda.id,
      title: "Future Booster",
      category: "vaccination",
      dueAtIso: "2026-12-10T09:00:00.000Z",
    });

    const db = getUlvenikDb();
    const overview = computeDogHealthOverview({
      dogId: koda.id,
      healthRecords: await db.healthRecords.toArray(),
      healthReminders: await db.healthReminders.toArray(),
      preferredWeightUnit: "kg",
      now: new Date("2026-11-27T12:00:00.000Z"),
    });

    expect(overview.currentWeightDisplay).toBe("30 kg");
    expect(overview.weightDeltaDisplay).toBe("+2 kg since previous");
    expect(overview.latestBcsScore).toBe(5);
    expect(overview.upcomingHealthEvents).toHaveLength(3);
    expect(overview.upcomingHealthEvents.map((e) => e.title)).toEqual([
      "Annual Checkup",
      "Ear Check",
      "Tick Tablet",
    ]);
  });

  it("keeps Supplements free of Prescribed By / Admin Method, logs Medication doses, and stops reminders on completion", async () => {
    const dog = await createOrUpdateDog(CTX, {
      name: "Rex",
      breed: "Malinois",
      sex: "male",
      ownershipGroup: "my_dogs",
      ageYearsOverride: 4,
    });

    const supp = await upsertHealthRecord(CTX, {
      dogId: dog.id,
      category: "supplement",
      originalDate: "2026-11-20T09:00:00.000Z",
      title: "Fish Oil",
      prescribedBy: "Should be stripped",
      administrationMethod: "Should be stripped",
      isActiveTreatment: true,
    });
    expect(supp.prescribedBy).toBeNull();
    expect(supp.administrationMethod).toBeNull();

    const med = await upsertHealthRecord(CTX, {
      dogId: dog.id,
      category: "medication",
      originalDate: "2026-11-21T09:00:00.000Z",
      title: "Rimadyl",
      prescribedBy: "Dr. Carter",
      administrationMethod: "Oral",
      isActiveTreatment: true,
      createOrSyncReminder: {
        enabled: true,
        dueAtIso: "2026-11-28T09:00:00.000Z",
        repeatRule: "daily",
      },
    });
    expect(med.prescribedBy).toBe("Dr. Carter");

    await logMedicationDose(CTX, med.id, "given");
    await logMedicationDose(CTX, med.id, "skipped");
    await completeHealthTreatmentCourse(CTX, med.id);

    const db = getUlvenikDb();
    const updatedMed = await db.healthRecords.get(med.id);
    expect(updatedMed?.isActiveTreatment).toBe(false);
    expect(updatedMed?.details?.doseLogs).toHaveLength(2);

    const linkedReminders = await db.healthReminders
      .where("dogId")
      .equals(dog.id)
      .toArray();
    expect(linkedReminders.every((r) => r.actionStatus === "completed")).toBe(true);
  });

  it("preserves shared Documents when one linked Health Record is deleted & advances recurring reminders", async () => {
    const dog = await createOrUpdateDog(CTX, {
      name: "Ghost",
      breed: "Husky",
      sex: "male",
      ownershipGroup: "my_dogs",
      ageYearsOverride: 2,
    });

    const doc = await saveSessionMediaFile({
      ctx: CTX,
      dogId: dog.id,
      file: new Blob(["%PDF-1.4\n"], { type: "application/pdf" }),
      fileName: "lab-report.pdf",
      kind: "document",
      title: "Lab Report",
    });

    const vet = await upsertHealthRecord(CTX, {
      dogId: dog.id,
      category: "vet_visit",
      originalDate: "2026-11-10T10:00:00.000Z",
      title: "Consult",
      mediaIds: [doc.id],
    });
    const titre = await upsertHealthRecord(CTX, {
      dogId: dog.id,
      category: "vaccination",
      originalDate: "2026-11-10T10:00:00.000Z",
      title: "Titre",
      details: { subType: "titre_test", titreDiseases: "Parvovirus" },
      mediaIds: [doc.id],
    });

    await softDeleteHealthRecord(CTX, vet.id);

    const db = getUlvenikDb();
    const docAfter = await db.mediaItems.get(doc.id);
    expect(docAfter?.isDeleted).toBe(false);
    expect(docAfter?.linkedHealthIds).toEqual([titre.id]);

    const weekly = await upsertHealthReminder(CTX, {
      dogId: dog.id,
      title: "Weekly Weigh-In",
      category: "weight",
      dueAtIso: "2026-11-27T09:00:00.000Z",
      repeatRule: "weekly",
    });
    await completeHealthReminderWithRecurrence(CTX, weekly.id, "completed");

    const allRem = await db.healthReminders.where("dogId").equals(dog.id).toArray();
    expect(allRem).toHaveLength(2);
    expect(allRem.some((r) => r.actionStatus === "completed")).toBe(true);
    const nextPending = allRem.find((r) => r.actionStatus === "pending");
    expect(nextPending?.dueAtIso.slice(0, 10)).toBe("2026-12-04");
  });

  it("evaluates Automatic Goals strictly from qualifying sessions while Manual & Open-Ended goals stay user-controlled", async () => {
    const dog = await createOrUpdateDog(CTX, {
      name: "Bramble",
      breed: "Malinois",
      sex: "male",
      ownershipGroup: "my_dogs",
      ageYearsOverride: 2,
    });
    const recall = await upsertSkill(CTX, { dogId: dog.id, name: "Recall" });

    const autoGoal = await upsertGoalRecord(CTX, {
      dogId: dog.id,
      title: "Complete 5 Recall Sessions",
      category: "training",
      mode: "measurable",
      targetValue: 5,
      unit: "Sessions",
      autoSource: "skill_sessions",
      autoTrackQualifyingSessions: true,
      linkedRefs: [{ refType: "skill", refId: recall.id, labelSnapshot: "Skill: Recall" }],
      priority: null,
      dueDateIso: "2026-12-31T12:00:00.000Z",
    });

    const openManual = await upsertGoalRecord(CTX, {
      dogId: dog.id,
      title: "Pass BH",
      category: "competition",
      mode: "milestone",
      autoTrackQualifyingSessions: false,
      dueDateIso: "2026-11-01T12:00:00.000Z",
    });

    const db = getUlvenikDb();
    // Merely linking Recall gives 0/5 automatic progress
    const initialEval = evaluateGoalLiveProgress({
      goal: autoGoal,
      sessions: await db.sessions.toArray(),
      healthRecords: [],
      mediaItems: [],
    });
    expect(initialEval.currentCount).toBe(0);
    expect(initialEval.percent).toBe(0);

    // Record 2 qualifying sessions + 1 draft (draft excluded)
    await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      title: "Recall 1",
      originalDate: "2026-11-25T10:00:00.000Z",
      durationSeconds: 600,
      timerUsed: false,
      trainingItems: [{ skillId: recall.id }],
      isDraft: false,
    });
    await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      title: "Recall 2",
      originalDate: "2026-11-26T10:00:00.000Z",
      durationSeconds: 600,
      timerUsed: false,
      trainingItems: [{ skillId: recall.id }],
      isDraft: false,
    });
    await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      title: "Draft Recall",
      originalDate: "2026-11-27T10:00:00.000Z",
      durationSeconds: 0,
      timerUsed: false,
      trainingItems: [{ skillId: recall.id }],
      isDraft: true,
    });

    const afterEval = evaluateGoalLiveProgress({
      goal: autoGoal,
      sessions: await db.sessions.toArray(),
      healthRecords: [],
      mediaItems: [],
    });
    expect(afterEval.currentCount).toBe(2);
    expect(afterEval.percent).toBe(40);
    expect(afterEval.qualifyingItems).toHaveLength(2);

    const openEval = evaluateGoalLiveProgress({
      goal: openManual,
      sessions: await db.sessions.toArray(),
      healthRecords: [],
      mediaItems: [],
    });
    expect(openEval.isOpenEndedWithoutProgressBar).toBe(true);
    expect(openEval.percent).toBeNull();
    expect(resolveGoalStatus(openManual, new Date("2026-11-27T12:00:00.000Z"))).toBe("overdue");
  });
});
