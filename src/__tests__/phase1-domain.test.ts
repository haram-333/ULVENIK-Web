import { describe, expect, it } from "vitest";
import { frontendBillingAdapter } from "@/core/billing/payment-adapter";
import type {
  CompetitionRecord,
  GoalRecord,
  SessionRecord,
} from "@/core/db/schema";
import {
  computeDogSummaryStats,
  computeTrainingAnalyticsOverview,
  evaluateQualifyingGoalsAfterSession,
  filterByOriginalDateRange,
  resolveCompetitionPhase,
  sortByOriginalDate,
} from "@/core/domain/counting";
import {
  formatDogAgeLabel,
  formatDurationCompact,
  formatRegionalDate,
  formatRegionalTime,
  getTimelineSectionHeader,
} from "@/core/domain/datetime";
import {
  convertDistance,
  convertTemperature,
  convertWeight,
  formatWeightDisplay,
  normalizeSCProgressSeries,
} from "@/core/domain/units";
import {
  allowedDogOwnershipGroups,
  canAccessAdminPortal,
  DEFAULT_CORE_ENTITLEMENTS,
  hasSportPack,
  hasTrainerPack,
} from "@/core/permissions/rbac";
import { computeRetryDelayMs, generateRecordId } from "@/core/sync/offline-engine";
import { createBaseFields } from "@/core/sync/sync-engine";

const CTX = { ownerUserId: "user-1", deviceId: "device-web" };

function makeSession(overrides: Partial<SessionRecord>): SessionRecord {
  return {
    ...createBaseFields(CTX, "2026-11-26T10:00:00.000Z"),
    dogId: "dog-1",
    category: "training",
    title: "Training Session",
    originalDate: "2026-11-26T10:00:00.000Z",
    durationSeconds: 1800,
    timerUsed: false,
    trainingItems: [],
    scItems: [],
    sportItems: [],
    rewardIds: [],
    equipmentIds: [],
    mediaIds: [],
    isDraft: false,
    ...overrides,
  };
}

