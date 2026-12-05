"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import type {
  CompetitionRecord,
  DogRecord,
  ExerciseRecord,
  SessionRecord,
  SkillRecord,
  SportRecord,
} from "@/core/db/schema";
import type { AnalyticsDateRange } from "@/core/domain/counting";
import { formatDurationCompact, formatRegionalDate } from "@/core/domain/datetime";
import {
  computeSportProgressAnalytics,
  filterDogSports,
  getCompletedSportSessionsForDog,
  partitionCompetitions,
  resolveLinkedWorkForSport,
} from "@/core/domain/sport";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { EmptyState } from "@/design-system/components/EmptyState";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import {
  AnalyticsLineGraph,
  MonthlyActivityHeatmap,
  TimePeriodSheet,
  formatTimePeriodLabel,
} from "@/features/analytics/UlvenikCharts";

/**
 * Dog > Sport Tab (`Sport Frontend Review v29`):
 * Strictly preserves the unified Dog Profile — no separate Sport Dogs category and no preset sports.
 * Sections: My Sports -> Sport Sessions -> Competitions & Trials -> Sport Progress.
 */
export function DogSportTab({
  dog,
  sports,
  skills,
  exercises,
  sessions,
  competitions,
  todayYmd,
}: {
  readonly dog: DogRecord;
  readonly sports: readonly SportRecord[];
  readonly skills: readonly SkillRecord[];
  readonly exercises: readonly ExerciseRecord[];
  readonly sessions: readonly SessionRecord[];
  readonly competitions: readonly CompetitionRecord[];
  readonly todayYmd: string;
}) {
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>("lifetime");
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);

  const activeSports = filterDogSports(sports, dog.id);
  const archivedSports = filterDogSports(sports, dog.id, {
    includeArchived: true,
  }).filter((s) => s.isArchived);

  const completedSportSessions = getCompletedSportSessionsForDog(sessions, dog.id);
  const compBuckets = partitionCompetitions(
    competitions,
    todayYmd ? new Date(`${todayYmd}T12:00:00Z`) : new Date(),
  );

  const initParts = (todayYmd || "2026-11-01").split("-").map(Number);
  const initialYear = initParts[0] || 2026;
  const initialMonthZeroBased = (initParts[1] || 11) - 1;

  const progress = computeSportProgressAnalytics({
    dogId: dog.id,
    sessions,
    skills,
    exercises,
    range: dateRange,
    now: todayYmd ? new Date(`${todayYmd}T12:00:00Z`) : undefined,
  });

  return (
    <div className="space-y-6">
      {/* 1. My Sports (strictly user-created; zero presets) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              My Sports
            </h2>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Create your own sports and link existing Core skills without duplicating records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {archivedSports.length > 0 ? (
              <Link
                href={`/dogs/${dog.id}/sport/archived` as Route}
                className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[12px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
              >
                Archived ({archivedSports.length})
              </Link>
            ) : null}
            <Link href={`/dogs/${dog.id}/sport/new` as Route}>
              <Button variant="secondary" actionIcon="action.add">
                Add Sport
              </Button>
            </Link>
          </div>
        </div>

        {activeSports.length === 0 ? (
          <EmptyState
            icon="goals"
            title="No Sports Yet"
            description="Add a sport this dog trains or competes in to group skills, sessions, progress and competitions."
            action={
              <Link
                href={`/dogs/${dog.id}/sport/new` as Route}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
              >
                <UlvenikIcon action="action.add" size={18} />
                <span>Add Sport</span>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {activeSports.map((sport) => {
              const linked = resolveLinkedWorkForSport(sport, skills, exercises);
              const sportSessionsCount = completedSportSessions.filter((s) =>
                s.sportItems.some((item) => item.sportId === sport.id),
              ).length;
              return (
                <Link
                  key={sport.id}
                  href={`/dogs/${dog.id}/sport/${sport.id}` as Route}
                  className="block"
                >
                  <Card interactive className="flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <h3 className="truncate font-barlow text-[20px] font-bold uppercase tracking-[0.03em] text-[var(--text-primary)]">
                        {sport.name}
                      </h3>
                      {sport.description ? (
                        <p className="truncate font-inter text-[12px] text-[var(--text-secondary)]">
                          {sport.description}
                        </p>
                      ) : null}
                      <p className="font-inter text-[12px] text-[var(--text-muted)]">
                        {linked.linkedSkills.length} skill{linked.linkedSkills.length === 1 ? "" : "s"} ·{" "}
                        {linked.linkedExercises.length} exercise{linked.linkedExercises.length === 1 ? "" : "s"} ·{" "}
                        {sportSessionsCount} session{sportSessionsCount === 1 ? "" : "s"}
                      </p>
                    </div>
                    <UlvenikIcon
                      action="action.details"
                      size={18}
                      className="shrink-0 text-[var(--text-muted)]"
                    />
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Sport Sessions (Single Record Supporting Multi-Sport Selection) */}
      <Card padding="lg" className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/dogs/${dog.id}/sport/sessions` as Route}
          className="flex min-w-0 flex-1 items-center gap-3.5"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--accent-mint)]">
            <UlvenikIcon action="module.history" size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="font-barlow text-[19px] font-bold uppercase tracking-[0.04em]">
              Sport Sessions
            </h3>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              {completedSportSessions.length} session{completedSportSessions.length === 1 ? "" : "s"} recorded
            </p>
          </div>
        </Link>

        <Link
          href={`/sessions/new?category=sport&dogId=${dog.id}` as Route}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-4 font-inter text-[13px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.recordSession" size={16} />
          <span>Record Sport Session</span>
        </Link>
      </Card>

      {/* 3. Competitions & Trials */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Competitions &amp; Trials
            </h2>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              {compBuckets.upcoming.length} upcoming · {compBuckets.history.length} past
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dogs/${dog.id}/sport/competitions` as Route}
              className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
            >
              View All
            </Link>
            <Link href={`/dogs/${dog.id}/sport/competitions/new` as Route}>
              <Button variant="secondary" actionIcon="action.add">
                Add Competition
              </Button>
            </Link>
          </div>
        </div>

        {compBuckets.upcoming.length === 0 && compBuckets.history.length === 0 ? (
          <EmptyState
            icon="calendar"
            title="No Competitions Yet"
            description="Record upcoming trials and past competition results with scores and documents."
            action={
              <Link href={`/dogs/${dog.id}/sport/competitions/new` as Route}>
                <Button variant="primary" actionIcon="action.add">
                  Add Competition
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {[...compBuckets.upcoming.slice(0, 2), ...compBuckets.history.slice(0, 2)].map((comp) => {
              const sportName =
                sports.find((s) => s.id === comp.sportId)?.name ?? "Sport";
              const isUpcoming = compBuckets.upcoming.some((u) => u.id === comp.id);
              return (
                <Link
                  key={comp.id}
                  href={`/dogs/${dog.id}/sport/competitions/${comp.id}` as Route}
                  className="block"
                >
                  <Card interactive padding="sm" className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-inter text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                          {isUpcoming ? "Upcoming" : "History"}
                        </span>
                        <span className="font-inter text-[12px] text-[var(--text-muted)]">
                          {sportName}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-inter text-[14px] font-medium text-[var(--text-primary)]">
                        {comp.title}
                      </p>
                      <p className="font-inter text-[12px] text-[var(--text-muted)]">
                        {formatRegionalDate(comp.originalDate, "DD/MM/YYYY", "UTC")}
                        {comp.locationName ? ` · ${comp.locationName}` : ""}
                        {comp.placement ? ` · ${comp.placement}` : ""}
                      </p>
                    </div>
                    <UlvenikIcon
                      action="action.details"
                      size={16}
                      className="shrink-0 text-[var(--text-muted)]"
                    />
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Sport Progress Overview */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Sport Progress
          </h2>
          <button
            type="button"
            onClick={() => setPeriodSheetOpen(true)}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="module.calendar" size={14} className="text-[var(--accent-mint)]" />
            <span>{formatTimePeriodLabel(dateRange)}</span>
          </button>
        </div>

        {completedSportSessions.length === 0 ? (
          <EmptyState
            icon="progress"
            title="No Sport Progress Yet"
            description="Record a sport session to see your session trends, duration and training patterns."
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Card>
                <p className="font-inter text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Total Sport Sessions
                </p>
                <p className="mt-2 font-barlow text-[28px] font-bold leading-none text-[var(--text-primary)]">
                  {progress.totalSessions}
                </p>
              </Card>
              <Card>
                <p className="font-inter text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Total Training Duration
                </p>
                <p className="mt-2 font-barlow text-[28px] font-bold leading-none text-[var(--accent-mint)]">
                  {progress.totalDurationSeconds > 0
                    ? formatDurationCompact(progress.totalDurationSeconds)
                    : "0m"}
                </p>
              </Card>
            </div>

            <AnalyticsLineGraph
              title="Sport Training Activity"
              subtitle="Distinct sport sessions recorded over time."
              points={progress.monthlySeries.map((pt) => ({
                key: pt.monthKey,
                label: pt.label,
                value: pt.count,
              }))}
              unitLabel="sessions"
            />

            <MonthlyActivityHeatmap
              heading="Sport Activity Heatmap"
              dayCountsByYmd={progress.allTimeDailyCounts}
              initialYear={initialYear}
              initialMonthZeroBased={initialMonthZeroBased}
              unitNoun="session"
            />
          </div>
        )}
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
