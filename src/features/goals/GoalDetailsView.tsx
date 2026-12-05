"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { GoalLinkedRecordRef } from "@/core/db/schema";
import { formatRegionalDate } from "@/core/domain/datetime";
import {
  evaluateGoalLiveProgress,
  formatGoalCategoryLabel,
  normalizeGoalLinkedRefs,
  resolveGoalStatus,
} from "@/core/domain/goals";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveGoalRecord,
  markGoalCompleted,
  reopenGoal,
  setGoalPaused,
  softDeleteGoalRecord,
  updateGoalNotes,
} from "@/core/repositories/goals-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { UpdateGoalProgressSheet } from "@/features/sessions/SessionPickers";

function resolveLinkedRefHref(dogId: string, ref: GoalLinkedRecordRef): string {
  if (ref.refType === "skill") return `/dogs/${dogId}/skills/${ref.refId}`;
  if (ref.refType === "exercise") return `/dogs/${dogId}/exercises/${ref.refId}`;
  if (ref.refType === "sc_activity") return `/dogs/${dogId}/sc/activities/${ref.refId}`;
  if (ref.refType === "health_record" || ref.refType === "health") {
    return `/dogs/${dogId}/health/records/${ref.refId}`;
  }
  return `/dogs/${dogId}`;
}

