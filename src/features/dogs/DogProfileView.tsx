"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { HealthReminderRecord, SessionRecord } from "@/core/db/schema";
import { computeDogSummaryStats } from "@/core/domain/counting";
import {
  formatDogAgeLabel,
  formatDurationCompact,
  formatRegionalDate,
  formatRegionalTime,
} from "@/core/domain/datetime";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveDog,
  createOrUpdateDog,
  softDeleteDog,
} from "@/core/repositories/dogs-repository";
import {
  cancelScheduledSession,
  completeScheduledSession,
  updateReminderActionStatus,
} from "@/core/repositories/home-repository";
import { useWorkspaceStore } from "@/core/stores/workspace-store";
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
import { DogHealthTab } from "@/features/health/DogHealthTab";
import { DogMediaTab } from "@/features/media/DogMediaTab";
import { DogSCTab } from "@/features/sc/DogSCTab";
import { DogSportTab } from "@/features/sport/DogSportTab";
import { DogTrainingTab } from "@/features/training/DogTrainingTab";
import { DogPhoto } from "./DogPhoto";
import { ImageCropperModal } from "./ImageCropperModal";

type ProfileTab = "overview" | "training" | "sc" | "sport" | "health" | "media";

export function DogProfileView({ dogId }: { dogId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const accountCtx = useActiveAccountContext();
  const sportEnabled = hasSportPack(accountCtx.entitlements);
  const { setSelectedDogId } = useWorkspaceStore();

  const initialUrlTab = searchParams.get("tab") as ProfileTab | null;
  const [activeTab, setActiveTab] = useState<ProfileTab>(
    initialUrlTab &&
      ["overview", "training", "sc", "sport", "health", "media"].includes(
        initialUrlTab,
      ) &&
      (initialUrlTab !== "sport" || sportEnabled)
      ? initialUrlTab
      : "overview",
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [coverCropUrl, setCoverCropUrl] = useState<string | null>(null);
  const [healthLogTarget, setHealthLogTarget] =
    useState<HealthReminderRecord | null>(null);
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabIndicatorRef = useRef<HTMLSpanElement | null>(null);
  useSlidingIndicator(tabListRef, tabIndicatorRef, activeTab, [sportEnabled]);
  const [upcomingDetail, setUpcomingDetail] = useState<SessionRecord | null>(
    null,
  );
  const [showAllDrafts, setShowAllDrafts] = useState(false);

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const dog = await db.dogs.get(dogId);
    if (!dog || dog.isDeleted) return { dog: null };

    const [
      sessions,
      goals,
      reminders,
      healthRecords,
      mediaItems,
      skills,
      exercises,
      scActivities,
      sports,
      competitions,
    ] = await Promise.all([
      db.sessions.where("dogId").equals(dogId).filter((s) => !s.isDeleted).toArray(),
      db.goals.where("dogId").equals(dogId).filter((g) => !g.isDeleted).toArray(),
      db.healthReminders
        .where("dogId")
        .equals(dogId)
        .filter((r) => !r.isDeleted)
        .toArray(),
      db.healthRecords
        .where("dogId")
        .equals(dogId)
        .filter((h) => !h.isDeleted)
        .toArray(),
      db.mediaItems
        .where("dogId")
        .equals(dogId)
        .filter((m) => !m.isDeleted)
        .toArray(),
      db.skills.where("dogId").equals(dogId).filter((sk) => !sk.isDeleted).toArray(),
      db.exercises.where("dogId").equals(dogId).filter((ex) => !ex.isDeleted).toArray(),
      db.scActivities.where("dogId").equals(dogId).filter((ac) => !ac.isDeleted).toArray(),
      db.sports.filter((sp) => !sp.isDeleted).toArray(),
      db.competitions.where("dogId").equals(dogId).filter((c) => !c.isDeleted).toArray(),
    ]);

    return {
      dog,
      sessions,
      goals,
      reminders,
      healthRecords,
      mediaItems,
      skills,
      exercises,
      scActivities,
      sports,
      competitions,
      todayYmd: new Date().toISOString().slice(0, 10),
    };
  }, [dogId]);

  const resolvedDogId = bundle?.dog?.id ?? null;

  useEffect(() => {
    if (resolvedDogId) {
      setSelectedDogId(resolvedDogId);
    }
  }, [resolvedDogId, setSelectedDogId]);

  if (bundle === undefined) {
    return (
      <Container preset="workspace" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading dog profile…
        </p>
      </Container>
    );
  }

  if (!bundle.dog) {
    return (
      <Container preset="workspace" className="space-y-6">
        <EmptyState
          icon="dogs"
          title="Dog Not Found"
          description="This profile may have been deleted."
          action={
            <Link
              href="/dogs"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Back to Dogs
            </Link>
          }
        />
      </Container>
    );
  }

  const dog = bundle.dog;
  const sessions = bundle.sessions ?? [];
  const goals = bundle.goals ?? [];
  const reminders = bundle.reminders ?? [];

  const stats = computeDogSummaryStats(sessions, goals, dog.id);
  const ageStr = formatDogAgeLabel(dog.dateOfBirthIso, dog.ageYearsOverride);
  const sexStr =
    dog.sex === "male" ? "Male" : dog.sex === "female" ? "Female" : "Unknown";
  const subtitleLine = [dog.breed || "Mixed", ageStr, sexStr].join(" · ");

  const todayYmd = bundle.todayYmd;

  // Today's Focus items
  const todayScheduled = sessions.filter(
    (s) =>
      !s.isDraft &&
      s.scheduledStatus !== "cancelled" &&
      (s.scheduledAtIso?.slice(0, 10) === todayYmd ||
        (!s.isScheduled && s.originalDate.slice(0, 10) === todayYmd)),
  );
  const todayHealth = reminders.filter(
    (r) => r.dueAtIso.slice(0, 10) === todayYmd,
  );

  // Continue (unfinished drafts sorted newest edited; hidden completely when 0)
  const drafts = sessions
    .filter(
      (s) =>
        s.isDraft &&
        (s.category !== "sport" || sportEnabled),
    )
    .sort((a, b) =>
      (b.draftLastEditedAt ?? b.updatedAt).localeCompare(
        a.draftLastEditedAt ?? a.updatedAt,
      ),
    );
  const visibleDrafts = showAllDrafts ? drafts : drafts.slice(0, 3);

  // Upcoming next 3 future entries
  const futureUpcoming = sessions
    .filter(
      (s) =>
        s.isScheduled &&
        s.scheduledStatus === "planned" &&
        (s.scheduledAtIso ?? s.originalDate).slice(0, 10) > todayYmd,
    )
    .sort((a, b) =>
      (a.scheduledAtIso ?? a.originalDate).localeCompare(
        b.scheduledAtIso ?? b.originalDate,
      ),
    )
    .slice(0, 3);

  const tabs: ReadonlyArray<{ id: ProfileTab; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "training", label: "Training" },
    { id: "sc", label: "S&C" },
    ...(sportEnabled ? [{ id: "sport" as const, label: "Sport" }] : []),
    { id: "health", label: "Health" },
    { id: "media", label: "Media" },
  ];

  const handleCoverPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverCropUrl(URL.createObjectURL(file));
    e.target.value = "";
  };

  return (
    <div className="space-y-6 pb-8">
      {/* 01. Full-Width Cover Photo & Profile Header (No duplicate square avatar!) */}
      <div className="relative aspect-[16/9] max-h-[340px] w-full overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--bg-section)]">
        <DogPhoto
          mediaId={dog.coverMediaId ?? dog.thumbnailMediaId}
          alt={`${dog.name} Cover`}
          shape="wide"
          objectPositionClass={dog.coverMediaId ? "object-center" : "object-[50%_25%]"}
          className="h-full w-full"
          iconSize={48}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/30" />

        {/* Persistent Back Arrow & Top-Right Overflow Menu + Discreet Edit Cover Pencil */}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-4 sm:px-6 md:px-10">
          <Link
            href="/dogs"
            aria-label="Back to Dogs"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-white/15 bg-black/50 text-white backdrop-blur-sm hover:bg-black/70"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>

          <div className="flex items-center gap-2">
            <label
              title="Edit Cover Photo"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[12px] border border-white/15 bg-black/50 text-white backdrop-blur-sm hover:bg-black/70"
            >
              <UlvenikIcon action="action.edit" size={17} />
              <input
                type="file"
                accept="image/*"
                aria-label="Edit cover photograph"
                onChange={handleCoverPick}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Dog actions"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-white/15 bg-black/50 text-white backdrop-blur-sm hover:bg-black/70"
            >
              <UlvenikIcon action="action.overflow" size={18} />
            </button>
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 px-4 pb-5 sm:px-6 md:px-10">
          <div className="mx-auto max-w-[1600px]">
            <h1 className="font-barlow text-[34px] font-extrabold uppercase leading-none text-[#F0ECE4] sm:text-[42px]">
              {dog.name}
            </h1>
            <p className="mt-1.5 font-inter text-[13px] text-[#F0ECE4]/85 sm:text-[14px]">
              {subtitleLine}
            </p>
          </div>
        </div>
      </div>

      <Container preset="workspace" className="space-y-6">
        {/* 02. Three Equal Interactive Stat Cards Below Cover */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => setActiveTab("training")}
            className="flex flex-col items-center justify-center rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2 py-4 text-center transition-colors hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon
              action="action.recordSession"
              size={20}
              className="text-[var(--accent-mint)]"
            />
            <span className="mt-2 font-barlow text-[24px] font-extrabold leading-none sm:text-[28px]">
              {stats.totalSessions}
            </span>
            <span className="mt-1 font-inter text-[11px] text-[var(--text-muted)] sm:text-[12px]">
              Sessions
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("training")}
            className="flex flex-col items-center justify-center rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2 py-4 text-center transition-colors hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon
              action="module.trainingTime"
              size={20}
              className="text-[var(--accent-mint)]"
            />
            <span className="mt-2 font-barlow text-[24px] font-extrabold leading-none sm:text-[28px]">
              {formatDurationCompact(stats.totalDurationSeconds)}
            </span>
            <span className="mt-1 font-inter text-[11px] text-[var(--text-muted)] sm:text-[12px]">
              Total Time
            </span>
          </button>

          <Link
            href={`/goals?dogId=${dog.id}&status=active` as Route}
            className="flex flex-col items-center justify-center rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2 py-4 text-center transition-colors hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon
              action="module.goals"
              size={20}
              className="text-[var(--accent-mint)]"
            />
            <span className="mt-2 font-barlow text-[24px] font-extrabold leading-none sm:text-[28px]">
              {stats.activeGoalsCount}
            </span>
            <span className="mt-1 font-inter text-[11px] text-[var(--text-muted)] sm:text-[12px]">
              Active Goals
            </span>
          </Link>
        </div>

        {/* 03. Horizontally Scrollable Tab Row */}
        <div
          ref={tabListRef}
          role="tablist"
          aria-label="Dog Profile Sections"
          className="relative flex gap-1 overflow-x-auto border-b border-[var(--border-hairline)] pb-px"
        >
          <span
            ref={tabIndicatorRef}
            aria-hidden="true"
            className="ulv-sliding-indicator pointer-events-none absolute bottom-0 start-0 h-[2px] rounded-full bg-[var(--accent-mint)] opacity-0"
          />
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                data-sliding-item={tab.id}
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[42px] shrink-0 cursor-pointer border-b-2 border-transparent px-2.5 font-inter text-[12px] font-medium transition-colors duration-200 active:scale-[0.97] whitespace-nowrap sm:px-4 sm:text-[13px] ${
                  active
                    ? "text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Views */}
        <AnimatedSwap transitionKey={activeTab} direction="rise">
        {activeTab === "overview" ? (
          <div className="space-y-8">
            {/* Overview 1: Today's Focus */}
            <section className="space-y-3">
              <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
                Today&apos;s Focus
              </h2>
              {todayScheduled.length === 0 && todayHealth.length === 0 ? (
                <EmptyState
                  icon="calendar"
                  title="Nothing planned for today"
                  description="Scheduled Training, S&C, and Health items for today appear here automatically."
                />
              ) : (
                <div className="space-y-2.5">
                  {todayScheduled.map((item) => {
                    const completed =
                      !item.isScheduled || item.scheduledStatus === "completed";
                    const timeTxt = item.scheduledAtIso
                      ? `Scheduled ${formatRegionalTime(item.scheduledAtIso, "24h", "UTC")}`
                      : "Scheduled Today";
                    return (
                      <Card key={item.id} padding="sm" className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <UlvenikIcon
                            name={
                              completed
                                ? "completed"
                                : item.category === "sc"
                                  ? "strength_conditioning"
                                  : "training"
                            }
                            size={18}
                            className={
                              completed
                                ? "text-[var(--accent-mint)]"
                                : "text-[var(--text-secondary)]"
                            }
                          />
                          <div className="min-w-0">
                            <p className="truncate font-inter text-[14px] font-medium">
                              {item.title}
                            </p>
                            <p className="font-inter text-[12px] text-[var(--text-muted)]">
                              {item.category === "sc" ? "S&C" : "Training"} · {timeTxt}
                            </p>
                          </div>
                        </div>
                        {completed ? (
                          <span className="shrink-0 font-inter text-[12px] font-medium text-[var(--accent-mint)]">
                            Completed
                          </span>
                        ) : (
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
                        )}
                      </Card>
                    );
                  })}

                  {todayHealth.map((rem) => {
                    const given = rem.actionStatus === "completed";
                    const skipped = rem.actionStatus === "skipped";
                    return (
                      <Card key={rem.id} padding="sm" className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <UlvenikIcon
                            name={given ? "completed" : "health"}
                            size={18}
                            className={
                              given
                                ? "text-[var(--accent-mint)]"
                                : "text-[var(--text-secondary)]"
                            }
                          />
                          <div className="min-w-0">
                            <p className="truncate font-inter text-[14px] font-medium">
                              {rem.title}
                            </p>
                            <p className="font-inter text-[12px] text-[var(--text-muted)]">
                              Health · Due{" "}
                              {formatRegionalTime(rem.dueAtIso, "24h", "UTC") || "Today"}
                            </p>
                          </div>
                        </div>

                        {given ? (
                          <span className="shrink-0 font-inter text-[12px] font-medium text-[var(--accent-mint)]">
                            Given
                          </span>
                        ) : skipped ? (
                          <span className="shrink-0 font-inter text-[12px] text-[var(--text-muted)]">
                            Not Given
                          </span>
                        ) : (
                          <Button
                            variant="secondary"
                            className="min-h-[36px] shrink-0 px-3 py-1.5 text-[12px]"
                            onClick={() => setHealthLogTarget(rem)}
                          >
                            Log
                          </Button>
                        )}
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Overview 2: Continue (Strictly hidden when 0 drafts; no green DRAFT badge) */}
            {drafts.length > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
                    Continue
                  </h2>
                  {drafts.length > 3 ? (
                    <button
                      type="button"
                      onClick={() => setShowAllDrafts((v) => !v)}
                      className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
                    >
                      {showAllDrafts ? "Show Less" : "View All"}
                    </button>
                  ) : null}
                </div>

                <div className="space-y-2.5">
                  {visibleDrafts.map((draft) => (
                    <Card key={draft.id} padding="sm" className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-inter text-[14px] font-medium text-[var(--text-primary)]">
                          {draft.title}
                        </p>
                        <p className="font-inter text-[12px] text-[var(--text-muted)]">
                          {draft.category === "sc"
                            ? "S&C"
                            : draft.category === "sport"
                              ? "Sport"
                              : "Training"}{" "}
                          ·{" "}
                          {formatRegionalDate(
                            draft.draftLastEditedAt ?? draft.updatedAt,
                            "DD/MM/YYYY",
                            "UTC",
                          )}
                        </p>
                      </div>
                      <Link
                        href={`/sessions/new?draftId=${draft.id}` as Route}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-[12px] bg-[var(--accent-primary)] px-3.5 py-1.5 font-inter text-[12px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
                      >
                        <UlvenikIcon action="action.play" size={14} />
                        <span>Resume</span>
                      </Link>
                    </Card>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Overview 3: Upcoming */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
                  Upcoming
                </h2>
                <Link
                  href="/timeline"
                  className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
                >
                  View All
                </Link>
              </div>

              {futureUpcoming.length === 0 ? (
                <EmptyState
                  icon="scheduled_training"
                  title="No Upcoming Events"
                  description="Scheduled sessions and health reminders for upcoming dates appear here."
                />
              ) : (
                <div className="space-y-2.5">
                  {futureUpcoming.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setUpcomingDetail(item)}
                      className="block w-full text-left"
                    >
                      <Card interactive padding="sm" className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-inter text-[14px] font-medium">
                            {item.title}
                          </p>
                          <p className="font-inter text-[12px] text-[var(--text-muted)]">
                            {item.category === "sc" ? "S&C" : "Training"} ·{" "}
                            {formatRegionalDate(
                              item.scheduledAtIso ?? item.originalDate,
                              "DD/MM/YYYY",
                              "UTC",
                            )}
                          </p>
                        </div>
                        <UlvenikIcon
                          action="action.details"
                          size={16}
                          className="text-[var(--text-muted)]"
                        />
                      </Card>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : activeTab === "training" ? (
          <DogTrainingTab
            dog={dog}
            skills={bundle.skills ?? []}
            exercises={bundle.exercises ?? []}
            sessions={sessions}
            todayYmd={todayYmd}
          />
        ) : activeTab === "sc" ? (
          <DogSCTab
            dog={dog}
            activities={bundle.scActivities ?? []}
            sessions={sessions}
            todayYmd={todayYmd}
          />
        ) : activeTab === "sport" && sportEnabled ? (
          <DogSportTab
            dog={dog}
            sports={bundle.sports ?? []}
            skills={bundle.skills ?? []}
            exercises={bundle.exercises ?? []}
            sessions={sessions}
            competitions={bundle.competitions ?? []}
            todayYmd={todayYmd}
          />
        ) : activeTab === "health" ? (
          <DogHealthTab
            dog={dog}
            healthRecords={bundle.healthRecords ?? []}
            healthReminders={bundle.reminders ?? []}
            todayYmd={todayYmd}
          />
        ) : activeTab === "media" ? (
          <DogMediaTab dog={dog} />
        ) : (
          <EmptyState
            icon="goals"
            title={`${tabs.find((t) => t.id === activeTab)?.label ?? ""} Section Ready`}
            description="Select any dog record or create entries in upcoming feature modules."
          />
        )}
        </AnimatedSwap>
      </Container>

      {/* Overflow Menu Sheet */}
      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={`${dog.name} Options`}
      >
        <div className="space-y-2.5">
          <Link
            href={`/dogs/${dog.id}/edit` as Route}
            onClick={() => setMenuOpen(false)}
            className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.edit" size={18} />
            <span>Edit Dog Profile</span>
          </Link>

          <button
            type="button"
            onClick={async () => {
              await archiveDog(
                {
                  ownerUserId: accountCtx.ownerUserId,
                  deviceId: accountCtx.deviceId,
                },
                dog.id,
                !dog.isArchived,
              );
              setMenuOpen(false);
              router.push("/dogs");
            }}
            className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="module.history" size={18} />
            <span>{dog.isArchived ? "Restore Dog" : "Archive Dog"}</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              await softDeleteDog(
                {
                  ownerUserId: accountCtx.ownerUserId,
                  deviceId: accountCtx.deviceId,
                },
                dog.id,
              );
              setMenuOpen(false);
              router.push("/dogs");
            }}
            className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] bg-[var(--danger-fill)] px-4 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
          >
            Delete Dog
          </button>
        </div>
      </ResponsiveModalOrSheet>

      {/* Today's Focus Health Reminder Log Dialog */}
      <ResponsiveModalOrSheet
        open={Boolean(healthLogTarget)}
        onClose={() => setHealthLogTarget(null)}
        title={healthLogTarget?.title ?? "Health Log"}
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Record whether this scheduled health care item was given or skipped today.
          </p>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button
              variant="primary"
              actionIcon="action.completed"
              fullWidth
              onClick={async () => {
                if (!healthLogTarget) return;
                await updateReminderActionStatus(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  healthLogTarget.id,
                  "completed",
                );
                setHealthLogTarget(null);
              }}
            >
              Given
            </Button>
            <Button
              variant="secondary"
              fullWidth
              onClick={async () => {
                if (!healthLogTarget) return;
                await updateReminderActionStatus(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  healthLogTarget.id,
                  "skipped",
                );
                setHealthLogTarget(null);
              }}
            >
              Not Given
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      {/* Upcoming Entry Actions */}
      <ResponsiveModalOrSheet
        open={Boolean(upcomingDetail)}
        onClose={() => setUpcomingDetail(null)}
        title={upcomingDetail?.title ?? "Scheduled Activity"}
      >
        {upcomingDetail ? (
          <div className="space-y-4">
            <p className="font-inter text-[13px] text-[var(--text-secondary)]">
              {dog.name} · {upcomingDetail.category === "sc" ? "S&C" : "Training"} ·{" "}
              {formatRegionalDate(
                upcomingDetail.scheduledAtIso ?? upcomingDetail.originalDate,
                "DD/MM/YYYY",
                "UTC",
              )}
            </p>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button
                variant="primary"
                actionIcon="action.recordSession"
                fullWidth
                onClick={async () => {
                  await completeScheduledSession(
                    {
                      ownerUserId: accountCtx.ownerUserId,
                      deviceId: accountCtx.deviceId,
                    },
                    upcomingDetail.id,
                  );
                  setUpcomingDetail(null);
                }}
              >
                Start Session
              </Button>
              <Button
                variant="danger"
                fullWidth
                onClick={async () => {
                  await cancelScheduledSession(
                    {
                      ownerUserId: accountCtx.ownerUserId,
                      deviceId: accountCtx.deviceId,
                    },
                    upcomingDetail.id,
                  );
                  setUpcomingDetail(null);
                }}
              >
                Cancel Scheduled
              </Button>
            </div>
          </div>
        ) : null}
      </ResponsiveModalOrSheet>

      {/* Cover Cropper Modal */}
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
            await createOrUpdateDog(
              {
                ownerUserId: accountCtx.ownerUserId,
                deviceId: accountCtx.deviceId,
              },
              {
                id: dog.id,
                name: dog.name,
                breed: dog.breed,
                sex: dog.sex,
                ownershipGroup: dog.ownershipGroup,
                dateOfBirthIso: dog.dateOfBirthIso,
                ageYearsOverride: dog.ageYearsOverride,
                isMemorial: dog.isMemorial,
                coverBlob: blob,
              },
            );
          }}
        />
      ) : null}
    </div>
  );
}
