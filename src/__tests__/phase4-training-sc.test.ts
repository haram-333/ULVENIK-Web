import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { getUlvenikDb } from "@/core/db/dexie-db";
import {
  computeSCAnalytics,
  computeTrainingTabAnalytics,
  extractSCActivityProgressSeries,
} from "@/core/domain/analytics";
import { generateSessionPdfBytes } from "@/core/pdf/session-pdf";
import { createOrUpdateDog } from "@/core/repositories/dogs-repository";
import {
  updateGoalManualProgress,
  upsertGoalRecord,
} from "@/core/repositories/goals-repository";
import {
  softDeleteSCActivityPreservingSessions,
  upsertSCActivity,
} from "@/core/repositories/sc-repository";
import {
  createUserEquipment,
  createUserReward,
  formatDefaultSessionTitle,
  saveOrUpdateSession,
} from "@/core/repositories/session-repository";
import {
  archiveExercise,
  archiveSkillWithExercises,
  softDeleteSkillPreservingSessions,
  upsertExercise,
  upsertSkill,
} from "@/core/repositories/training-repository";

const CTX = { ownerUserId: "user-phase4", deviceId: "web-test-4" };

describe("Phase 4: Core Training, Skills/Exercises, S&C, Zero Double-Counting & PDF Export", () => {
  beforeEach(async () => {
    const db = getUlvenikDb();
    await db.open();
    await Promise.all([
      db.dogs.clear(),
      db.skills.clear(),
      db.exercises.clear(),
      db.scActivities.clear(),
      db.sessions.clear(),
      db.goals.clear(),
      db.rewards.clear(),
      db.equipment.clear(),
      db.mediaItems.clear(),
      db.mediaBlobs.clear(),
      db.syncOutbox.clear(),
    ]);
  });

  it("prevents double-counting across multi-skill/multi-exercise Training sessions and preserves snapshots on delete", async () => {
    const dog = await createOrUpdateDog(CTX, {
      name: "Koda",
      breed: "Belgian Malinois",
      sex: "male",
      ownershipGroup: "my_dogs",
      ageYearsOverride: 3,
    });

    const recall = await upsertSkill(CTX, {
      dogId: dog.id,
      name: "Recall",
      description: "Reliable off-lead return",
      isFocusArea: true,
    });
    const heelwork = await upsertSkill(CTX, {
      dogId: dog.id,
      name: "Heelwork",
    });

    const exEmergency = await upsertExercise(CTX, {
      dogId: dog.id,
      skillId: recall.id,
      name: "Emergency Recall",
    });
    const exDistractions = await upsertExercise(CTX, {
      dogId: dog.id,
      skillId: recall.id,
      name: "Recall Through Distractions",
    });
    const exIndividuallyArchived = await upsertExercise(CTX, {
      dogId: dog.id,
      skillId: recall.id,
      name: "Archived Early Drill",
    });
    await archiveExercise(CTX, exIndividuallyArchived.id, true);

    const reward = await createUserReward(CTX, "Tug Toy");
    const equipment = await createUserEquipment(CTX, "Long Line");

    const session = await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      title: "",
      originalDate: "2026-11-26T09:30:00.000Z",
      durationSeconds: 1800,
      timerUsed: false,
      locationName: "Woodland",
      notes: "Strong focus around distractions",
      rating: "excellent",
      trainingItems: [
        { skillId: recall.id, exerciseId: exEmergency.id, successRatePercent: 92 },
        { skillId: recall.id, exerciseId: exDistractions.id, successRatePercent: 85 },
        { skillId: heelwork.id, exerciseId: null },
      ],
      rewardIds: [reward.id],
      equipmentIds: [equipment.id],
      isDraft: false,
    });

    expect(session.title).toBe(
      formatDefaultSessionTitle("training", "2026-11-26T09:30:00.000Z"),
    );

    // Add one untagged location session so Locations vs Overview counts stay accurate
    await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      title: "Evening Focus",
      originalDate: "2026-11-25T18:00:00.000Z",
      durationSeconds: 600,
      timerUsed: true,
      isDraft: false,
    });

    const db = getUlvenikDb();
    const analytics = computeTrainingTabAnalytics({
      dogId: dog.id,
      sessions: await db.sessions.toArray(),
      skills: await db.skills.toArray(),
      exercises: await db.exercises.toArray(),
      range: "lifetime",
      now: new Date("2026-11-27T12:00:00.000Z"),
    });

    // Overview counts 2 distinct sessions (NOT 4 across multiple exercises), Avg Duration = (30+10)/2 = 20m
    expect(analytics.overview.tertiaryStatValue).toBe("2");
    expect(analytics.overview.primaryStatValue).toBe("20m");
    // Skills counts 2 distinct skills, and Recall counted ONCE in that session!
    expect(analytics.skills.primaryStatValue).toBe("2");
    expect(analytics.skills.rankedItems.find((r) => r.id === recall.id)?.sessionCount).toBe(1);
    // Exercises counts 2 distinct exercises
    expect(analytics.exercises.primaryStatValue).toBe("2");
    // Locations counts ONLY user-entered location "Woodland" (1)
    expect(analytics.locations.primaryStatValue).toBe("1");
    expect(analytics.locations.secondaryStatValue).toBe("Woodland");

    // Archiving & restoring parent skill preserves individually archived exercise untouched
    await archiveSkillWithExercises(CTX, recall.id, true);
    expect((await db.exercises.get(exEmergency.id))?.isArchived).toBe(true);
    await archiveSkillWithExercises(CTX, recall.id, false);
    expect((await db.exercises.get(exEmergency.id))?.isArchived).toBe(false);
    expect((await db.exercises.get(exIndividuallyArchived.id))?.isArchived).toBe(true);

    // Deleting skill permanently removes definitions while keeping session + name snapshots intact!
    await softDeleteSkillPreservingSessions(CTX, recall.id);
    const preserved = await db.sessions.get(session.id);
    expect(preserved?.isDeleted).toBe(false);
    expect(preserved?.trainingItems[0].skillNameSnapshot).toBe("Recall");
    expect(preserved?.trainingItems[0].exerciseNameSnapshot).toBe("Emergency Recall");

    // Generates valid binary PDF
    const pdfBytes = await generateSessionPdfBytes({
      session: preserved!,
      dogName: dog.name,
      skillItemsDisplay: [
        { skillName: "Recall", exerciseName: "Emergency Recall", successRatePercent: 92 },
      ],
      scItemsDisplay: [],
      rewardNames: ["Tug Toy"],
      equipmentNames: ["Long Line"],
      mediaFileNames: [],
    });
    expect(pdfBytes.byteLength).toBeGreaterThan(300);
    expect(new TextDecoder().decode(pdfBytes.slice(0, 5))).toBe("%PDF-");
  });

  it("tracks multi-activity S&C sessions cleanly, keeps separate measurement units, and preserves data on activity deletion", async () => {
    const dog = await createOrUpdateDog(CTX, {
      name: "Bramble",
      breed: "Dutch Shepherd",
      sex: "female",
      ownershipGroup: "my_dogs",
      ageYearsOverride: 2,
    });

    const swim = await upsertSCActivity(CTX, {
      dogId: dog.id,
      name: "Swimming Fitness",
      enabledMetrics: [{ kind: "distance", unit: "m" }, { kind: "duration_seconds" }],
    });
    const weightPull = await upsertSCActivity(CTX, {
      dogId: dog.id,
      name: "Weighted Drag",
      enabledMetrics: [{ kind: "resistance_weight", unit: "kg" }],
    });

    const s1 = await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "sc",
      title: "Morning Conditioning",
      originalDate: "2026-11-20T09:00:00.000Z",
      durationSeconds: 1200,
      timerUsed: false,
      scItems: [
        {
          activityId: swim.id,
          measurements: { distanceValue: 300, distanceUnit: "m", durationSeconds: 420 },
        },
        {
          activityId: weightPull.id,
          measurements: { weightValue: 25, weightUnit: "kg" },
        },
      ],
      isDraft: false,
    });

    // Session 2 logs Weight Pull in lb — must NEVER be combined into a kg graph line!
    await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "sc",
      title: "Afternoon Drag",
      originalDate: "2026-11-24T15:00:00.000Z",
      durationSeconds: 900,
      timerUsed: false,
      scItems: [
        {
          activityId: weightPull.id,
          measurements: { weightValue: 60, weightUnit: "lb" },
        },
      ],
      isDraft: false,
    });

    const db = getUlvenikDb();
    const sessions = await db.sessions.toArray();
    const activities = await db.scActivities.toArray();

    const scStats = computeSCAnalytics({
      dogId: dog.id,
      sessions,
      activities,
      range: "lifetime",
      now: new Date("2026-11-27T12:00:00.000Z"),
    });
    expect(scStats.overviewTotalSessions).toBe(2);
    expect(scStats.overviewTotalDurationSeconds).toBe(2100);
    expect(scStats.activitiesAnalytics.primaryStatValue).toBe("2");

    const kgSeries = extractSCActivityProgressSeries({
      dogId: dog.id,
      sessions,
      activityId: weightPull.id,
      metricKind: "resistance_weight",
      preferredUnit: "kg",
      range: "lifetime",
    });
    expect(kgSeries.activeUnit).toBe("kg");
    expect(kgSeries.availableUnits).toEqual(["kg", "lb"]);
    expect(kgSeries.readings).toHaveLength(1);
    expect(kgSeries.readings[0].value).toBe(25);

    // Deleting Swim removes it from library while retaining s1 measurements + snapshot name
    await softDeleteSCActivityPreservingSessions(CTX, swim.id);
    const reloaded = await db.sessions.get(s1.id);
    expect(reloaded?.isDeleted).toBe(false);
    expect(reloaded?.scItems[0].activityNameSnapshot).toBe("Swimming Fitness");
    expect(reloaded?.scItems[0].measurements.distanceValue).toBe(300);
  });

  it("keeps Goal progress strictly manual regardless of session success rates", async () => {
    const dog = await createOrUpdateDog(CTX, {
      name: "Atlas",
      breed: "Labrador",
      sex: "male",
      ownershipGroup: "my_dogs",
      ageYearsOverride: 4,
    });
    const skill = await upsertSkill(CTX, { dogId: dog.id, name: "Steadiness" });
    const goal = await upsertGoalRecord(CTX, {
      dogId: dog.id,
      title: "Reliable Steadiness",
      mode: "measurable",
      targetValue: 95,
      currentValue: 40,
      linkedRefType: "skill",
      linkedRefId: skill.id,
    });

    // Recording a session must NOT automatically change goal progress
    await saveOrUpdateSession(CTX, {
      dogId: dog.id,
      category: "training",
      originalDate: "2026-11-26T10:00:00.000Z",
      durationSeconds: 600,
      timerUsed: false,
      trainingItems: [{ skillId: skill.id, successRatePercent: 100 }],
      isDraft: false,
    });

    const db = getUlvenikDb();
    expect((await db.goals.get(goal.id))?.currentValue).toBe(40);

    await updateGoalManualProgress(CTX, goal.id, { currentValue: 75 });
    expect((await db.goals.get(goal.id))?.currentValue).toBe(75);
  });
});