export function GoalDetailsView({ goalId }: { goalId: string }) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const dateFmt = accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY";
  const tzIana = accountCtx.account?.regional.timeZoneIana ?? "UTC";

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const goal = await db.goals.get(goalId);
    if (!goal || goal.isDeleted) return { goal: null };

    const [dog, sessions, healthRecords, mediaItems] = await Promise.all([
      db.dogs.get(goal.dogId),
      db.sessions.where("dogId").equals(goal.dogId).filter((s) => !s.isDeleted).toArray(),
      db.healthRecords.where("dogId").equals(goal.dogId).filter((h) => !h.isDeleted).toArray(),
      db.mediaItems.where("dogId").equals(goal.dogId).filter((m) => !m.isDeleted).toArray(),
    ]);
    return {
      goal,
      dog,
      sessions,
      healthRecords,
      mediaItems,
      nowIso: new Date().toISOString(),
    };
  }, [goalId]);

  const [menuOpen, setMenuOpen] = useState(false);
  const [updateOpen, setUpdateOpen] = useState(false);
  const [completeConfirmOpen, setCompleteConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [linkedModalOpen, setLinkedModalOpen] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");

  if (bundle === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading goal…
        </p>
      </Container>
    );
  }

  if (!bundle.goal) {
    return (
      <Container preset="settings" className="space-y-6">
        <EmptyState
          icon="goals"
          title="Goal Not Found"
          description="This goal may have been deleted."
          action={
            <Link
              href="/goals"
              className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Back to Goals
            </Link>
          }
        />
      </Container>
    );
  }

  const goal = bundle.goal;
  const dog = bundle.dog;
  const now = new Date(bundle.nowIso);
  const status = resolveGoalStatus(goal, now);
  const progress = evaluateGoalLiveProgress({
    goal,
    sessions: bundle.sessions,
    healthRecords: bundle.healthRecords,
    mediaItems: bundle.mediaItems,
  });
  const linkedRefs = normalizeGoalLinkedRefs(goal);

  const autoCompletedByTarget =
    progress.isAutomatic &&
    progress.targetCount !== null &&
    progress.currentCount >= progress.targetCount;

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/goals?dogId=${goal.dogId}` as Route}
          aria-label="Back to Goals"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>

        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Goal options"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.overflow" size={18} />
        </button>
      </div>

      {/* Goal Header Card */}
      <div className="space-y-2">
        <p className="font-barlow text-[13px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-mint)]">
          {dog?.name ?? "Dog"} · {formatGoalCategoryLabel(goal)} ·{" "}
          {progress.isAutomatic ? "Automatic" : "Manual"}
          {goal.priority ? ` · ${goal.priority} Priority` : ""}
        </p>
        <h1 className="font-barlow text-[32px] font-extrabold uppercase leading-none sm:text-[38px]">
          {goal.title}
        </h1>
        <p className="font-inter text-[13px] capitalize text-[var(--text-secondary)]">
          Status: {autoCompletedByTarget ? "completed" : status}
        </p>
      </div>

      {/* Progress Card */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Progress
          </h2>

          {progress.isAutomatic ? (
            <button
              type="button"
              onClick={() => setLinkedModalOpen(true)}
              className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
            >
              View Linked Sessions ({progress.qualifyingItems.length})
            </button>
          ) : !progress.isOpenEndedWithoutProgressBar ? (
            <button
              type="button"
              onClick={() => setUpdateOpen(true)}
              className="inline-flex items-center gap-1.5 font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
            >
              <UlvenikIcon action="action.edit" size={14} />
              <span>Update Progress</span>
            </button>
          ) : null}
        </div>

        {autoCompletedByTarget || goal.completedAtIso ? (
          <div className="ulv-scale-confirm rounded-[12px] border border-[var(--accent-mint)]/50 bg-[var(--accent-primary)]/15 p-3.5">
            <p className="font-inter text-[14px] font-semibold text-[var(--accent-mint)]">
              Goal Completed!
            </p>
            <p className="mt-0.5 font-inter text-[12px] text-[var(--text-secondary)]">
              Congratulations! You&apos;ve completed this goal.
            </p>
          </div>
        ) : null}

        {progress.isOpenEndedWithoutProgressBar ? (
          <div className="space-y-3">
            <p className="font-inter text-[13px] text-[var(--text-secondary)]">
              Manual objective — update status or add milestones when you choose.
            </p>
            {status !== "completed" ? (
              <Button
                variant="primary"
                actionIcon="action.completed"
                onClick={() => setCompleteConfirmOpen(true)}
              >
                Mark as Completed
              </Button>
            ) : null}
          </div>
        ) : progress.targetCount !== null ? (
          <div className="space-y-2">
            <div className="flex justify-between font-inter text-[14px] font-medium">
              <span>
                {progress.currentCount} / {progress.targetCount}{" "}
                {progress.unitLabel}
              </span>
              <span className="text-[var(--accent-mint)]">
                {progress.percent ?? 0}%
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
              <div
                style={{ width: `${progress.percent ?? 0}%` }}
                className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300 ease-out"
              />
            </div>
          </div>
        ) : null}
      </Card>

      {/* Goal Information */}
      <Card padding="md" className="space-y-3">
        <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
          Goal Information
        </h2>
        {goal.description ? (
          <p className="font-inter text-[14px] text-[var(--text-secondary)]">
            {goal.description}
          </p>
        ) : null}
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
              Date Created
            </dt>
            <dd className="font-inter text-[13px]">
              {formatRegionalDate(goal.createdAt, dateFmt, tzIana)}
            </dd>
          </div>
          <div>
            <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
              Due Date
            </dt>
            <dd className="font-inter text-[13px]">
              {goal.dueDateIso
                ? formatRegionalDate(goal.dueDateIso, dateFmt, tzIana)
                : "No Due Date"}
            </dd>
          </div>
        </dl>
      </Card>

      {/* Related Records */}
      {linkedRefs.length > 0 ? (
        <Card padding="md" className="space-y-2.5">
          <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
            Related Records
          </h2>
          <div className="space-y-2">
            {linkedRefs.map((ref) => (
              <Link
                key={ref.refId}
                href={resolveLinkedRefHref(goal.dogId, ref) as Route}
                className="flex items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2.5 hover:border-[var(--accent-moss)]"
              >
                <span className="font-inter text-[14px] font-medium">
                  {ref.labelSnapshot ?? `${ref.refType}`}
                </span>
                <UlvenikIcon action="action.details" size={16} />
              </Link>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Notes */}
      <Card padding="md" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
            Notes
          </h2>
          {!editingNotes ? (
            <button
              type="button"
              onClick={() => {
                setNotesDraft(goal.notes ?? "");
                setEditingNotes(true);
              }}
              className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
            >
              {goal.notes ? "Edit Notes" : "Add Notes"}
            </button>
          ) : null}
        </div>
        {editingNotes ? (
          <div className="space-y-3">
            <textarea
              rows={3}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 text-[14px]"
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingNotes(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                actionIcon="action.save"
                onClick={async () => {
                  await updateGoalNotes(
                    {
                      ownerUserId: accountCtx.ownerUserId,
                      deviceId: accountCtx.deviceId,
                    },
                    goal.id,
                    notesDraft,
                  );
                  setEditingNotes(false);
                }}
              >
                Save Notes
              </Button>
            </div>
          </div>
        ) : (
          <p className="whitespace-pre-wrap font-inter text-[13px] text-[var(--text-secondary)]">
            {goal.notes || "No notes recorded yet."}
          </p>
        )}
      </Card>

      {/* Goal History */}
      {(goal.history?.length ?? 0) > 0 ? (
        <Card padding="md" className="space-y-2.5">
          <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
            Goal History
          </h2>
          <div className="space-y-2 border-s-2 border-[var(--accent-primary)]/40 ps-3.5">
            {[...(goal.history ?? [])].reverse().map((ev) => (
              <div key={ev.id}>
                <p className="font-inter text-[13px] font-medium">{ev.label}</p>
                <p className="font-inter text-[11px] text-[var(--text-muted)]">
                  {formatRegionalDate(ev.timestampIso, dateFmt, tzIana)}
                </p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Overflow Menu: Edit Goal | Mark as Completed / Reopen | Pause | Archive Goal | Delete Goal */}
      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Goal Options"
      >
        <div className="space-y-2.5">
          <Link
            href={`/goals/${goal.id}/edit` as Route}
            onClick={() => setMenuOpen(false)}
            className="flex min-h-[46px] items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.edit" size={18} />
            <span>Edit Goal</span>
          </Link>

          {!goal.completedAtIso ? (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setCompleteConfirmOpen(true);
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.completed" size={18} />
              <span>Mark as Completed</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                await reopenGoal(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  goal.id,
                );
                setMenuOpen(false);
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium"
            >
              <UlvenikIcon action="module.history" size={18} />
              <span>Reopen Goal</span>
            </button>
          )}

          {!goal.completedAtIso && !goal.isArchived ? (
            <button
              type="button"
              onClick={async () => {
                await setGoalPaused(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  goal.id,
                  !goal.pausedAtIso,
                );
                setMenuOpen(false);
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium"
            >
              <UlvenikIcon action="action.play" size={18} />
              <span>{goal.pausedAtIso ? "Resume Goal" : "Pause Goal"}</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={async () => {
              await archiveGoalRecord(
                {
                  ownerUserId: accountCtx.ownerUserId,
                  deviceId: accountCtx.deviceId,
                },
                goal.id,
                !goal.isArchived,
              );
              setMenuOpen(false);
            }}
            className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium"
          >
            <UlvenikIcon action="module.history" size={18} />
            <span>{goal.isArchived ? "Restore Goal" : "Archive Goal"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setDeleteConfirmOpen(true);
            }}
            className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] bg-[var(--danger-fill)] px-4 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
          >
            Delete Goal
          </button>
        </div>
      </ResponsiveModalOrSheet>

      <UpdateGoalProgressSheet
        key={`${goal.id}-${goal.updatedAt}`}
        open={updateOpen}
        onClose={() => setUpdateOpen(false)}
        goal={goal}
        accountCtx={accountCtx}
      />

      {/* Qualifying Linked Sessions Sheet (Automatic Goals) */}
      <ResponsiveModalOrSheet
        open={linkedModalOpen}
        onClose={() => setLinkedModalOpen(false)}
        title="Qualifying Sessions & Records"
      >
        {progress.qualifyingItems.length === 0 ? (
          <p className="py-4 font-inter text-[13px] text-[var(--text-muted)]">
            No qualifying recorded items yet. Linking records does not add progress until sessions or records are recorded.
          </p>
        ) : (
          <div className="max-h-[48vh] space-y-2 overflow-y-auto">
            {progress.qualifyingItems.map((item) => (
              <Link
                key={item.id}
                href={item.href as Route}
                onClick={() => setLinkedModalOpen(false)}
                className="flex items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2.5 hover:border-[var(--accent-moss)]"
              >
                <div>
                  <p className="font-inter text-[14px] font-medium">{item.title}</p>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    {formatRegionalDate(item.dateIso, dateFmt, tzIana)}
                  </p>
                </div>
                <UlvenikIcon action="action.details" size={16} />
              </Link>
            ))}
          </div>
        )}
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={completeConfirmOpen}
        onClose={() => setCompleteConfirmOpen(false)}
        title="Complete Goal?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Mark this goal as completed?
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setCompleteConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              actionIcon="action.completed"
              onClick={async () => {
                await markGoalCompleted(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  goal.id,
                );
                setCompleteConfirmOpen(false);
              }}
            >
              Complete Goal
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Delete Goal?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Permanently delete &ldquo;{goal.title}&rdquo;? Original sessions, health records, and skills remain untouched.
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
                await softDeleteGoalRecord(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  goal.id,
                );
                setDeleteConfirmOpen(false);
                router.replace(`/goals?dogId=${goal.dogId}` as Route);
              }}
            >
              Delete Goal
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
