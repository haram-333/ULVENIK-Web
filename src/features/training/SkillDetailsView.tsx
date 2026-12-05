"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { GoalMode, GoalRecord, MediaItemRecord, SessionRecord } from "@/core/db/schema";
import { sortByOriginalDate } from "@/core/domain/counting";
import {
  formatDurationCompact,
  formatRegionalDate,
} from "@/core/domain/datetime";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { upsertGoalRecord } from "@/core/repositories/goals-repository";
import { updateSessionRating } from "@/core/repositories/session-repository";
import {
  archiveSkillWithExercises,
  softDeleteSkillPreservingSessions,
  upsertSkill,
} from "@/core/repositories/training-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "@/features/dogs/DogPhoto";
import { ImageCropperModal } from "@/features/dogs/ImageCropperModal";
import { MediaLightboxModal } from "@/features/sessions/SessionDetailsView";
import {
  SessionRatingSheet,
  UpdateGoalProgressSheet,
  formatSessionRatingLabel,
} from "@/features/sessions/SessionPickers";

export function SkillDetailsView({
  dogId,
  skillId,
}: {
  dogId: string;
  skillId: string;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, skill, exercises, sessions, goals, mediaItems] = await Promise.all([
      db.dogs.get(dogId),
      db.skills.get(skillId),
      db.exercises
        .where("skillId")
        .equals(skillId)
        .filter((e) => !e.isDeleted && !e.isArchived)
        .toArray(),
      db.sessions
        .where("dogId")
        .equals(dogId)
        .filter((s) => !s.isDeleted && !s.isDraft && !s.isScheduled && s.category === "training")
        .toArray(),
      db.goals
        .where("dogId")
        .equals(dogId)
        .filter((g) => !g.isDeleted && !g.isArchived)
        .toArray(),
      db.mediaItems.where("dogId").equals(dogId).filter((m) => !m.isDeleted).toArray(),
    ]);

    return { dog, skill, exercises, sessions, goals, mediaItems };
  }, [dogId, skillId]);

  const [menuOpen, setMenuOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [ratingTarget, setRatingTarget] = useState<SessionRecord | null>(null);
  const [goalUpdateTarget, setGoalUpdateTarget] = useState<GoalRecord | null>(null);
  const [allGoalsOpen, setAllGoalsOpen] = useState(false);
  const [newGoalOpen, setNewGoalOpen] = useState(false);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [previewMedia, setPreviewMedia] = useState<MediaItemRecord | null>(null);
  const [showFullHistory, setShowFullHistory] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");

  // New Goal creation modal fields
  const [goalTitle, setGoalTitle] = useState("");
  const [goalMode, setGoalMode] = useState<GoalMode>("measurable");
  const [goalTarget, setGoalTarget] = useState("95");
  const [goalMilestoneText, setGoalMilestoneText] = useState("");

  if (bundle === undefined) {
    return (
      <Container preset="workspace" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading skill…
        </p>
      </Container>
    );
  }

  const dog = bundle.dog && !bundle.dog.isDeleted ? bundle.dog : null;
  const skill = bundle.skill && !bundle.skill.isDeleted ? bundle.skill : null;
  if (!dog || !skill) {
    return (
      <Container preset="workspace" className="space-y-6">
        <EmptyState
          icon="skills"
          title="Skill Not Found"
          description="This skill may have been archived or deleted."
          action={
            <Link
              href={`/dogs/${dogId}/skills` as Route}
              className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Back to Skills
            </Link>
          }
        />
      </Container>
    );
  }

  const exercises = [...bundle.exercises].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const exerciseIds = new Set(exercises.map((e) => e.id));

  const skillSessions = sortByOriginalDate(
    bundle.sessions.filter((s) =>
      s.trainingItems.some(
        (item) =>
          item.skillId === skill.id ||
          (item.exerciseId ? exerciseIds.has(item.exerciseId) : false),
      ),
    ),
    "newest",
  );
  const recentThree = skillSessions.slice(0, 3);

  // Media automatically associated from skill sessions
  const sessionMediaIds = new Set(skillSessions.flatMap((s) => s.mediaIds));
  const skillMedia = bundle.mediaItems.filter((m) => sessionMediaIds.has(m.id));

  // Linked active goals (most recently updated shown in Current Goal card)
  const linkedActiveGoals = bundle.goals
    .filter(
      (g) =>
        !g.completedAtIso &&
        g.linkedRefType === "skill" &&
        g.linkedRefId === skill.id,
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const currentGoal = linkedActiveGoals[0] ?? null;

  // Skill History combining training sessions and goal events
  const historyEvents = [
    ...skillSessions.map((s) => ({
      id: `s-${s.id}`,
      href: `/sessions/${s.id}` as Route,
      title: s.title,
      subtitle: `${formatRegionalDate(s.originalDate, "DD/MM/YYYY", "UTC")}${
        s.durationSeconds > 0 ? ` · ${formatDurationCompact(s.durationSeconds)}` : ""
      }`,
      sortDate: s.originalDate,
    })),
    ...bundle.goals
      .filter((g) => g.linkedRefType === "skill" && g.linkedRefId === skill.id)
      .map((g) => ({
        id: `g-${g.id}`,
        href: `/goals/${g.id}` as Route,
        title: `Goal: ${g.title}`,
        subtitle:
          g.mode === "milestone"
            ? "Milestone goal"
            : `Progress: ${g.currentValue}%`,
        sortDate: g.updatedAt,
      })),
  ].sort((a, b) => b.sortDate.localeCompare(a.sortDate));

  const visibleHistory = showFullHistory
    ? historyEvents
    : historyEvents.slice(0, 5);

  const coverMediaId =
    skill.coverMediaId ?? dog.coverMediaId ?? dog.thumbnailMediaId ?? null;

  const handleCoverPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCropSrc(URL.createObjectURL(file));
    e.target.value = "";
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Cover Banner (v58 p. 15) */}
      <div className="relative h-[200px] w-full overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--bg-section)] sm:h-[235px]">
        <DogPhoto
          mediaId={coverMediaId}
          alt={skill.name}
          shape="wide"
          className="h-full w-full"
          iconSize={42}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/35" />

        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-4 sm:px-6 md:px-10">
          <Link
            href={`/dogs/${dog.id}/skills` as Route}
            aria-label="Back to Skills"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-white/15 bg-black/55 text-white backdrop-blur-sm hover:bg-black/75"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>

          <div className="flex items-center gap-2">
            <label
              title="Edit Skill Cover Photo"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[12px] border border-white/15 bg-black/55 text-white backdrop-blur-sm hover:bg-black/75"
            >
              <UlvenikIcon action="action.edit" size={17} />
              <input
                type="file"
                accept="image/*"
                aria-label="Edit skill cover photograph"
                onChange={handleCoverPick}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Skill options"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-white/15 bg-black/55 text-white backdrop-blur-sm hover:bg-black/75"
            >
              <UlvenikIcon action="action.overflow" size={18} />
            </button>
          </div>
        </div>
      </div>

      <Container preset="workspace" className="space-y-7">
        {/* Skill Title + Description (Zero classification tags per v58 p. 7) + Two Actions (p. 51) */}
        <div className="space-y-4">
          <div>
            <h1 className="font-barlow text-[34px] font-extrabold uppercase leading-none sm:text-[40px]">
              {skill.name}
            </h1>
            {skill.description ? (
              <p className="mt-2 max-w-[54rem] font-inter text-[14px] font-light leading-[1.65] text-[var(--text-secondary)]">
                {skill.description}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link
              href={`/sessions/new?category=training&dogId=${dog.id}&skillId=${skill.id}` as Route}
              className="flex min-h-[46px] items-center justify-center gap-2.5 rounded-[12px] bg-[var(--accent-primary)] px-6 font-inter text-[14px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
            >
              <UlvenikIcon action="action.recordSession" size={18} />
              <span>Record Session</span>
            </Link>

            <Link
              href={`/dogs/${dog.id}/skills/${skill.id}/exercises/new` as Route}
              className="flex min-h-[46px] items-center justify-center gap-2.5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-6 font-inter text-[14px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.add" size={18} />
              <span>Add Exercise</span>
            </Link>
          </div>
        </div>

        {/* Exercises List (v58 p. 28) */}
        <section className="space-y-3">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Exercises
          </h2>
          {exercises.length === 0 ? (
            <EmptyState
              icon="exercises"
              title="No Exercises Yet"
              description="Add exercises beneath this skill to track drills individually."
            />
          ) : (
            <div className="space-y-2">
              {exercises.map((ex) => {
                const latestExSession = skillSessions.find((s) =>
                  s.trainingItems.some((item) => item.exerciseId === ex.id),
                );
                return (
                  <Link
                    key={ex.id}
                    href={`/dogs/${dog.id}/exercises/${ex.id}` as Route}
                    className="block"
                  >
                    <Card
                      interactive
                      padding="sm"
                      className="flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-inter text-[14px] font-semibold">
                          {ex.name}
                        </p>
                        {latestExSession ? (
                          <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                            Last trained{" "}
                            {formatRegionalDate(
                              latestExSession.originalDate,
                              "DD/MM/YYYY",
                              "UTC",
                            )}
                          </p>
                        ) : null}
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

        {/* Current Goal (v58 pp. 24-27) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Current Goal
            </h2>

            {currentGoal ? (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setGoalUpdateTarget(currentGoal)}
                  className="inline-flex items-center gap-1.5 font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
                >
                  <UlvenikIcon action="action.edit" size={14} />
                  <span>Update Progress</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewGoalOpen(true)}
                  className="inline-flex items-center gap-1 font-inter text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <span>+ Add Goal</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setNewGoalOpen(true)}
                className="inline-flex items-center gap-1 font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
              >
                <UlvenikIcon action="action.add" size={14} />
                <span>Add Goal</span>
              </button>
            )}
          </div>

          {currentGoal ? (
            <div className="space-y-2">
              <Card padding="md" className="space-y-2">
                <p className="font-inter text-[15px] font-semibold">
                  {currentGoal.title}
                </p>
                {currentGoal.mode === "milestone" ? (
                  <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                    {currentGoal.milestones?.filter((m) => m.completed).length ??
                      0}{" "}
                    / {currentGoal.milestones?.length ?? 0} milestones reached
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex justify-between font-inter text-[12px] text-[var(--text-secondary)]">
                      <span>
                        Target: {currentGoal.targetValue ?? 100}
                        {currentGoal.unit ?? "%"}
                      </span>
                      <span>Progress: {currentGoal.currentValue}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                      <div
                        style={{
                          width: `${Math.min(100, Math.max(0, currentGoal.currentValue))}%`,
                        }}
                        className="h-full rounded-full bg-[var(--accent-primary)]"
                      />
                    </div>
                  </div>
                )}
              </Card>

              {linkedActiveGoals.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setAllGoalsOpen(true)}
                  className="inline-flex items-center gap-1 font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
                >
                  <span>View All Goals</span>
                  <UlvenikIcon action="action.details" size={14} />
                </button>
              ) : null}
            </div>
          ) : (
            <EmptyState
              icon="goals"
              title="No Active Goal"
              description="Goals for this skill are controlled manually and stay synced with Goals."
            />
          )}
        </section>

        {/* Recent Sessions (Up to 3 newest w/ separate Rating Badge tap target) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Recent Sessions
            </h2>
            {skillSessions.length > 3 ? (
              <Link
                href={`/dogs/${dog.id}/training-history` as Route}
                className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
              >
                View All Sessions
              </Link>
            ) : null}
          </div>

          {recentThree.length === 0 ? (
            <EmptyState
              icon="history"
              title="No Sessions Recorded Yet"
              description="Recorded training sessions linked to this skill will appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {recentThree.map((s) => (
                <Card
                  key={s.id}
                  interactive
                  padding="sm"
                  className="flex items-center justify-between gap-3"
                >
                  <Link
                    href={`/sessions/${s.id}` as Route}
                    className="min-w-0 flex-1"
                  >
                    <p className="truncate font-inter text-[14px] font-semibold">
                      {s.title}
                    </p>
                    <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                      {formatRegionalDate(s.originalDate, "DD/MM/YYYY", "UTC")}
                      {s.durationSeconds > 0
                        ? ` · ${formatDurationCompact(s.durationSeconds)}`
                        : ""}
                    </p>
                  </Link>

                  <div className="flex shrink-0 items-center gap-2">
                    {s.rating ? (
                      <button
                        type="button"
                        onClick={() => setRatingTarget(s)}
                        className="rounded-full border border-[var(--accent-mint)]/50 bg-[var(--accent-primary)]/20 px-2.5 py-0.5 font-inter text-[11px] font-medium text-[var(--accent-mint)]"
                      >
                        {formatSessionRatingLabel(s.rating)}
                      </button>
                    ) : null}
                    <Link
                      href={`/sessions/${s.id}` as Route}
                      aria-label={`Open ${s.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center text-[var(--text-muted)]"
                    >
                      <UlvenikIcon action="action.details" size={16} />
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* Media Gallery */}
        {skillMedia.length > 0 ? (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
                Media Gallery
              </h2>
              <button
                type="button"
                onClick={() => setMediaModalOpen(true)}
                className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
              >
                View All
              </button>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {skillMedia.slice(0, 10).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPreviewMedia(m)}
                  className="relative h-24 w-24 shrink-0 overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] hover:border-[var(--accent-moss)]"
                >
                  <DogPhoto
                    mediaId={m.kind === "photo" ? m.id : null}
                    alt={m.title ?? m.fileName}
                    className="h-full w-full"
                    iconSize={20}
                  />
                  {m.kind === "video" ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
                      <UlvenikIcon action="action.play" size={20} />
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {/* Skill Notes (Distinct from Session Notes per v58 p. 49) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Notes
            </h2>
            {!editingNotes ? (
              <button
                type="button"
                onClick={() => {
                  setNotesDraft(skill.notes ?? "");
                  setEditingNotes(true);
                }}
                className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
              >
                {skill.notes ? "Edit Notes" : "Add Notes"}
              </button>
            ) : null}
          </div>

          <Card padding="md">
            {editingNotes ? (
              <div className="space-y-3">
                <textarea
                  rows={4}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Add training cues, observations or reminders..."
                  className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[15px] text-[var(--text-primary)] md:text-[14px]"
                />
                <div className="flex justify-end gap-2.5">
                  <Button
                    variant="secondary"
                    onClick={() => setEditingNotes(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    actionIcon="action.save"
                    onClick={async () => {
                      await upsertSkill(
                        {
                          ownerUserId: accountCtx.ownerUserId,
                          deviceId: accountCtx.deviceId,
                        },
                        {
                          id: skill.id,
                          dogId: dog.id,
                          name: skill.name,
                          description: skill.description,
                          notes: notesDraft,
                        },
                      );
                      setEditingNotes(false);
                    }}
                  >
                    Save Notes
                  </Button>
                </div>
              </div>
            ) : (
              <p className="whitespace-pre-wrap font-inter text-[13px] leading-[1.65] text-[var(--text-secondary)]">
                {skill.notes ||
                  "No skill cues or notes added yet. Tap Add Notes to record ongoing training reminders."}
              </p>
            )}
          </Card>
        </section>

        {/* Skill History Vertical Spine (v58 p. 50) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Skill History
            </h2>
            {historyEvents.length > 5 ? (
              <button
                type="button"
                onClick={() => setShowFullHistory((p) => !p)}
                className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
              >
                {showFullHistory ? "Show Recent 5" : "View Full History"}
              </button>
            ) : null}
          </div>

          {visibleHistory.length === 0 ? (
            <EmptyState
              icon="history"
              title="No Skill History Yet"
              description="Training sessions and goal progress updates for this skill will appear chronologically here."
            />
          ) : (
            <Card padding="md">
              <div className="space-y-4 border-s-2 border-[var(--accent-primary)]/50 ps-4">
                {visibleHistory.map((ev) => (
                  <Link key={ev.id} href={ev.href} className="block group">
                    <p className="font-inter text-[14px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-mint)]">
                      {ev.title}
                    </p>
                    <p className="font-inter text-[12px] text-[var(--text-muted)]">
                      {ev.subtitle}
                    </p>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </section>
      </Container>

      {/* Overflow Menu: Edit Skill | Archive Skill | Delete Skill (v58 p. 51) */}
      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={`${skill.name} Options`}
      >
        <div className="space-y-2.5">
          <Link
            href={`/dogs/${dog.id}/skills/${skill.id}/edit` as Route}
            onClick={() => setMenuOpen(false)}
            className="flex min-h-[46px] items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.edit" size={18} />
            <span>Edit Skill</span>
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
            <span>Archive Skill</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setDeleteConfirmOpen(true);
            }}
            className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] bg-[var(--danger-fill)] px-4 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
          >
            Delete Skill
          </button>
        </div>
      </ResponsiveModalOrSheet>

      {/* Archive Skill Confirmation (Exact v58 p. 52 copy) */}
      <ResponsiveModalOrSheet
        open={archiveConfirmOpen}
        onClose={() => setArchiveConfirmOpen(false)}
        title="Archive Skill?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            This skill will be removed from your active skills, along with its linked exercises. Your training history will be preserved, and you can restore the skill at any time.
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
                await archiveSkillWithExercises(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  skill.id,
                  true,
                );
                setArchiveConfirmOpen(false);
                router.push(`/dogs/${dog.id}/skills` as Route);
              }}
            >
              Archive Skill
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      {/* Delete Skill Confirmation (Exact v58 p. 53 copy) */}
      <ResponsiveModalOrSheet
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Delete Skill?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            This skill and its linked exercises will be permanently deleted. Your previous training sessions and their records will remain intact.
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
                await softDeleteSkillPreservingSessions(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  skill.id,
                );
                setDeleteConfirmOpen(false);
                router.push(`/dogs/${dog.id}/skills` as Route);
              }}
            >
              Delete Skill
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      {cropSrc ? (
        <ImageCropperModal
          open
          onClose={() => {
            URL.revokeObjectURL(cropSrc);
            setCropSrc(null);
          }}
          imageSrc={cropSrc}
          aspectMode="wide"
          title="Adjust Skill Cover"
          onSaveCrop={async (blob) => {
            await upsertSkill(
              {
                ownerUserId: accountCtx.ownerUserId,
                deviceId: accountCtx.deviceId,
              },
              {
                id: skill.id,
                dogId: dog.id,
                name: skill.name,
                description: skill.description,
                coverBlob: blob,
              },
            );
          }}
        />
      ) : null}

      <SessionRatingSheet
        open={Boolean(ratingTarget)}
        onClose={() => setRatingTarget(null)}
        selected={ratingTarget?.rating}
        onSelect={async (next) => {
          if (!ratingTarget) return;
          await updateSessionRating(
            {
              ownerUserId: accountCtx.ownerUserId,
              deviceId: accountCtx.deviceId,
            },
            ratingTarget.id,
            next,
          );
        }}
      />

      {goalUpdateTarget ? (
        <UpdateGoalProgressSheet
          key={`${goalUpdateTarget.id}-${goalUpdateTarget.updatedAt}`}
          open
          onClose={() => setGoalUpdateTarget(null)}
          goal={goalUpdateTarget}
          accountCtx={accountCtx}
        />
      ) : null}

      {/* Scoped Linked Goals Sheet (v58 p. 27) */}
      <ResponsiveModalOrSheet
        open={allGoalsOpen}
        onClose={() => setAllGoalsOpen(false)}
        title={`${skill.name} Goals`}
      >
        <div className="space-y-3">
          {linkedActiveGoals.map((g) => (
            <div
              key={g.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3"
            >
              <div>
                <p className="font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                  {g.title}
                </p>
                <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                  {g.mode === "milestone"
                    ? `${g.milestones?.filter((m) => m.completed).length ?? 0} / ${g.milestones?.length ?? 0} milestones reached`
                    : `Target: ${g.targetValue ?? 100}${g.unit ?? "%"} · Progress: ${g.currentValue}%`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAllGoalsOpen(false);
                  setGoalUpdateTarget(g);
                }}
                className="inline-flex items-center gap-1.5 font-inter text-[12px] font-medium text-[var(--accent-mint)] hover:underline"
              >
                <UlvenikIcon action="action.edit" size={13} />
                <span>Update Progress</span>
              </button>
            </div>
          ))}
        </div>
      </ResponsiveModalOrSheet>

      {/* Create Goal Linked to Skill */}
      <ResponsiveModalOrSheet
        open={newGoalOpen}
        onClose={() => setNewGoalOpen(false)}
        title="Add Goal"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Goal Title
            </label>
            <input
              type="text"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder={`e.g. Reliable ${skill.name}`}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[15px] text-[var(--text-primary)] md:text-[14px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setGoalMode("measurable")}
              className={`min-h-[40px] rounded-[10px] border font-inter text-[13px] font-medium ${
                goalMode === "measurable"
                  ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
              }`}
            >
              Measurable (%)
            </button>
            <button
              type="button"
              onClick={() => setGoalMode("milestone")}
              className={`min-h-[40px] rounded-[10px] border font-inter text-[13px] font-medium ${
                goalMode === "milestone"
                  ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
              }`}
            >
              Milestone-Based
            </button>
          </div>

          {goalMode === "measurable" ? (
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
                Numerical Target (%)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
                First Milestone
              </label>
              <input
                type="text"
                value={goalMilestoneText}
                onChange={(e) => setGoalMilestoneText(e.target.value)}
                placeholder="e.g. Complete calmly around distractions"
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
              />
            </div>
          )}

          <Button
            variant="primary"
            actionIcon="action.save"
            fullWidth
            disabled={!goalTitle.trim()}
            onClick={async () => {
              await upsertGoalRecord(
                {
                  ownerUserId: accountCtx.ownerUserId,
                  deviceId: accountCtx.deviceId,
                },
                {
                  dogId: dog.id,
                  title: goalTitle,
                  mode: goalMode,
                  targetValue: goalMode === "measurable" ? Number(goalTarget) || 100 : null,
                  currentValue: 0,
                  milestones:
                    goalMode === "milestone" && goalMilestoneText.trim()
                      ? [{ id: "m-1", title: goalMilestoneText.trim(), completed: false }]
                      : [],
                  linkedRefType: "skill",
                  linkedRefId: skill.id,
                },
              );
              setGoalTitle("");
              setGoalMilestoneText("");
              setNewGoalOpen(false);
            }}
          >
            Save Goal
          </Button>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={mediaModalOpen}
        onClose={() => setMediaModalOpen(false)}
        title={`${skill.name} Media`}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {skillMedia.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMediaModalOpen(false);
                setPreviewMedia(m);
              }}
              className="overflow-hidden rounded-[12px] border border-[var(--border-hairline)] text-left hover:border-[var(--accent-moss)]"
            >
              <DogPhoto
                mediaId={m.kind === "photo" ? m.id : null}
                alt={m.title ?? m.fileName}
                className="h-28 w-full"
                iconSize={22}
              />
              <p className="truncate px-2.5 py-1.5 font-inter text-[11px]">
                {m.title || m.fileName}
              </p>
            </button>
          ))}
        </div>
      </ResponsiveModalOrSheet>

      <MediaLightboxModal
        media={previewMedia}
        onClose={() => setPreviewMedia(null)}
      />
    </div>
  );
}
