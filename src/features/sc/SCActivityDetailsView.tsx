"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { sortByOriginalDate } from "@/core/domain/counting";
import {
  formatDurationCompact,
  formatRegionalDate,
} from "@/core/domain/datetime";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveSCActivity,
  softDeleteSCActivityPreservingSessions,
} from "@/core/repositories/sc-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

const METRIC_LABELS: Record<string, string> = {
  repetitions: "Repetitions",
  sets: "Sets",
  duration_seconds: "Duration",
  distance: "Distance",
  resistance_weight: "Resistance / Weight",
};

export function SCActivityDetailsView({
  dogId,
  activityId,
}: {
  dogId: string;
  activityId: string;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, activity, sessions] = await Promise.all([
      db.dogs.get(dogId),
      db.scActivities.get(activityId),
      db.sessions
        .where("dogId")
        .equals(dogId)
        .filter((s) => !s.isDeleted && !s.isDraft && !s.isScheduled && s.category === "sc")
        .toArray(),
    ]);
    return {
      dog: dog && !dog.isDeleted ? dog : null,
      activity: activity && !activity.isDeleted ? activity : null,
      sessions,
    };
  }, [dogId, activityId]);

  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (bundle === undefined) {
    return (
      <Container preset="workspace" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading activity…
        </p>
      </Container>
    );
  }

  if (!bundle.activity || !bundle.dog) {
    return (
      <Container preset="workspace">
        <EmptyState
          icon="strength_conditioning"
          title="Activity Not Found"
          description="This S&C activity may have been deleted."
          action={
            <Link
              href={`/dogs/${dogId}/sc/activities` as Route}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Back to Activity Library
            </Link>
          }
        />
      </Container>
    );
  }

  const activity = bundle.activity;
  const dog = bundle.dog;

  const linkedSessions = sortByOriginalDate(
    (bundle.sessions ?? []).filter((s) =>
      s.scItems.some((item) => item.activityId === activity.id),
    ),
    "newest",
  );

  return (
    <Container preset="workspace" className="space-y-6 pb-10">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/dogs/${dog.id}/sc/activities` as Route}
          aria-label="Back to Activity Library"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>

        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Activity options"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.overflow" size={18} />
        </button>
      </div>

      <div className="space-y-3">
        <h1 className="font-barlow text-[34px] font-extrabold uppercase leading-none sm:text-[40px]">
          {activity.name}
        </h1>
        {activity.description ? (
          <p className="max-w-[54rem] font-inter text-[14px] font-light leading-[1.65] text-[var(--text-secondary)]">
            {activity.description}
          </p>
        ) : null}

        {activity.enabledMetrics.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {activity.enabledMetrics.map((m) => (
              <span
                key={m.kind}
                className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 py-1 font-inter text-[12px] text-[var(--text-secondary)]"
              >
                {METRIC_LABELS[m.kind] ?? m.kind}
                {m.unit ? ` (${m.unit})` : ""}
              </span>
            ))}
          </div>
        ) : null}

        <Link
          href={`/sessions/new?category=sc&dogId=${dog.id}&activityId=${activity.id}` as Route}
          className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[12px] bg-[var(--accent-primary)] px-6 font-inter text-[14px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
        >
          <UlvenikIcon action="action.recordSession" size={18} />
          <span>Record S&amp;C Session</span>
        </Link>
      </div>

      {/* Recorded Sessions for This Activity */}
      <section className="space-y-3">
        <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
          Recorded Sessions
        </h2>
        {linkedSessions.length === 0 ? (
          <EmptyState
            icon="history"
            title="No Sessions Recorded Yet"
            description="Record your first session to start tracking this activity."
          />
        ) : (
          <div className="space-y-2.5">
            {linkedSessions.map((s) => {
              const entry = s.scItems.find((i) => i.activityId === activity.id);
              const m = entry?.measurements;
              const vals: string[] = [];
              if (typeof m?.sets === "number") vals.push(`${m.sets} sets`);
              if (typeof m?.repetitions === "number") vals.push(`${m.repetitions} reps`);
              if (typeof m?.durationSeconds === "number") {
                vals.push(formatDurationCompact(m.durationSeconds));
              }
              if (typeof m?.distanceValue === "number") {
                vals.push(`${m.distanceValue} ${m.distanceUnit ?? "m"}`);
              }
              if (typeof m?.weightValue === "number") {
                vals.push(`${m.weightValue} ${m.weightUnit ?? "kg"}`);
              }

              return (
                <Link key={s.id} href={`/sessions/${s.id}` as Route} className="block">
                  <Card interactive padding="sm" className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-inter text-[15px] font-semibold">
                        {s.title}
                      </p>
                      <p className="mt-0.5 truncate font-inter text-[12px] text-[var(--text-muted)]">
                        {formatRegionalDate(s.originalDate, "DD/MM/YYYY", "UTC")}
                        {vals.length > 0 ? ` · ${vals.join(" · ")}` : ""}
                      </p>
                    </div>
                    <UlvenikIcon
                      action="action.details"
                      size={16}
                      className="text-[var(--text-muted)]"
                    />
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Activity Options"
      >
        <div className="space-y-2.5">
          <Link
            href={`/dogs/${dog.id}/sc/activities/${activity.id}/edit` as Route}
            onClick={() => setMenuOpen(false)}
            className="flex min-h-[46px] items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.edit" size={18} />
            <span>Edit Activity</span>
          </Link>

          <button
            type="button"
            onClick={async () => {
              await archiveSCActivity(
                {
                  ownerUserId: accountCtx.ownerUserId,
                  deviceId: accountCtx.deviceId,
                },
                activity.id,
                !activity.isArchived,
              );
              setMenuOpen(false);
              router.push(`/dogs/${dog.id}/sc/activities` as Route);
            }}
            className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="module.history" size={18} />
            <span>
              {activity.isArchived ? "Restore Activity" : "Archive Activity"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setDeleteOpen(true);
            }}
            className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] bg-[var(--danger-fill)] px-4 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
          >
            Delete Activity
          </button>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Activity?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Permanently remove &ldquo;{activity.name}&rdquo; from your active Activity Library? All historical S&amp;C session records, recorded values, and units are kept intact.
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await softDeleteSCActivityPreservingSessions(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  activity.id,
                );
                setDeleteOpen(false);
                router.push(`/dogs/${dog.id}/sc/activities` as Route);
              }}
            >
              Delete Activity
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