describe("Ulvenik Domain Invariants (Zero Double-Counting, OriginalDate, RBAC)", () => {
  it("counts a multi-skill & multi-exercise session strictly ONCE", () => {
    const multiSkillSession = makeSession({
      id: "sess-multi",
      durationSeconds: 1200, // 20 mins
      trainingItems: [
        { skillId: "skill-1", exerciseId: "ex-1", successRatePercent: 90 },
        { skillId: "skill-1", exerciseId: "ex-2", successRatePercent: 80 },
        { skillId: "skill-2", exerciseId: "ex-3", successRatePercent: 100 },
        { skillId: "skill-3", exerciseId: null },
      ],
    });
    const draftSession = makeSession({
      id: "sess-draft",
      isDraft: true,
      durationSeconds: 999,
    });
    const deletedSession = makeSession({
      id: "sess-deleted",
      isDeleted: true,
      durationSeconds: 999,
    });

    const stats = computeDogSummaryStats(
      [multiSkillSession, draftSession, deletedSession],
      [],
      "dog-1",
    );

    expect(stats.totalSessions).toBe(1);
    expect(stats.totalDurationSeconds).toBe(1200);
  });

  it("sorts and filters chronologically by originalDate including historic pre-signup dates", () => {
    const now = new Date("2026-11-26T12:00:00.000Z");
    const backdated = makeSession({
      id: "sess-old",
      createdAt: "2026-11-26T12:00:00.000Z", // uploaded today
      originalDate: "2019-04-15T09:00:00.000Z", // recorded in 2019
    });
    const recent = makeSession({
      id: "sess-new",
      createdAt: "2026-11-25T12:00:00.000Z",
      originalDate: "2026-11-20T09:00:00.000Z",
    });

    const ordered = sortByOriginalDate([backdated, recent], "newest");
    expect(ordered.map((s) => s.id)).toEqual(["sess-new", "sess-old"]);

    const monthOnly = filterByOriginalDateRange([backdated, recent], "this_month", now);
    expect(monthOnly.map((s) => s.id)).toEqual(["sess-new"]);

    const lifetime = filterByOriginalDateRange([backdated, recent], "lifetime", now);
    expect(lifetime).toHaveLength(2);
  });

  it("computes training analytics Mon-Sun patterns cleanly", () => {
    // 2026-11-23 is Monday, 2026-11-26 is Thursday
    const s1 = makeSession({
      id: "s1",
      originalDate: "2026-11-23T10:00:00.000Z",
      durationSeconds: 600,
    });
    const s2 = makeSession({
      id: "s2",
      originalDate: "2026-11-26T10:00:00.000Z",
      durationSeconds: 1800,
    });
    const s3 = makeSession({
      id: "s3",
      originalDate: "2026-11-26T16:00:00.000Z",
      durationSeconds: 1200,
    });

    const analytics = computeTrainingAnalyticsOverview(
      [s1, s2, s3],
      new Date("2026-11-27T00:00:00.000Z"),
    );

    expect(analytics.totalSessions).toBe(3);
    expect(analytics.avgDurationMinutes).toBe(20); // (10 + 30 + 20) / 3
    expect(analytics.mostActiveWeekdayIndex).toBe(3); // Thursday = index 3 (Mon=0)
    expect(analytics.weekdayCountsMonToSun).toEqual([1, 0, 0, 2, 0, 0, 0]);
  });

  it("transitions passed competitions from Upcoming to History while preserving Archive", () => {
    const now = new Date("2026-11-26T12:00:00.000Z");
    const futureComp: CompetitionRecord = {
      ...createBaseFields(CTX),
      dogId: "dog-1",
      sportId: "sport-1",
      title: "Spring Trial",
      originalDate: "2027-03-01T09:00:00.000Z",
      customScores: [],
      mediaIds: [],
    };
    const pastComp: CompetitionRecord = {
      ...futureComp,
      id: "comp-past",
      originalDate: "2026-10-01T09:00:00.000Z",
    };
    const archivedComp: CompetitionRecord = {
      ...pastComp,
      id: "comp-arch",
      isArchived: true,
    };

    expect(resolveCompetitionPhase(futureComp, now)).toBe("upcoming");
    expect(resolveCompetitionPhase(pastComp, now)).toBe("history");
    expect(resolveCompetitionPhase(archivedComp, now)).toBe("archived");
  });

  it("only advances opted-in qualifying measurable goals, never manual/milestone goals", () => {
    const optedInGoal: GoalRecord = {
      ...createBaseFields(CTX, "2026-11-01T00:00:00Z", "goal-auto"),
      dogId: "dog-1",
      title: "10 Heelwork Sessions",
      mode: "measurable",
      targetValue: 10,
      currentValue: 4,
      linkedRefType: "skill",
      linkedRefId: "skill-heel",
      autoTrackQualifyingSessions: true,
    };
    const manualGoal: GoalRecord = {
      ...optedInGoal,
      id: "goal-manual",
      autoTrackQualifyingSessions: false,
    };
    const milestoneGoal: GoalRecord = {
      ...optedInGoal,
      id: "goal-milestone",
      mode: "milestone",
      autoTrackQualifyingSessions: true,
    };

    const session = makeSession({
      trainingItems: [{ skillId: "skill-heel" }],
    });

    const updated = evaluateQualifyingGoalsAfterSession(
      [optedInGoal, manualGoal, milestoneGoal],
      session,
    );

    expect(updated).toHaveLength(1);
    expect(updated[0].id).toBe("goal-auto");
    expect(updated[0].currentValue).toBe(5);
  });

  it("enforces unified dog ownership groups (no Sport Dogs category) and Admin RBAC", () => {
    expect(allowedDogOwnershipGroups(DEFAULT_CORE_ENTITLEMENTS)).toEqual(["my_dogs"]);
    expect(hasSportPack(DEFAULT_CORE_ENTITLEMENTS)).toBe(false);
    expect(hasTrainerPack(DEFAULT_CORE_ENTITLEMENTS)).toBe(false);

    const trainerEntitlements = {
      ...DEFAULT_CORE_ENTITLEMENTS,
      activePacks: ["core", "trainer_pack"] as const,
    };
    expect(allowedDogOwnershipGroups(trainerEntitlements)).toEqual([
      "my_dogs",
      "client_dogs",
    ]);

    expect(canAccessAdminPortal("user")).toBe(false);
    expect(canAccessAdminPortal("beta_tester")).toBe(false);
    expect(canAccessAdminPortal("moderator")).toBe(true);
    expect(canAccessAdminPortal("administrator")).toBe(true);
  });
});

