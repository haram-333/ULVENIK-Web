"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";
import type {
  DogRecord,
  ExerciseRecord,
  SessionRecord,
  SkillRecord,
} from "@/core/db/schema";
import { computeTrainingTabAnalytics } from "@/core/domain/analytics";
import type { AnalyticsDateRange } from "@/core/domain/counting";
import { Card } from "@/design-system/components/Card";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import {
  AnimatedSwap,
  useSlidingIndicator,
} from "@/design-system/motion/MotionPrimitives";
import {
  AnalyticsLineGraph,
  HorizontalRankedBars,
  MonthlyActivityHeatmap,
  TimePeriodSheet,
  WeekdayPatternsChart,
  formatTimePeriodLabel,
} from "@/features/analytics/UlvenikCharts";

type TrainingAnalyticsSubTab = "overview" | "skills" | "exercises" | "locations";

/**
 * Dog > Training Tab (Training Tab Handover v58 + Remaining Screens v34):
 * 1. Skills & Exercises Card (X skills · Y exercises)
 * 2. Training Sessions Card (N sessions recorded + green Record Session doc+ button)
 * 3. Training Analytics (Overview | Skills | Exercises | Locations — NO S&C/Sport/Goals)
 */
export function DogTrainingTab({
  dog,
  skills,
  exercises,
  sessions,
  todayYmd,
}: {
  dog: DogRecord;
  skills: readonly SkillRecord[];
  exercises: readonly ExerciseRecord[];
  sessions: readonly SessionRecord[];
  todayYmd: string;
}) {
  const activeSkills = skills.filter((s) => !s.isDeleted && !s.isArchived);
  const activeExercises = exercises.filter((e) => !e.isDeleted && !e.isArchived);
  const completedTraining = sessions.filter(
    (s) => !s.isDeleted && !s.isDraft && !s.isScheduled && s.category === "training",
  );

  const [analyticsTab, setAnalyticsTab] =
    useState<TrainingAnalyticsSubTab>("overview");
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>("lifetime");
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabIndicatorRef = useRef<HTMLSpanElement | null>(null);
  useSlidingIndicator(tabListRef, tabIndicatorRef, analyticsTab);

  const initParts = (todayYmd || "2026-11-01").split("-").map(Number);
  const initialYear = initParts[0] || 2026;
  const initialMonthZeroBased = (initParts[1] || 11) - 1;

  const bundle = computeTrainingTabAnalytics({
    dogId: dog.id,
    sessions,
    skills,
    exercises,
    range: dateRange,
    now: todayYmd ? new Date(`${todayYmd}T12:00:00Z`) : undefined,
  });

  const activeSection = bundle[analyticsTab];
  const activeHeatmapMap =
    analyticsTab === "overview"
      ? bundle.allTimeDailyOverview
      : analyticsTab === "skills"
        ? bundle.allTimeDailySkills
        : analyticsTab === "exercises"
          ? bundle.allTimeDailyExercises
          : bundle.allTimeDailyLocations;

  const unitNoun =
    analyticsTab === "overview"
      ? "session"
      : analyticsTab === "skills"
        ? "skill"
        : analyticsTab === "exercises"
          ? "exercise"
          : "location";

  const lineDescription =
    analyticsTab === "overview"
      ? "Track how frequently you've trained over time."
      : analyticsTab === "skills"
        ? "Distinct skills practised each month."
        : analyticsTab === "exercises"
          ? "Distinct exercises practised each month."
          : "Distinct training locations used each month.";

  const heatmapSubtitle =
    analyticsTab === "overview"
      ? "See your training consistency throughout the month."
      : analyticsTab === "skills"
        ? "Distinct skills practised each day."
        : analyticsTab === "exercises"
          ? "Distinct exercises practised each day."
          : "Distinct training locations used each day.";

  return (
    <div className="space-y-6">
      {/* 1. Skills & Exercises Shortcut Card */}
      <Link href={`/dogs/${dog.id}/skills` as Route} className="block">
        <Card
          interactive
          padding="md"
          className="flex items-center justify-between gap-4"
        >
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]">
              <UlvenikIcon action="module.skills" size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                Skills &amp; Exercises
              </h2>
              <p className="mt-0.5 font-inter text-[13px] text-[var(--text-secondary)]">
                {activeSkills.length}{" "}
                {activeSkills.length === 1 ? "skill" : "skills"} ·{" "}
                {activeExercises.length}{" "}
                {activeExercises.length === 1 ? "exercise" : "exercises"}
              </p>
            </div>
          </div>
          <UlvenikIcon
            action="action.details"
            size={18}
            className="shrink-0 text-[var(--text-muted)]"
          />
        </Card>
      </Link>

      {/* 2. Training Sessions Card */}
      <Card padding="md" className="space-y-4">
        <Link
          href={`/dogs/${dog.id}/training-history` as Route}
          className="flex items-center justify-between gap-4"
        >
          <div className="min-w-0">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
              Training Sessions
            </h2>
            <p className="mt-0.5 font-inter text-[13px] text-[var(--text-secondary)]">
              {completedTraining.length}{" "}
              {completedTraining.length === 1
                ? "session recorded"
                : "sessions recorded"}
            </p>
          </div>
          <UlvenikIcon
            action="action.details"
            size={18}
            className="shrink-0 text-[var(--text-muted)]"
          />
        </Link>

        <Link
          href={`/sessions/new?category=training&dogId=${dog.id}` as Route}
          className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-[12px] bg-[var(--accent-primary)] px-6 font-inter text-[14px] font-medium text-[var(--text-on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)]"
        >
          <UlvenikIcon action="action.recordSession" size={18} />
          <span>Record Session</span>
        </Link>
      </Card>

      {/* 3. Training Analytics Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="font-barlow text-[22px] font-extrabold uppercase tracking-[0.04em]">
            Training Analytics
          </h2>
          <button
            type="button"
            onClick={() => setPeriodSheetOpen(true)}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon
              action="module.calendar"
              size={15}
              className="text-[var(--accent-mint)]"
            />
            <span>{formatTimePeriodLabel(dateRange)}</span>
          </button>
        </div>

        {/* 4 Approved Training Analytics Tabs */}
        <div
          ref={tabListRef}
          role="tablist"
          aria-label="Training Analytics Categories"
          className="relative flex gap-1 overflow-x-auto border-b border-[var(--border-hairline)] pb-px"
        >
          <span
            ref={tabIndicatorRef}
            aria-hidden="true"
            className="ulv-sliding-indicator pointer-events-none absolute bottom-0 start-0 h-[2px] rounded-full bg-[var(--accent-mint)] opacity-0"
          />
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "skills", label: "Skills" },
              { id: "exercises", label: "Exercises" },
              { id: "locations", label: "Locations" },
            ] as const
          ).map((t) => {
            const active = analyticsTab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                data-sliding-item={t.id}
                aria-selected={active}
                onClick={() => setAnalyticsTab(t.id)}
                className={`min-h-[42px] shrink-0 cursor-pointer whitespace-nowrap border-b-2 border-transparent px-4 font-inter text-[13px] font-medium transition-colors duration-200 active:scale-[0.97] ${
                  active
                    ? "text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Stat Grid (4 cards on Overview; strictly 2 side-by-side cards on Skills/Exercises/Locations) */}
        <AnimatedSwap transitionKey={`${analyticsTab}-${dateRange}`} direction="rise" className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Card padding="sm">
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              {activeSection.primaryStatLabel}
            </p>
            <p className="mt-1 truncate font-barlow text-[24px] font-extrabold leading-none text-[var(--text-primary)] sm:text-[26px]">
              {activeSection.primaryStatValue}
            </p>
          </Card>

          <Card padding="sm">
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              {activeSection.secondaryStatLabel}
            </p>
            <p className="mt-1 truncate font-barlow text-[24px] font-extrabold leading-none text-[var(--accent-mint)] sm:text-[26px]">
              {activeSection.secondaryStatValue}
            </p>
          </Card>

          {activeSection.tertiaryStatLabel ? (
            <Card padding="sm">
              <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                {activeSection.tertiaryStatLabel}
              </p>
              <p className="mt-1 font-barlow text-[24px] font-extrabold leading-none text-[var(--text-primary)] sm:text-[26px]">
                {activeSection.tertiaryStatValue}
              </p>
            </Card>
          ) : null}

          {activeSection.quaternaryStatLabel ? (
            <Card padding="sm">
              <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                {activeSection.quaternaryStatLabel}
              </p>
              <p className="mt-1 font-barlow text-[24px] font-extrabold leading-none text-[var(--accent-mint)] sm:text-[26px]">
                {activeSection.quaternaryStatValue}
              </p>
            </Card>
          ) : null}
        </div>

        <AnalyticsLineGraph
          title="Training Activity"
          subtitle={lineDescription}
          points={activeSection.monthlySeries.map((pt) => ({
            key: pt.monthKey,
            label: pt.label,
            value: pt.count,
          }))}
          unitLabel={`${unitNoun}s`}
        />

        <MonthlyActivityHeatmap
          heading="Training Activity Heatmap"
          subtitle={heatmapSubtitle}
          dayCountsByYmd={activeHeatmapMap}
          unitNoun={unitNoun}
          initialYear={initialYear}
          initialMonthZeroBased={initialMonthZeroBased}
        />

        <WeekdayPatternsChart
          heading="Training Patterns"
          weekdayCountsMonToSun={activeSection.weekdayCountsMonToSun}
          mostActiveWeekdayLabel={activeSection.mostActiveWeekdayLabel}
          unitNoun={unitNoun}
        />

        {activeSection.rankingTitle ? (
          <HorizontalRankedBars
            title={activeSection.rankingTitle}
            items={activeSection.rankedItems}
            unitLabel="sessions"
          />
        ) : null}
        </AnimatedSwap>
      </section>

      <TimePeriodSheet
        open={periodSheetOpen}
        onClose={() => setPeriodSheetOpen(false)}
        value={dateRange}
        onChange={setDateRange}
      />
    </div>
  );
}
