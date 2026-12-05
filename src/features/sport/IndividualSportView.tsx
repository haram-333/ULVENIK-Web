"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { AnalyticsDateRange } from "@/core/domain/counting";
import { formatDurationCompact, formatRegionalDate } from "@/core/domain/datetime";
import {
  computeSportProgressAnalytics,
  getCompletedSportSessionsForDog,
  partitionCompetitions,
  resolveLinkedWorkForSport,
  resolveSportItemInSession,
} from "@/core/domain/sport";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveSport,
  createExerciseForSportSkill,
  createSkillForSport,
  softDeleteSport,
  toggleLinkedExerciseOnSport,
  toggleLinkedSkillOnSport,
} from "@/core/repositories/sport-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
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

type SportProgressSubTab = "overview" | "skills" | "patterns";

/**
 * Individual Sport Page (`Sport Frontend Review v29`):
 * Sport Skills & Exercises (shared Core entities, zero duplicates) -> Sport Sessions ->
 * Sport Progress (Overview, Skills & Exercises w/ drill-down to original Skill/Exercise,
 * Training Patterns) -> Competitions & Trials (scoped to this Sport).
 */
export function IndividualSportView({
  dogId,
  sportId,
}: {
  readonly dogId: string;
  readonly sportId: string;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const [progressTab, setProgressTab] =
    useState<SportProgressSubTab>("overview");
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>("lifetime");
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Skill / Exercise linking & creation sheets
  const [linkSheetOpen, setLinkSheetOpen] = useState(false);
  const [newSkillOpen, setNewSkillOpen] = useState(false);
  const [newSkillName, setNewSkillName] = useState("");
  const [newSkillDesc, setNewSkillDesc] = useState("");
  const [newExTargetSkillId, setNewExTargetSkillId] = useState<string | null>(
    null,
  );
  const [newExName, setNewExName] = useState("");

  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabIndicatorRef = useRef<HTMLSpanElement | null>(null);
  useSlidingIndicator(tabListRef, tabIndicatorRef, progressTab);

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, sport, skills, exercises, sessions, competitions] =
      await Promise.all([
        db.dogs.get(dogId),
        db.sports.get(sportId),
        db.skills.where("dogId").equals(dogId).filter((s) => !s.isDeleted).toArray(),
        db.exercises
          .where("dogId")
          .equals(dogId)
          .filter((e) => !e.isDeleted)
          .toArray(),
        db.sessions
          .where("dogId")
          .equals(dogId)
          .filter((s) => !s.isDeleted)
          .toArray(),
        db.competitions
          .where("dogId")
          .equals(dogId)
          .filter((c) => !c.isDeleted)
          .toArray(),
      ]);

    return {
      dog: dog ?? null,
      sport: sport && !sport.isDeleted ? sport : null,
      skills,
      exercises,
      sessions,
      competitions,
      todayYmd: new Date().toISOString().slice(0, 10),
    };
  }, [dogId, sportId]);

  if (bundle === undefined) {
    return (
      <Container preset="workspace" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading sport…
        </p>
      </Container>
    );
  }

  if (!bundle.sport || !bundle.dog) {
    return (
      <Container preset="settings" className="space-y-6">
        <EmptyState
          icon="goals"
          title="Sport Not Found"
          description="This sport may have been deleted."
          action={
            <Link href={`/dogs/${dogId}?tab=sport` as Route}>
              <Button>Back to Sport</Button>
            </Link>
          }
        />
      </Container>
    );
  }

  const { dog, sport, skills, exercises, sessions, competitions, todayYmd } =
    bundle;
  const activeSkills = skills.filter((s) => !s.isArchived);
  const activeExercises = exercises.filter((e) => !e.isArchived);

  const linked = resolveLinkedWorkForSport(sport, skills, exercises);
  const sportSessions = getCompletedSportSessionsForDog(sessions, dog.id).filter(
    (s) => s.sportItems.some((item) => item.sportId === sport.id),
  );
  const compBuckets = partitionCompetitions(
    competitions,
    new Date(`${todayYmd}T12:00:00Z`),
    sport.id,
  );

  const initParts = todayYmd.split("-").map(Number);
  const progress = computeSportProgressAnalytics({
    dogId: dog.id,
    sessions,
    skills,
    exercises,
    sportId: sport.id,
    range: dateRange,
    now: new Date(`${todayYmd}T12:00:00Z`),
  });

  const handleCreateSkill = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSkillName.trim()) return;
    await createSkillForSport(
      {
        ownerUserId: accountCtx.ownerUserId,
        deviceId: accountCtx.deviceId,
      },
      {
        dogId: dog.id,
        sportId: sport.id,
        name: newSkillName.trim(),
        description: newSkillDesc.trim() || null,
      },
    );
    setNewSkillName("");
    setNewSkillDesc("");
    setNewSkillOpen(false);
  };

  const handleCreateExercise = async (e: FormEvent) => {
    e.preventDefault();
    if (!newExTargetSkillId || !newExName.trim()) return;
    await createExerciseForSportSkill(
      {
        ownerUserId: accountCtx.ownerUserId,
        deviceId: accountCtx.deviceId,
      },
      {
        dogId: dog.id,
        sportId: sport.id,
        skillId: newExTargetSkillId,
        name: newExName.trim(),
      },
    );
    setNewExName("");
    setNewExTargetSkillId(null);
  };

  const linkedSkillSet = new Set(linked.linkedSkills.map((s) => s.id));
  const linkedExerciseSet = new Set(linked.linkedExercises.map((e) => e.id));

  return (
    <Container preset="workspace" className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={`/dogs/${dog.id}?tab=sport` as Route}
            aria-label="Back to Sport"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>
          <div className="min-w-0">
            <p className="font-inter text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent-mint)]">
              {dog.name} · Sport
            </p>
            <h1 className="truncate font-barlow text-[28px] font-extrabold uppercase leading-tight sm:text-[34px]">
              {sport.name}
            </h1>
            {sport.description ? (
              <p className="mt-0.5 font-inter text-[13px] text-[var(--text-secondary)]">
                {sport.description}
              </p>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Sport options"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.overflow" size={18} />
        </button>
      </div>

      {/* 1. Sport Skills & Exercises (Reuses Core Entities Without Duplicates) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Sport Skills &amp; Exercises
            </h2>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Link existing Core skills or add new ones — edits sync cleanly everywhere.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setLinkSheetOpen(true)}>
              Link Core Skills
            </Button>
            <Button
              variant="primary"
              actionIcon="action.add"
              onClick={() => setNewSkillOpen(true)}
            >
              Add Skill
            </Button>
          </div>
        </div>

        {linked.linkedSkills.length === 0 && linked.linkedExercises.length === 0 ? (
          <EmptyState
            icon="skills"
            title="No Sport Skills Linked Yet"
            description="Create a new skill or link existing Core Training skills to track them inside this sport."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {linked.linkedSkills.map((sk) => {
              const skExercises = linked.linkedExercises.filter(
                (ex) => ex.skillId === sk.id,
              );
              return (
                <Card key={sk.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/dogs/${dog.id}/skills/${sk.id}` as Route}
                      className="min-w-0 flex-1 hover:text-[var(--accent-mint)]"
                    >
                      <h3 className="truncate font-barlow text-[19px] font-bold uppercase tracking-[0.03em]">
                        {sk.name}
                      </h3>
                      <p className="font-inter text-[12px] text-[var(--text-muted)]">
                        {skExercises.length} linked exercise
                        {skExercises.length === 1 ? "" : "s"} · Open Skill Details →
                      </p>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setNewExTargetSkillId(sk.id)}
                      className="inline-flex min-h-[32px] items-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-inter text-[11px] font-medium hover:border-[var(--accent-moss)]"
                    >
                      + Exercise
                    </button>
                  </div>

                  {skExercises.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {skExercises.map((ex) => (
                        <Link
                          key={ex.id}
                          href={`/dogs/${dog.id}/exercises/${ex.id}` as Route}
                          className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 font-inter text-[12px] text-[var(--text-secondary)] hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
                        >
                          {ex.name}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Sport Sessions */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Sport Sessions
            </h2>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              {sportSessions.length} session{sportSessions.length === 1 ? "" : "s"} including {sport.name}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dogs/${dog.id}/sport/${sport.id}/sessions` as Route}
              className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
            >
              View History
            </Link>
            <Link
              href={`/sessions/new?category=sport&dogId=${dog.id}&sportId=${sport.id}` as Route}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-4 font-inter text-[13px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.recordSession" size={16} />
              <span>Record Sport Session</span>
            </Link>
          </div>
        </div>

        {sportSessions.length === 0 ? (
          <EmptyState
            icon="record_session"
            title="No Sport Sessions Yet"
            description="Record a single-sport or multi-sport session to start tracking progress here."
          />
        ) : (
          <div className="space-y-2.5">
            {sportSessions.slice(0, 4).map((sess) => {
              const attr = resolveSportItemInSession(sess, sport.id);
              const isMultiSport = sess.sportItems.length > 1;
              return (
                <Link
                  key={sess.id}
                  href={`/sessions/${sess.id}` as Route}
                  className="block"
                >
                  <Card interactive padding="sm" className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-inter text-[14px] font-semibold">
                          {sess.title}
                        </p>
                        {isMultiSport ? (
                          <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-inter text-[10px] font-medium text-[var(--accent-mint)]">
                            {sess.sportItems.length} Sports
                          </span>
                        ) : null}
                      </div>
                      <p className="font-inter text-[12px] text-[var(--text-muted)]">
                        {formatRegionalDate(sess.originalDate, "DD/MM/YYYY", "UTC")}
                        {attr.attributedDurationSeconds > 0
                          ? ` · ${formatDurationCompact(attr.attributedDurationSeconds)}`
                          : sess.durationSeconds > 0
                            ? ` · ${formatDurationCompact(sess.durationSeconds)} total`
                            : ""}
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

      {/* 3. Sport Progress (Overview | Skills & Exercises | Training Patterns) */}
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

        <div
          ref={tabListRef}
          className="relative flex w-fit max-w-full overflow-x-auto border-b border-[var(--border-hairline)]"
          role="tablist"
        >
          <span
            ref={tabIndicatorRef}
            aria-hidden="true"
            className="ulv-sliding-indicator pointer-events-none absolute bottom-0 start-0 h-[2px] rounded-full bg-[var(--accent-mint)] opacity-0"
          />
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "skills", label: "Skills & Exercises" },
              { id: "patterns", label: "Training Patterns" },
            ] as const
          ).map((t) => {
            const active = progressTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                data-sliding-item={t.id}
                aria-selected={active}
                onClick={() => setProgressTab(t.id)}
                className={`min-h-[40px] shrink-0 border-b-2 border-transparent px-4 font-inter text-[13px] font-medium transition-colors ${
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

        {sportSessions.length === 0 ? (
          <EmptyState
            icon="progress"
            title="No Sport Progress Yet"
            description={`Record a session for ${sport.name} to view trends, skills breakdown and weekday patterns.`}
          />
        ) : (
          <AnimatedSwap transitionKey={`${progressTab}-${dateRange}`} direction="rise">
            {progressTab === "overview" ? (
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
                  title={`${sport.name} Sessions`}
                  subtitle="Sessions over time matching selected period."
                  points={progress.monthlySeries.map((pt) => ({
                    key: pt.monthKey,
                    label: pt.label,
                    value: pt.count,
                  }))}
                  unitLabel="sessions"
                />

                <MonthlyActivityHeatmap
                  heading="Training Calendar Heatmap"
                  dayCountsByYmd={progress.allTimeDailyCounts}
                  initialYear={initParts[0] || 2026}
                  initialMonthZeroBased={(initParts[1] || 11) - 1}
                  unitNoun="session"
                />
              </div>
            ) : progressTab === "skills" ? (
              <div className="space-y-4">
                <Card>
                  <p className="font-inter text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Distinct Skills &amp; Exercises Practised
                  </p>
                  <p className="mt-2 font-barlow text-[28px] font-bold leading-none text-[var(--accent-mint)]">
                    {progress.distinctWorkCount}
                  </p>
                </Card>

                <HorizontalRankedBars
                  title="Most Practised Skills & Exercises"
                  items={progress.rankedWorkItems}
                  emptyMessage="Link skills or exercises inside Sport Sessions to rank them here."
                  onSelectItem={(item) => {
                    const [kind, targetId] = item.id.split(":");
                    if (!targetId) return;
                    if (kind === "exercise") {
                      router.push(`/dogs/${dog.id}/exercises/${targetId}` as Route);
                    } else {
                      router.push(`/dogs/${dog.id}/skills/${targetId}` as Route);
                    }
                  }}
                />
              </div>
            ) : (
              <div className="space-y-4">
                <Card>
                  <p className="font-inter text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Most Active Day
                  </p>
                  <p className="mt-2 font-barlow text-[24px] font-bold uppercase text-[var(--accent-mint)]">
                    {progress.mostActiveWeekdayLabel ?? "Not Enough Data"}
                  </p>
                </Card>

                <WeekdayPatternsChart
                  heading="Sport Training Patterns"
                  weekdayCountsMonToSun={progress.weekdayCountsMonToSun}
                  mostActiveWeekdayLabel={progress.mostActiveWeekdayLabel}
                  unitNoun="session"
                />
              </div>
            )}
          </AnimatedSwap>
        )}
      </section>

      {/* 4. Competitions & Trials Scoped to This Sport */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              {sport.name} Competitions &amp; Trials
            </h2>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              {compBuckets.upcoming.length} upcoming · {compBuckets.history.length} completed
            </p>
          </div>
          <Link href={`/dogs/${dog.id}/sport/competitions/new?sportId=${sport.id}` as Route}>
            <Button variant="secondary" actionIcon="action.add">
              Add Competition
            </Button>
          </Link>
        </div>

        {compBuckets.upcoming.length === 0 && compBuckets.history.length === 0 ? (
          <EmptyState
            icon="calendar"
            title="No Competitions Yet"
            description={`No trials recorded for ${sport.name} yet.`}
          />
        ) : (
          <div className="space-y-2.5">
            {[...compBuckets.upcoming, ...compBuckets.history].slice(0, 5).map((comp) => (
              <Link
                key={comp.id}
                href={`/dogs/${dog.id}/sport/competitions/${comp.id}` as Route}
                className="block"
              >
                <Card interactive padding="sm" className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-inter text-[14px] font-medium">
                      {comp.title}
                    </p>
                    <p className="font-inter text-[12px] text-[var(--text-muted)]">
                      {formatRegionalDate(comp.originalDate, "DD/MM/YYYY", "UTC")}
                      {comp.overallResult ? ` · ${comp.overallResult}` : ""}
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
            ))}
          </div>
        )}
      </section>

      {/* Sheets */}
      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Sport Options"
      >
        <div className="space-y-2.5">
          <Link
            href={`/dogs/${dog.id}/sport/${sport.id}/edit` as Route}
            onClick={() => setMenuOpen(false)}
            className="flex min-h-[48px] w-full items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <span>Edit Sport</span>
            <UlvenikIcon action="action.edit" size={16} />
          </Link>
          <button
            type="button"
            onClick={async () => {
              await archiveSport(
                {
                  ownerUserId: accountCtx.ownerUserId,
                  deviceId: accountCtx.deviceId,
                },
                sport.id,
                true,
              );
              setMenuOpen(false);
              router.replace(`/dogs/${dog.id}?tab=sport` as Route);
            }}
            className="flex min-h-[48px] w-full items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <span>Archive Sport</span>
            <UlvenikIcon action="module.history" size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setDeleteOpen(true);
            }}
            className="flex min-h-[48px] w-full items-center justify-between rounded-[12px] border border-[#B45353]/40 bg-[#B45353]/10 px-4 font-inter text-[14px] font-medium text-[var(--danger-text)]"
          >
            <span>Delete Sport</span>
          </button>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Sport"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] leading-[1.6] text-[var(--text-secondary)]">
            Deleting {sport.name} removes it from My Sports while preserving historical sessions, competitions and linked Core Training skills.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await softDeleteSport(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  sport.id,
                );
                router.replace(`/dogs/${dog.id}?tab=sport` as Route);
              }}
            >
              Delete Sport
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={linkSheetOpen}
        onClose={() => setLinkSheetOpen(false)}
        title="Link Existing Core Skills & Exercises"
      >
        <div className="space-y-4">
          <p className="font-inter text-[12px] text-[var(--text-muted)]">
            Select skills from Core Training to reuse them directly inside {sport.name}.
          </p>
          {activeSkills.length === 0 ? (
            <p className="py-4 text-center font-inter text-[13px] text-[var(--text-muted)]">
              No Core Training skills exist for {dog.name} yet.
            </p>
          ) : (
            <div className="max-h-[55vh] space-y-2 overflow-y-auto">
              {activeSkills.map((sk) => {
                const isLinked = linkedSkillSet.has(sk.id);
                const skExercises = activeExercises.filter((e) => e.skillId === sk.id);
                return (
                  <div
                    key={sk.id}
                    className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
                  >
                    <label className="flex cursor-pointer items-center justify-between gap-3">
                      <span className="font-inter text-[14px] font-medium">
                        {sk.name}
                      </span>
                      <input
                        type="checkbox"
                        checked={isLinked}
                        onChange={async () => {
                          await toggleLinkedSkillOnSport(
                            {
                              ownerUserId: accountCtx.ownerUserId,
                              deviceId: accountCtx.deviceId,
                            },
                            sport.id,
                            sk.id,
                            !isLinked,
                          );
                        }}
                        className="h-5 w-5 accent-[var(--accent-primary)]"
                      />
                    </label>
                    {skExercises.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pl-2">
                        {skExercises.map((ex) => {
                          const exLinked = linkedExerciseSet.has(ex.id);
                          return (
                            <button
                              key={ex.id}
                              type="button"
                              onClick={async () => {
                                await toggleLinkedExerciseOnSport(
                                  {
                                    ownerUserId: accountCtx.ownerUserId,
                                    deviceId: accountCtx.deviceId,
                                  },
                                  sport.id,
                                  ex.id,
                                  !exLinked,
                                );
                              }}
                              className={`rounded-[8px] border px-2.5 py-1 font-inter text-[12px] ${
                                exLinked
                                  ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                                  : "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                              }`}
                            >
                              {ex.name}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
          <div className="flex justify-end">
            <Button onClick={() => setLinkSheetOpen(false)}>Done</Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={newSkillOpen}
        onClose={() => setNewSkillOpen(false)}
        title={`Add Skill to ${sport.name}`}
      >
        <form onSubmit={handleCreateSkill} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Skill Name *
            </label>
            <input
              type="text"
              required
              value={newSkillName}
              onChange={(e) => setNewSkillName(e.target.value)}
              placeholder="e.g. Weave Poles, Article Indication"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Description (Optional)
            </label>
            <input
              type="text"
              value={newSkillDesc}
              onChange={(e) => setNewSkillDesc(e.target.value)}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setNewSkillOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!newSkillName.trim()}>
              Add Skill
            </Button>
          </div>
        </form>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={Boolean(newExTargetSkillId)}
        onClose={() => setNewExTargetSkillId(null)}
        title="Add Exercise"
      >
        <form onSubmit={handleCreateExercise} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Exercise Name *
            </label>
            <input
              type="text"
              required
              value={newExName}
              onChange={(e) => setNewExName(e.target.value)}
              placeholder="e.g. 12-pole blind entry"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setNewExTargetSkillId(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!newExName.trim()}>
              Save Exercise
            </Button>
          </div>
        </form>
      </ResponsiveModalOrSheet>

      <TimePeriodSheet
        open={periodSheetOpen}
        onClose={() => setPeriodSheetOpen(false)}
        value={dateRange}
        onChange={setDateRange}
      />
    </Container>
  );
}