describe("Regional Formatting, DST Offsets, Dog Age & Lossless Units", () => {
  it("handles historical DST time offsets in Europe/London accurately", () => {
    // July = BST (UTC+1), January = GMT (UTC+0)
    expect(formatRegionalTime("2026-07-15T12:00:00.000Z", "24h", "Europe/London")).toBe("13:00");
    expect(formatRegionalTime("2026-01-15T12:00:00.000Z", "24h", "Europe/London")).toBe("12:00");
    expect(formatRegionalDate("2026-07-15T12:00:00.000Z", "DD/MM/YYYY", "Europe/London")).toBe("15/07/2026");
    expect(formatRegionalDate("2026-07-15T12:00:00.000Z", "MM/DD/YYYY", "Europe/London")).toBe("07/15/2026");
  });

  it("groups timeline section headings accurately (Today, Yesterday, Month Year)", () => {
    const now = new Date("2026-11-26T15:00:00.000Z");
    expect(getTimelineSectionHeader("2026-11-26T08:00:00.000Z", "UTC", now)).toBe("Today");
    expect(getTimelineSectionHeader("2026-11-25T19:00:00.000Z", "UTC", now)).toBe("Yesterday");
    expect(getTimelineSectionHeader("2024-09-12T10:00:00.000Z", "UTC", now)).toBe("September 2024");
  });

  it("never forces 2 years into 1 year when formatting dog age", () => {
    const now = new Date("2026-11-26T00:00:00.000Z");
    expect(formatDogAgeLabel("2024-05-01T00:00:00.000Z", null, now)).toBe("2 years");
    expect(formatDogAgeLabel(null, 2, now)).toBe("2 years");
    expect(formatDogAgeLabel(null, 1, now)).toBe("1 year");
    expect(formatDurationCompact(5400)).toBe("1h 30m");
  });

  it("converts weight, distance & temperature without mutating mixed-unit S&C progress", () => {
    expect(convertWeight(10, "kg", "lb")).toBeCloseTo(22.0462, 3);
    expect(formatWeightDisplay(22.0462, "lb", "kg", 1)).toBe("10 kg");
    expect(convertDistance(5, "km", "m")).toBe(5000);
    expect(convertTemperature(20, "c", "f")).toBe(68);

    const series = normalizeSCProgressSeries(
      [
        { dateIso: "2026-10-01", value: 10, unit: "kg" },
        { dateIso: "2026-10-10", value: 22.0462, unit: "lb" },
      ],
      "weight",
      "kg",
    );
    expect(series[0].value).toBe(10);
    expect(series[1].value).toBe(10);
    expect(series[1].unitLabel).toBe("kg");
  });

  it("handles gateway-free frontend billing adapter & sync retry jitter safely", async () => {
    expect(frontendBillingAdapter.getGatewayMode()).toBe("frontend_pending_gateway");
    const upgradeRes = await frontendBillingAdapter.requestUpgrade("sport_pack");
    expect(upgradeRes.handled).toBe(false);
    expect(upgradeRes.message).toContain("Sport Pack");

    const idA = generateRecordId();
    const idB = generateRecordId();
    expect(idA).not.toBe(idB);
    expect(idA).toMatch(/^[0-9a-f-]{36}$/i);

    const delay = computeRetryDelayMs(2, 1000, 60000, 0.5);
    expect(delay).toBe(3000); // 1000 * 4 * (0.5 + 0.25)
  });
});
