"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { GoalMode } from "@/core/db/schema";
import { sortByOriginalDate } from "@/core/domain/counting";
import {
  formatDurationCompact,
  formatRegionalDate,
} from "@/core/domain/datetime";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { upsertGoalRecord } from "@/core/repositories/goals-repository";
import {
  archiveExercise,
  softDeleteExercisePreservingSessions,
  upsertExercise,
} from "@/core/repositories/training-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "@/features/dogs/DogPhoto";
import { ImageCropperModal } from "@/features/dogs/ImageCropperModal";
import { UpdateGoalProgressSheet } from "@/features/sessions/SessionPickers";

/**
 * Approved Individual Exercise Details (Training Tab v58 pp. 29-37 & 44-45):
 * Page order: Cover Photo > Exercise Name > Optional Description > Record Session >
 * Linked Skill ("View [Skill]") > Active Goal > Recent Sessions.
 */
export function ExerciseDetailsView({
  dogId,
  exerciseId,
}: {
  dogId: string;
  exerciseId: string;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const exercise = await db.exercises.get(exerciseId);
    if (!exercise || exercise.isDeleted) return { exercise: null };

    const [dog, skill, sessions, goals] = await Promise.all([
      db.dogs.get(dogId),
      db.skills.get(exercise.skillId),
      db.sessions
        .where("dogId")
        .equals(dogId)
        .filter((s) => !s.isDeleted && !s.isDraft && !s.isScheduled && s.category === "training")
        .toArray(),
      db.goals
        .where("dogId")
        .equals(dogId)
        .filter(
          (g) =>
            !g.isDeleted &&
            !g.isArchived &&
            g.linkedRefType === "exercise" &&
            g.linkedRefId === exerciseId,
        )
        .toArray(),
    ]);

    return {
      dog: dog && !dog.isDeleted ? dog : null,
      skill: skill && !skill.isDeleted ? skill : null,
      exercise,
      sessions,
      goals,
    };
  }, [dogId, exerciseId]);

  const [menuOpen, setMenuOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [coverCropUrl, setCoverCropUrl] = useState<string | null>(null);
  const [goalUpdateOpen, setGoalUpdateOpen] = useState(false);
  const [allGoalsOpen, setAllGoalsOpen] = useState(false);
  const [newGoalOpen, setNewGoalOpen] = useState(false);
  const [newGoalTitle, setNewGoalTitle] = useState("");
  const [newGoalMode, setNewGoalMode] = useState<GoalMode>("measurable");
  const [showAllSessions, setShowAllSessions] = useState(false);

  if (bundle === undefined) {
    return (
      <Container preset="workspace" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading exercise details…
        </p>
      </Container>
    );
  }

  if (!bundle.exercise || !bundle.dog) {
    return (
      <Container preset="workspace" className="space-y-6">
        <EmptyState
          icon="exercises"
          title="Exercise Not Found"
          description="This exercise may have been deleted."
          action={
            <Link
              href={`/dogs/${dogId}/skills` as Route}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Back to Skills &amp; Exercises
            </Link>
          }
        />
      </Container>
    );
  }

  const dog = bundle.dog;
  const skill = bundle.skill;
  const exercise = bundle.exercise;

  const linkedSessions = sortByOriginalDate(
    (bundle.sessions ?? []).filter((s) =>
      s.trainingItems.some((item) => item.exerciseId === exercise.id),
    ),
    "newest",
  );
  const visibleSessions = showAllSessions
    ? linkedSessions
    : linkedSessions.slice(0, 3);

  const activeGoals = (bundle.goals ?? [])
    .filter((g) => !g.completedAtIso)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const currentGoal = activeGoals[0] ?? null;

  const coverMediaId =
    exercise.coverMediaId ??
    skill?.coverMediaId ??
    dog.coverMediaId ??
    dog.thumbnailMediaId ??
    null;

  const handleCoverPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverCropUrl(URL.createObjectURL(file));
    e.target.value = "";
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Cover Photo Banner */}
      <div className="relative h-[200px] w-full overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--bg-section)] sm:h-[240px]">
        <DogPhoto
          mediaId={coverMediaId}
          alt={exercise.name}
          shape="wide"
          className="h-full w-full"
          iconSize={44}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/35" />

        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-4 sm:px-6 md:px-10">
          <Link
            href={
              (skill
                ? `/dogs/${dog.id}/skills/${skill.id}`
                : `/dogs/${dog.id}/skills`) as Route
            }
            aria-label="Back"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-white/15 bg-black/55 text-white backdrop-blur-sm hover:bg-black/75"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>

          <p className="font-barlow text-[15px] font-bold uppercase tracking-[0.12em] text-white/90">
            Exercise Details
          </p>

          <div className="flex items-center gap-2">
            <label
              title="Edit Exercise Photo"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[12px] border border-white/15 bg-black/55 text-white backdrop-blur-sm hover:bg-black/75"
            >
              <UlvenikIcon action="action.edit" size={17} />
              <input
                type="file"
                accept="image/*"
                aria-label="Edit exercise cover photo"
                onChange={handleCoverPick}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Exercise options"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-white/15 bg-black/55 text-white backdrop-blur-sm hover:bg-black/75"
            >
              <UlvenikIcon action="action.overflow" size={18} />
            </button>
          </div>
        </div>
      </div>

      <Container preset="workspace" className="space-y-6">
        {/* Name, Optional Description & Single Record Session CTA */}
        <div className="space-y-3">
          <h1 className="font-barlow text-[34px] font-extrabold uppercase leading-none sm:text-[40px]">
            {exercise.name}
          </h1>
          {exercise.description ? (
            <p className="max-w-[54rem] font-inter text-[14px] font-light leading-[1.65] text-[var(--text-secondary)]">
              {exercise.description}
            </p>
          ) : null}

          <Link
            href={
              `/sessions/new?category=training&dogId=${dog.id}&skillId=${exercise.skillId}&exerciseId=${exercise.id}` as Route
            }
            className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[12px] bg-[var(--accent-primary)] px-6 font-inter text-[14px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <UlvenikIcon action="action.recordSession" size={18} />
            <span>Record Session</span>
          </Link>
        </div>

        {/* Linked Skill Card (View [Skill]) */}
        {skill ? (
          <section className="space-y-2">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Linked Skill
            </h2>
            <Link
              href={`/dogs/${dog.id}/skills/${skill.id}` as Route}
              className="block"
            >
              <Card
                interactive
                padding="sm"
                className="flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]">
                    <UlvenikIcon action="module.skills" size={20} />
                  </div>
                  <div>
                    <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                      {skill.name}
                    </p>
                    <p className="font-inter text-[12px] text-[var(--accent-mint)]">
                      View {skill.name}
                    </p>
                  </div>
                </div>
                <UlvenikIcon
                  action="action.details"
                  size={16}
                  className="text-[var(--text-muted)]"
                />
              </Card>
            </Link>
          </section>
        ) : null}

        {/* Active Goal */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Active Goal
            </h2>
            {currentGoal ? (
              <button
                type="button"
                onClick={() => setGoalUpdateOpen(true)}
                className="inline-flex items-center gap-1.5 font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
              >
                <UlvenikIcon action="action.edit" size={15} />
                <span>Update Progress</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setNewGoalOpen(true)}
                className="inline-flex items-center gap-1.5 font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
              >
                <UlvenikIcon action="action.add" size={15} />
                <span>Create Goal</span>
              </button>
            )}
          </div>

          {currentGoal ? (
            <Card className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-inter text-[15px] font-semibold">
                    {currentGoal.title}
                  </p>
                  {currentGoal.mode === "measurable" ? (
                    <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                      Target: {currentGoal.targetValue ?? 100}
                      {currentGoal.unit ?? "%"} · Progress:{" "}
                      {currentGoal.currentValue}%
                    </p>
                  ) : (
                    <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                      Milestone-based goal
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setNewGoalOpen(true)}
                  className="font-inter text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  + Add Goal
                </button>
              </div>
              {currentGoal.mode === "measurable" ? (
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, currentGoal.currentValue))}%`,
                    }}
                    className="h-full rounded-full bg-[var(--accent-primary)] transition-all"
                  />
                </div>
              ) : null}
              {activeGoals.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setAllGoalsOpen(true)}
                  className="inline-flex items-center gap-1 font-inter text-[12px] font-medium text-[var(--accent-mint)] hover:underline"
                >
                  <span>View All Goals</span>
                  <UlvenikIcon action="action.details" size={13} />
                </button>
              ) : null}
            </Card>
          ) : (
            <EmptyState
              icon="goals"
              title="No Active Goal"
              description="Optionally create a measurable or milestone goal linked to this exercise."
            />
          )}
        </section>

        {/* Recent Sessions (Only display Success Rate where handler recorded it!) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Recent Sessions
            </h2>
            {linkedSessions.length > 3 && !showAllSessions ? (
              <button
                type="button"
                onClick={() => setShowAllSessions(true)}
                className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
              >
                View All Sessions
              </button>
            ) : null}
          </div>

          {linkedSessions.length === 0 ? (
            <EmptyState
              icon="history"
              title="No Sessions Recorded Yet"
              description="Sessions including this exercise will appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {visibleSessions.map((s) => {
                const matchItem = s.trainingItems.find(
                  (i) => i.exerciseId === exercise.id,
                );
                return (
                  <Link
                    key={s.id}
                    href={`/sessions/${s.id}` as Route}
                    className="block"
                  >
                    <Card
                      interactive
                      padding="sm"
                      className="flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-inter text-[14px] font-semibold">
                          {s.title}
                        </p>
                        <p className="mt-0.5 truncate font-inter text-[12px] text-[var(--text-muted)]">
                          {formatRegionalDate(s.originalDate, "DD/MM/YYYY", "UTC")}
                          {s.durationSeconds > 0
                            ? ` · ${formatDurationCompact(s.durationSeconds)}`
                            : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {typeof matchItem?.successRatePercent === "number" ? (
                          <span className="rounded-full bg-[var(--accent-primary)]/18 px-2.5 py-0.5 font-inter text-[12px] font-medium text-[var(--accent-mint)]">
                            {matchItem.successRatePercent}% success
                          </span>
                        ) : null}
                        <UlvenikIcon
                          action="action.details"
                          size={16}
                          className="text-[var(--text-muted)]"
                        />
                      </div>
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </Container>

      {/* Overflow Menu */}
      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Exercise Options"
      >
        <div className="space-y-2.5">
          <Link
            href={`/dogs/${dog.id}/exercises/${exercise.id}/edit` as Route}
            onClick={() => setMenuOpen(false)}
            className="flex min-h-[46px] items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.edit" size={18} />
            <span>Edit Exercise</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setArchiveConfirmOpen(true);
            }}
            className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="module.history" size={18} />
            <span>Archive Exercise</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setDeleteConfirmOpen(true);
            }}
            className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] bg-[var(--danger-fill)] px-4 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
          >
            Delete Exercise
          </button>
        </div>
      </ResponsiveModalOrSheet>

      {/* Archive Exercise Confirmation (Exact v58 p. 44 copy) */}
      <ResponsiveModalOrSheet
        open={archiveConfirmOpen}
        onClose={() => setArchiveConfirmOpen(false)}
        title="Archive Exercise?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            This exercise will be removed from your active exercises. Your training history will be preserved, and you can restore it at any time.
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setArchiveConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                await archiveExercise(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  exercise.id,
                  true,
                );
                setArchiveConfirmOpen(false);
                router.push(
                  (skill
                    ? `/dogs/${dog.id}/skills/${skill.id}`
                    : `/dogs/${dog.id}/skills`) as Route,
                );
              }}
            >
              Archive Exercise
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      {/* Delete Exercise Confirmation (Exact v58 p. 45 copy) */}
      <ResponsiveModalOrSheet
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Delete Exercise?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            This exercise will be permanently deleted. Your previous training sessions and their records will remain intact.
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setDeleteConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await softDeleteExercisePreservingSessions(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  exercise.id,
                );
                setDeleteConfirmOpen(false);
                router.push(
                  (skill
                    ? `/dogs/${dog.id}/skills/${skill.id}`
                    : `/dogs/${dog.id}/skills`) as Route,
                );
              }}
            >
              Delete Exercise
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      <UpdateGoalProgressSheet
        key={currentGoal ? `${currentGoal.id}-${currentGoal.updatedAt}` : "none"}
        open={goalUpdateOpen}
        onClose={() => setGoalUpdateOpen(false)}
        goal={currentGoal}
        accountCtx={accountCtx}
      />

      <ResponsiveModalOrSheet
        open={newGoalOpen}
        onClose={() => setNewGoalOpen(false)}
        title="Create Goal"
      >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newGoalTitle.trim()) return;
              await upsertGoalRecord(
              {
                ownerUserId: accountCtx.ownerUserId,
                deviceId: accountCtx.deviceId,
              },
              {
                dogId: dog.id,
                title: newGoalTitle,
                mode: newGoalMode,
                targetValue: newGoalMode === "measurable" ? 100 : null,
                currentValue: 0,
                milestones:
                  newGoalMode === "milestone"
                    ? [{ id: "m1", title: newGoalTitle.trim(), completed: false }]
                    : undefined,
                linkedRefType: "exercise",
                linkedRefId: exercise.id,
              },
            );
            setNewGoalTitle("");
            setNewGoalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="ex-goal-title"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Goal Name
            </label>
            <input
              id="ex-goal-title"
              type="text"
              required
              value={newGoalTitle}
              onChange={(e) => setNewGoalTitle(e.target.value)}
              placeholder={`e.g. Clean ${exercise.name}`}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                { id: "measurable", label: "Measurable (%)" },
                { id: "milestone", label: "Milestone-Based" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setNewGoalMode(opt.id)}
                className={`min-h-[42px] rounded-[10px] border font-inter text-[13px] font-medium ${
                  newGoalMode === opt.id
                    ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <Button type="submit" variant="primary" actionIcon="action.save" fullWidth>
            Save Goal
          </Button>
        </form>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={allGoalsOpen}
        onClose={() => setAllGoalsOpen(false)}
        title={`${exercise.name} Goals`}
      >
        <div className="space-y-2.5">
          {activeGoals.map((g) => (
            <div
              key={g.id}
              className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3"
            >
              <p className="font-inter text-[14px] font-semibold">{g.title}</p>
              <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                {g.mode === "milestone"
                  ? "Milestone-based goal"
                  : `${g.currentValue}% / ${g.targetValue ?? 100}%`}
              </p>
            </div>
          ))}
        </div>
      </ResponsiveModalOrSheet>

      {coverCropUrl ? (
        <ImageCropperModal
          open
          onClose={() => {
            URL.revokeObjectURL(coverCropUrl);
            setCoverCropUrl(null);
          }}
          imageSrc={coverCropUrl}
          aspectMode="wide"
          onSaveCrop={async (blob) => {
            await upsertExercise(
              {
                ownerUserId: accountCtx.ownerUserId,
                deviceId: accountCtx.deviceId,
              },
              {
                id: exercise.id,
                dogId: exercise.dogId,
                skillId: exercise.skillId,
                name: exercise.name,
                description: exercise.description,
                coverBlob: blob,
              },
            );
          }}
        />
      ) : null}
    </div>
  );
}
