"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";
import type {
  DogRecord,
  SCActivityRecord,
  SCMetricKind,
  SessionRecord,
} from "@/core/db/schema";
import {
  computeSCAnalytics,
  extractSCActivityProgressSeries,
} from "@/core/domain/analytics";
import type { AnalyticsDateRange } from "@/core/domain/counting";
import {
  formatDurationCompact,
  formatRegionalDate,
} from "@/core/domain/datetime";
import { Card } from "@/design-system/components/Card";
import { EmptyState } from "@/design-system/components/EmptyState";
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

type SCAnalyticsSubTab = "overview" | "activities" | "progress";

const METRIC_LABELS: Record<SCMetricKind, string> = {
  repetitions: "Repetitions",
  sets: "Sets",
  duration_seconds: "Duration",
  distance: "Distance",
  resistance_weight: "Resistance / Weight",
};

/**
 * Dog > S&C Tab (S&C Handover v53 Pages 2-17):
 * Exact order: Activity Library card -> S&C Sessions card + Record S&C Session ->
 * S&C Analytics (Overview | Activities | Progress — NO Locations tab!).
 */
export function DogSCTab({
  dog,
  activities,
  sessions,
  todayYmd,
}: {
  dog: DogRecord;
  activities: readonly SCActivityRecord[];
  sessions: readonly SessionRecord[];
  todayYmd: string;
}) {
  const activeActivities = activities.filter((a) => !a.isDeleted && !a.isArchived);
  const completedSC = sessions.filter(
    (s) => !s.isDeleted && !s.isDraft && !s.isScheduled && s.category === "sc",
  );

  const [analyticsTab, setAnalyticsTab] =
    useState<SCAnalyticsSubTab>("overview");
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>("lifetime");
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);
  const scTabListRef = useRef<HTMLDivElement | null>(null);
  const scTabIndicatorRef = useRef<HTMLSpanElement | null>(null);
  useSlidingIndicator(scTabListRef, scTabIndicatorRef, analyticsTab);

  const [selectedActivityId, setSelectedActivityId] = useState<string>(
    () => activeActivities[0]?.id ?? "",
  );
  const effectiveActivityId = activeActivities.some(
    (a) => a.id === selectedActivityId,
  )
    ? selectedActivityId
    : (activeActivities[0]?.id ?? "");
  const effectiveActivity =
    activeActivities.find((a) => a.id === effectiveActivityId) ?? null;

  const availableMetrics: readonly SCMetricKind[] =
    effectiveActivity && effectiveActivity.enabledMetrics.length > 0
      ? effectiveActivity.enabledMetrics.map((m) => m.kind)
      : ["repetitions", "sets", "duration_seconds", "distance", "resistance_weight"];

  const [selectedMetric, setSelectedMetric] = useState<SCMetricKind>(
    () => availableMetrics[0] ?? "repetitions",
  );
  const effectiveMetric = availableMetrics.includes(selectedMetric)
    ? selectedMetric
    : (availableMetrics[0] ?? "repetitions");

  const [selectedUnitOverride, setSelectedUnitOverride] = useState<string | null>(
    null,
  );
  const [selectedReadingSessionId, setSelectedReadingSessionId] = useState<
    string | null
  >(null);

  const initParts = (todayYmd || "2026-11-01").split("-").map(Number);
  const initialYear = initParts[0] || 2026;
  const initialMonthZeroBased = (initParts[1] || 11) - 1;
  const refDate = todayYmd ? new Date(`${todayYmd}T12:00:00Z`) : undefined;

  const scStats = computeSCAnalytics({
    dogId: dog.id,
    sessions,
    activities,
    range: dateRange,
    now: refDate,
  });

  const preferredUnitSpec = effectiveActivity?.enabledMetrics.find(
    (m) => m.kind === effectiveMetric,
  );
  const requestedUnit =
    selectedUnitOverride === "kg" ||
    selectedUnitOverride === "lb" ||
    selectedUnitOverride === "m" ||
    selectedUnitOverride === "km" ||
    selectedUnitOverride === "mi"
      ? selectedUnitOverride
      : (preferredUnitSpec?.unit ?? null);

  const progressResult = effectiveActivityId
    ? extractSCActivityProgressSeries({
        dogId: dog.id,
        sessions,
        activityId: effectiveActivityId,
        metricKind: effectiveMetric,
        preferredUnit: requestedUnit,
        range: dateRange,
        now: refDate,
      })
    : { readings: [], availableUnits: [], activeUnit: "" };

  const selectedReading =
    progressResult.readings.find((r) => r.sessionId === selectedReadingSessionId) ??
    (progressResult.readings.length > 0
      ? progressResult.readings[progressResult.readings.length - 1]
      : null);

  return (
    <div className="space-y-6">
      {/* 1. Activity Library Shortcut Card */}
      <Link href={`/dogs/${dog.id}/sc/activities` as Route} className="block">
        <Card
          interactive
          padding="md"
          className="flex items-center justify-between gap-4"
        >
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]">
              <UlvenikIcon action="module.sc" size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                Activity Library
              </h2>
              <p className="mt-0.5 font-inter text-[13px] text-[var(--text-secondary)]">
                {activeActivities.length}{" "}
                {activeActivities.length === 1 ? "activity" : "activities"}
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

      {/* 2. S&C Sessions Card */}
      <Card padding="md" className="space-y-4">
        <Link
          href={`/dogs/${dog.id}/sc/sessions` as Route}
          className="flex items-center justify-between gap-4"
        >
          <div className="min-w-0">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
              S&amp;C Sessions
            </h2>
            <p className="mt-0.5 font-inter text-[13px] text-[var(--text-secondary)]">
              {completedSC.length}{" "}
              {completedSC.length === 1 ? "session recorded" : "sessions recorded"}
            </p>
          </div>
          <UlvenikIcon
            action="action.details"
            size={18}
            className="shrink-0 text-[var(--text-muted)]"
          />
        </Link>

        <Link
          href={`/sessions/new?category=sc&dogId=${dog.id}` as Route}
          className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-[12px] bg-[var(--accent-primary)] px-6 font-inter text-[14px] font-medium text-[var(--text-on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)]"
        >
          <UlvenikIcon action="action.recordSession" size={18} />
          <span>Record S&amp;C Session</span>
        </Link>
      </Card>

      {/* 3. S&C Analytics Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="font-barlow text-[22px] font-extrabold uppercase tracking-[0.04em]">
            S&amp;C Analytics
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

        {/* 3 Approved Tabs: Overview | Activities | Progress */}
        <div
          ref={scTabListRef}
          role="tablist"
          aria-label="S&C Analytics Categories"
          className="relative flex gap-1 overflow-x-auto border-b border-[var(--border-hairline)] pb-px"
        >
          <span
            ref={scTabIndicatorRef}
            aria-hidden="true"
            className="ulv-sliding-indicator pointer-events-none absolute bottom-0 start-0 h-[2px] rounded-full bg-[var(--accent-mint)] opacity-0"
          />
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "activities", label: "Activities" },
              { id: "progress", label: "Progress" },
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

        <AnimatedSwap transitionKey={`${analyticsTab}-${dateRange}`} direction="rise">
        {analyticsTab === "overview" ? (
          <div className="space-y-4">
            {/* Strictly 2 Overview Stats ONLY (v53 Page 12) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Card padding="sm">
                <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Total S&amp;C Sessions
                </p>
                <p className="mt-1 font-barlow text-[26px] font-extrabold leading-none">
                  {scStats.overviewTotalSessions}
                </p>
              </Card>
              <Card padding="sm">
                <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Total Duration
                </p>
                <p className="mt-1 font-barlow text-[26px] font-extrabold leading-none text-[var(--accent-mint)]">
                  {formatDurationCompact(scStats.overviewTotalDurationSeconds)}
                </p>
              </Card>
            </div>

            <AnalyticsLineGraph
              title="S&C Activity"
              subtitle="Number of recorded S&C sessions over time."
              points={scStats.overviewMonthlySeries.map((pt) => ({
                key: pt.monthKey,
                label: pt.label,
                value: pt.count,
              }))}
              unitLabel="sessions"
            />

            <MonthlyActivityHeatmap
              heading="S&C Monthly Heatmap"
              subtitle="Track your dog's S&C consistency throughout the month."
              dayCountsByYmd={scStats.overviewDayCountsAllTime}
              unitNoun="session"
              initialYear={initialYear}
              initialMonthZeroBased={initialMonthZeroBased}
            />

            <WeekdayPatternsChart
              heading="S&C Training Patterns"
              weekdayCountsMonToSun={scStats.overviewWeekdayCounts}
              mostActiveWeekdayLabel={scStats.overviewMostActiveWeekday}
              unitNoun="session"
            />
          </div>
        ) : analyticsTab === "activities" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Card padding="sm">
                <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  {scStats.activitiesAnalytics.primaryStatLabel}
                </p>
                <p className="mt-1 font-barlow text-[26px] font-extrabold leading-none">
                  {scStats.activitiesAnalytics.primaryStatValue}
                </p>
              </Card>
              <Card padding="sm">
                <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  {scStats.activitiesAnalytics.secondaryStatLabel}
                </p>
                <p className="mt-1 truncate font-barlow text-[24px] font-extrabold leading-none text-[var(--accent-mint)]">
                  {scStats.activitiesAnalytics.secondaryStatValue}
                </p>
              </Card>
            </div>

            <AnalyticsLineGraph
              title="S&C Activity"
              subtitle="Distinct S&C activities performed each month."
              points={scStats.activitiesAnalytics.monthlySeries.map((pt) => ({
                key: pt.monthKey,
                label: pt.label,
                value: pt.count,
              }))}
              unitLabel="activities"
            />

            <MonthlyActivityHeatmap
              heading="S&C Monthly Heatmap"
              subtitle="Distinct S&C activities recorded each day."
              dayCountsByYmd={scStats.activitiesAnalytics.dayCountsByYmd}
              unitNoun="activity"
              initialYear={initialYear}
              initialMonthZeroBased={initialMonthZeroBased}
            />

            <WeekdayPatternsChart
              heading="S&C Training Patterns"
              weekdayCountsMonToSun={
                scStats.activitiesAnalytics.weekdayCountsMonToSun
              }
              mostActiveWeekdayLabel={
                scStats.activitiesAnalytics.mostActiveWeekdayLabel
              }
              unitNoun="activity"
            />

            <HorizontalRankedBars
              title="Most Trained Activities"
              items={scStats.activitiesAnalytics.rankedItems}
              unitLabel="sessions"
            />
          </div>
        ) : (
          <div className="space-y-4">
            <Card className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="sc-progress-activity"
                  className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
                >
                  Activity
                </label>
                <select
                  id="sc-progress-activity"
                  value={effectiveActivityId}
                  onChange={(e) => {
                    setSelectedActivityId(e.target.value);
                    setSelectedUnitOverride(null);
                    setSelectedReadingSessionId(null);
                  }}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                >
                  {activeActivities.length === 0 ? (
                    <option value="">No Activities Yet</option>
                  ) : (
                    activeActivities.map((act) => (
                      <option key={act.id} value={act.id}>
                        {act.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="sc-progress-metric"
                  className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
                >
                  Measurement
                </label>
                <select
                  id="sc-progress-metric"
                  value={effectiveMetric}
                  onChange={(e) => {
                    setSelectedMetric(e.target.value as SCMetricKind);
                    setSelectedUnitOverride(null);
                    setSelectedReadingSessionId(null);
                  }}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                >
                  {availableMetrics.map((m) => (
                    <option key={m} value={m}>
                      {METRIC_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>
            </Card>

            {progressResult.availableUnits.length > 1 ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-inter text-[12px] text-[var(--text-muted)]">
                  Recorded Units:
                </span>
                {progressResult.availableUnits.map((unitOpt) => (
                  <button
                    key={unitOpt}
                    type="button"
                    onClick={() => {
                      setSelectedUnitOverride(unitOpt);
                      setSelectedReadingSessionId(null);
                    }}
                    className={`min-h-[34px] rounded-[8px] border px-3 font-inter text-[12px] font-medium transition-colors ${
                      progressResult.activeUnit === unitOpt
                        ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {unitOpt}
                  </button>
                ))}
              </div>
            ) : null}

            <AnalyticsLineGraph
              title={`${effectiveActivity?.name ?? "Activity"} · ${METRIC_LABELS[effectiveMetric]}`}
              subtitle={
                progressResult.activeUnit
                  ? `Recorded measurements (${progressResult.activeUnit})`
                  : undefined
              }
              points={progressResult.readings.map((r) => ({
                key: r.sessionId,
                label: formatRegionalDate(r.originalDate, "DD/MM/YYYY", "UTC").slice(0, 5),
                value: r.value,
                detail: `${r.value} ${r.unitLabel}`,
              }))}
              unitLabel={progressResult.activeUnit}
              onPointClick={(key) => setSelectedReadingSessionId(key)}
              emptyContent={
                <EmptyState
                  icon="progress"
                  title="No Progress Data Yet"
                  description="Record your first S&C session to start tracking progress."
                  action={
                    <Link
                      href={
                        (effectiveActivityId
                          ? `/sessions/new?category=sc&dogId=${dog.id}&activityId=${effectiveActivityId}`
                          : `/sessions/new?category=sc&dogId=${dog.id}`) as Route
                      }
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
                    >
                      <UlvenikIcon action="action.recordSession" size={18} />
                      <span>Record S&amp;C Session</span>
                    </Link>
                  }
                />
              }
            />

            {selectedReading ? (
              <Card
                padding="sm"
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="font-inter text-[14px] font-semibold">
                    {selectedReading.value} {selectedReading.unitLabel} ·{" "}
                    {formatRegionalDate(selectedReading.originalDate, "DD/MM/YYYY", "UTC")}
                  </p>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    {selectedReading.sessionTitle}
                  </p>
                </div>
                <Link
                  href={`/sessions/${selectedReading.sessionId}` as Route}
                  className="inline-flex items-center gap-1.5 font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
                >
                  <span>View Session</span>
                  <UlvenikIcon action="action.details" size={14} />
                </Link>
              </Card>
            ) : null}
          </div>
        )}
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
