"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { SessionCategory } from "@/core/db/schema";
import { sortByOriginalDate } from "@/core/domain/counting";
import { formatDurationCompact, formatRegionalDate } from "@/core/domain/datetime";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  completeScheduledSession,
  updateReminderActionStatus,
} from "@/core/repositories/home-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { AnimatedNumber } from "@/design-system/motion/MotionPrimitives";
import { DogPhoto } from "@/features/dogs/DogPhoto";
import {
  formatDashboardGreeting,
  pickNextGreetingIndex,
} from "./greetings";
import {
  AddToScheduleModal,
  QuickLogModal,
  StartSessionModal,
} from "./HomeModals";
import {
  HomeWidgetsDisplay,
  HomeWidgetsEditorModal,
} from "./HomeWidgetsManager";

export function HomeDashboardView() {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const [greetingIndex, setGreetingIndex] = useState<number>(0);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setGreetingIndex(pickNextGreetingIndex());
    });
    return () => window.cancelAnimationFrame(id);
  }, []);
  const [startModalOpen, setStartModalOpen] = useState(false);
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [quickLogCategory, setQuickLogCategory] =
    useState<SessionCategory>("training");
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [widgetsEditorOpen, setWidgetsEditorOpen] = useState(false);

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dogs, sessions, reminders, healthRecords, goals, mediaItems, widgets] =
      await Promise.all([
        db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
        db.sessions.filter((s) => !s.isDeleted).toArray(),
        db.healthReminders.filter((r) => !r.isDeleted).toArray(),
        db.healthRecords.filter((h) => !h.isDeleted).toArray(),
        db.goals.filter((g) => !g.isDeleted).toArray(),
        db.mediaItems.filter((m) => !m.isDeleted).toArray(),
        db.homeWidgets
          .filter((w) => !w.isDeleted && w.ownerUserId === accountCtx.ownerUserId)
          .sortBy("orderIndex"),
      ]);

    return {
      dogs,
      sessions,
      reminders,
      healthRecords,
      goals,
      mediaItems,
      widgets,
      nowIso: new Date().toISOString(),
    };
  }, [accountCtx.ownerUserId]);

  const dogs = snapshot?.dogs ?? [];
  const sessions = snapshot?.sessions ?? [];
  const reminders = snapshot?.reminders ?? [];
  const healthRecords = snapshot?.healthRecords ?? [];
  const goals = snapshot?.goals ?? [];
  const mediaItems = snapshot?.mediaItems ?? [];
  const widgets = snapshot?.widgets ?? [];

  const now = snapshot ? new Date(snapshot.nowIso) : null;
  const todayYmd = snapshot ? snapshot.nowIso.slice(0, 10) : "";
  const dateDisplay = now
    ? new Intl.DateTimeFormat("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(now)
    : "\u00A0";

  // Today items: scheduled or completed today
  const todaySessions = sessions.filter(
    (s) =>
      !s.isDraft &&
      s.scheduledStatus !== "cancelled" &&
      (s.scheduledAtIso?.slice(0, 10) === todayYmd ||
        (!s.isScheduled && s.originalDate.slice(0, 10) === todayYmd)),
  );
  const todayReminders = reminders.filter(
    (r) => r.dueAtIso.slice(0, 10) === todayYmd,
  );

  // Upcoming future scheduled entries (not today, still planned/pending)
  const upcomingItems = [
    ...sessions
      .filter(
        (s) =>
          s.isScheduled &&
          s.scheduledStatus === "planned" &&
          (s.scheduledAtIso ?? s.originalDate).slice(0, 10) > todayYmd,
      )
      .map((s) => ({
        id: s.id,
        dogId: s.dogId,
        title: s.title,
        kindLabel: s.category === "sc" ? "S&C" : "Training",
        dueIso: s.scheduledAtIso ?? s.originalDate,
      })),
    ...reminders
      .filter((r) => r.actionStatus === "pending" && r.dueAtIso.slice(0, 10) > todayYmd)
      .map((r) => ({
        id: r.id,
        dogId: r.dogId,
        title: r.title,
        kindLabel: "Reminder",
        dueIso: r.dueAtIso,
      })),
  ].sort((a, b) => a.dueIso.localeCompare(b.dueIso));

  // Recent Activity: 3 newest completed Training/S&C/Sport sessions
  const recentCompleted = sortByOriginalDate(
    sessions.filter((s) => !s.isDraft && !s.isScheduled),
    "newest",
  ).slice(0, 3);

  // Insights: Current Monday - Sunday calendar week (actual recorded sessions only)
  const mondayStart = (() => {
    if (!now) return 0;
    const utcDay = now.getUTCDay();
    const diffToMon = utcDay === 0 ? 6 : utcDay - 1;
    return Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - diffToMon,
    );
  })();
  const weekCompleted = now
    ? sessions.filter((s) => {
        if (s.isDraft || s.isScheduled) return false;
        const t = new Date(s.originalDate).getTime();
        return !Number.isNaN(t) && t >= mondayStart;
      })
    : [];
  const activeDaysSet = new Set(
    weekCompleted.map((s) => s.originalDate.slice(0, 10)),
  );
  const weekDurationSec = weekCompleted.reduce(
    (sum, s) => sum + Math.max(0, s.durationSeconds),
    0,
  );

  const findDog = (dogId: string) => dogs.find((d) => d.id === dogId);

  return (
    <Container preset="workspace" className="space-y-8">
      {/* 1. Greeting Header */}
      <div className="space-y-1">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          {dateDisplay}
        </p>
        <h1 className="font-barlow text-[32px] font-extrabold uppercase leading-[1.02] text-[var(--text-primary)] sm:text-[38px]">
          {formatDashboardGreeting(greetingIndex, accountCtx.firstName)}
        </h1>
      </div>

      {/* 2. Quick Actions */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <Button
          variant="primary"
          actionIcon="action.startSession"
          onClick={() => setStartModalOpen(true)}
          fullWidth
        >
          Start Session
        </Button>
        <Button
          variant="secondary"
          actionIcon="action.quickLog"
          onClick={() => {
            setQuickLogCategory("training");
            setQuickLogOpen(true);
          }}
          fullWidth
        >
          Quick Log
        </Button>
      </div>

      {/* 3 & 4. Today & Upcoming */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Today
          </h2>

          {todaySessions.length === 0 && todayReminders.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="Nothing planned for today"
              description="Your schedule is clear. Ready to get started?"
            />
          ) : (
            <div className="space-y-2.5">
              {todaySessions.map((item) => {
                const done = !item.isScheduled || item.scheduledStatus === "completed";
                const dog = findDog(item.dogId);
                return (
                  <Card key={item.id} padding="sm" className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <UlvenikIcon
                        name={done ? "completed" : "calendar"}
                        size={18}
                        className={
                          done ? "text-[var(--accent-mint)]" : "text-[var(--text-muted)]"
                        }
                      />
                      <div className="min-w-0">
                        <p className="truncate font-inter text-[14px] font-medium">
                          {item.title}
                        </p>
                        <p className="font-inter text-[12px] text-[var(--text-muted)]">
                          {dog ? `${dog.name} · ` : ""}
                          {item.category === "sc" ? "S&C" : "Training"}
                        </p>
                      </div>
                    </div>

                    {!done ? (
                      <Button
                        variant="primary"
                        className="min-h-[36px] shrink-0 px-3 py-1.5 text-[12px]"
                        onClick={() =>
                          completeScheduledSession(
                            {
                              ownerUserId: accountCtx.ownerUserId,
                              deviceId: accountCtx.deviceId,
                            },
                            item.id,
                          )
                        }
                      >
                        Start
                      </Button>
                    ) : (
                      <span className="shrink-0 font-inter text-[12px] font-medium text-[var(--accent-mint)]">
                        Completed
                      </span>
                    )}
                  </Card>
                );
              })}

              {todayReminders.map((rem) => {
                const isGiven = rem.actionStatus === "completed";
                const isSkipped = rem.actionStatus === "skipped";
                const dog = findDog(rem.dogId);
                return (
                  <Card key={rem.id} padding="sm" className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <UlvenikIcon
                        name={isGiven ? "completed" : "health"}
                        size={18}
                        className={
                          isGiven ? "text-[var(--accent-mint)]" : "text-[var(--text-muted)]"
                        }
                      />
                      <div className="min-w-0">
                        <p className="truncate font-inter text-[14px] font-medium">
                          {rem.title}
                        </p>
                        <p className="font-inter text-[12px] text-[var(--text-muted)]">
                          {dog ? `${dog.name} · ` : ""}Reminder
                        </p>
                      </div>
                    </div>

                    {isGiven ? (
                      <span className="shrink-0 font-inter text-[12px] font-medium text-[var(--accent-mint)]">
                        Given
                      </span>
                    ) : isSkipped ? (
                      <span className="shrink-0 font-inter text-[12px] text-[var(--text-muted)]">
                        Not Given
                      </span>
                    ) : (
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateReminderActionStatus(
                              {
                                ownerUserId: accountCtx.ownerUserId,
                                deviceId: accountCtx.deviceId,
                              },
                              rem.id,
                              "completed",
                            )
                          }
                          className="min-h-[34px] rounded-[8px] bg-[var(--accent-primary)] px-2.5 font-inter text-[12px] font-medium text-[var(--text-on-accent)]"
                        >
                          Done
                        </button>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Upcoming
            </h2>
            <Button
              variant="ghost"
              actionIcon="action.add"
              aria-label="Add to Schedule"
              onClick={() => setScheduleModalOpen(true)}
              className="min-h-[38px] px-3"
            >
              Add
            </Button>
          </div>

          {upcomingItems.length === 0 ? (
            <EmptyState
              icon="scheduled_training"
              title="Nothing upcoming"
              description="Add a Training session, S&C session, or Custom Reminder to your schedule."
            />
          ) : (
            <div className="space-y-2.5">
              {upcomingItems.slice(0, 4).map((item) => {
                const dog = findDog(item.dogId);
                return (
                  <Card key={item.id} padding="sm" className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-inter text-[14px] font-medium">
                        {item.title}
                      </p>
                      <p className="font-inter text-[12px] text-[var(--text-muted)]">
                        {dog ? `${dog.name} · ` : ""}
                        {item.kindLabel} · {formatRegionalDate(item.dueIso, "DD/MM/YYYY", "UTC")}
                      </p>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* 5 & 6. Recent Activity & Weekly Insights */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Recent Activity
            </h2>
            <Link
              href={APP_ROUTES.timeline}
              className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
            >
              View All
            </Link>
          </div>

          {recentCompleted.length === 0 ? (
            <EmptyState
              icon="history"
              title="No Recent Activity"
              description="Completed Training and S&C sessions will appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {recentCompleted.map((item) => {
                const dog = findDog(item.dogId);
                return (
                  <Link key={item.id} href={`/sessions/${item.id}` as Route} className="block">
                    <Card interactive padding="sm" className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <DogPhoto
                          mediaId={dog?.thumbnailMediaId}
                          alt={dog?.name ?? "Dog"}
                          className="h-11 w-11 shrink-0 rounded-[10px]"
                          iconSize={18}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-inter text-[14px] font-medium">
                            {item.title}
                          </p>
                          <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                            {dog?.name ?? "Dog"} ·{" "}
                            {item.category === "sc"
                              ? "S&C"
                              : item.category === "sport"
                                ? "Sport"
                                : "Training"}{" "}
                            · {formatRegionalDate(item.originalDate, "DD/MM/YYYY", "UTC")}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                        {formatDurationCompact(item.durationSeconds)}
                      </span>
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Insights
            </h2>
            <Link
              href={APP_ROUTES.training}
              className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
            >
              View Analytics
            </Link>
          </div>

          <Card>
            <div className="flex items-center justify-between">
              <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                This Week (Mon – Sun)
              </p>
              <UlvenikIcon
                action="module.progress"
                size={18}
                className="text-[var(--accent-mint)]"
              />
            </div>

            <div className="mt-4 grid grid-cols-3 divide-x divide-[var(--border-hairline)] rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-4 text-center">
              <div className="px-2">
                <p className="font-barlow text-[24px] font-extrabold text-[var(--text-primary)]">
                  <AnimatedNumber value={weekCompleted.length} />
                </p>
                <p className="mt-0.5 font-inter text-[11px] text-[var(--text-muted)] sm:text-[12px]">
                  Sessions This Week
                </p>
              </div>
              <div className="px-2">
                <p className="font-barlow text-[24px] font-extrabold text-[var(--text-primary)]">
                  <AnimatedNumber value={activeDaysSet.size} />
                </p>
                <p className="mt-0.5 font-inter text-[11px] text-[var(--text-muted)] sm:text-[12px]">
                  Active Days
                </p>
              </div>
              <div className="px-2">
                <p className="font-barlow text-[24px] font-extrabold text-[var(--text-primary)]">
                  {formatDurationCompact(weekDurationSec)}
                </p>
                <p className="mt-0.5 font-inter text-[11px] text-[var(--text-muted)] sm:text-[12px]">
                  Training Time
                </p>
              </div>
            </div>
          </Card>
        </section>
      </div>

      {/* Optional Home Widgets */}
      <HomeWidgetsDisplay
        widgets={widgets}
        dogs={dogs}
        sessions={sessions}
        healthRecords={healthRecords}
        reminders={reminders}
        goals={goals}
        mediaItems={mediaItems}
        todayYmd={todayYmd}
        onOpenEditor={() => setWidgetsEditorOpen(true)}
      />

      {/* Modals (conditionally mounted when opened so SSR prerender stays deterministic) */}
      {startModalOpen ? (
        <StartSessionModal
          open={startModalOpen}
          onClose={() => setStartModalOpen(false)}
          dogs={dogs}
          accountCtx={accountCtx}
          onStartedCategory={(cat) => {
            router.push(
              (`/sessions/new?category=${cat === "sc" ? "sc" : "training"}`) as Route,
            );
          }}
        />
      ) : null}

      {quickLogOpen ? (
        <QuickLogModal
          open={quickLogOpen}
          onClose={() => setQuickLogOpen(false)}
          dogs={dogs}
          accountCtx={accountCtx}
          initialCategory={quickLogCategory}
          defaultIso={snapshot?.nowIso}
        />
      ) : null}

      {scheduleModalOpen ? (
        <AddToScheduleModal
          open={scheduleModalOpen}
          onClose={() => setScheduleModalOpen(false)}
          dogs={dogs}
          accountCtx={accountCtx}
          defaultIso={snapshot?.nowIso}
        />
      ) : null}

      <HomeWidgetsEditorModal
        key={widgetsEditorOpen ? `open-${widgets.length}` : "closed"}
        open={widgetsEditorOpen}
        onClose={() => setWidgetsEditorOpen(false)}
        savedWidgets={widgets}
        dogs={dogs}
        accountCtx={accountCtx}
      />
    </Container>
  );
}
