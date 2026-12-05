"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import {
  type AnalyticsDateRange,
  filterByOriginalDateRange,
  sortByOriginalDate,
} from "@/core/domain/counting";
import {
  formatDurationCompact,
  formatRegionalDate,
  formatRegionalTime,
} from "@/core/domain/datetime";
import { hasTrainerPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import {
  TimePeriodSheet,
  formatTimePeriodLabel,
} from "@/features/analytics/UlvenikCharts";
import { DogPickerSheet } from "@/features/dogs/DogPickerSheet";

type DogScopeFilter = "all" | "my_dogs" | "client_dogs";

/**
 * Approved Cross-Dog Training Landing (Bottom Nav Training v22):
 * Compact header + cropped mountain watermark -> Record Session -> Strength & Conditioning
 * -> Conditional Continue Draft -> Live Search -> Filters & Sort -> Compact Cards.
 */
export function TrainingLandingView() {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const trainerEnabled = hasTrainerPack(accountCtx.entitlements);

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dogs, sessions, skills, exercises] = await Promise.all([
      db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
      db.sessions.filter((s) => !s.isDeleted).toArray(),
      db.skills.filter((sk) => !sk.isDeleted).toArray(),
      db.exercises.filter((ex) => !ex.isDeleted).toArray(),
    ]);
    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      sessions,
      skills,
      exercises,
      nowIso: new Date().toISOString(),
    };
  }, []);

  const [search, setSearch] = useState("");
  const [dogScope, setDogScope] = useState<DogScopeFilter>("all");
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>("lifetime");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);
  const [scPickerOpen, setScPickerOpen] = useState(false);
  const [draftPickerOpen, setDraftPickerOpen] = useState(false);

  const dogs = snapshot?.dogs ?? [];
  const allSessions = snapshot?.sessions ?? [];
  const skills = snapshot?.skills ?? [];
  const exercises = snapshot?.exercises ?? [];
  const now = snapshot ? new Date(snapshot.nowIso) : null;
  const dateFmt = accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY";
  const timeFmt = accountCtx.account?.regional.timeFormat ?? "24h";
  const tzIana = accountCtx.account?.regional.timeZoneIana ?? "UTC";

  const dogMap = new Map(dogs.map((d) => [d.id, d]));
  const skillNameMap = new Map(skills.map((sk) => [sk.id, sk.name]));
  const exNameMap = new Map(exercises.map((ex) => [ex.id, ex.name]));

  // Active drafts for accessible dogs (sorted most recently edited first)
  const drafts = allSessions
    .filter((s) => {
      if (!s.isDraft) return false;
      const dog = dogMap.get(s.dogId);
      if (!dog) return false;
      if (!trainerEnabled && dog.ownershipGroup === "client_dogs") return false;
      return true;
    })
    .sort((a, b) =>
      (b.draftLastEditedAt ?? b.updatedAt).localeCompare(
        a.draftLastEditedAt ?? a.updatedAt,
      ),
    );

  // Completed training sessions scoped cleanly
  const trainingSessions = allSessions.filter(
    (s) => !s.isDraft && !s.isScheduled && s.category === "training",
  );

  const scopedSessions = trainingSessions.filter((s) => {
    const dog = dogMap.get(s.dogId);
    if (!dog) return false;
    if (!trainerEnabled && dog.ownershipGroup === "client_dogs") return false;
    if (dogScope === "my_dogs" && dog.ownershipGroup !== "my_dogs") return false;
    if (dogScope === "client_dogs" && dog.ownershipGroup !== "client_dogs") {
      return false;
    }
    return true;
  });

  const rangedSessions = now
    ? filterByOriginalDateRange(scopedSessions, dateRange, now)
    : scopedSessions;

  const q = search.trim().toLowerCase();
  const searched = rangedSessions.filter((s) => {
    if (!q) return true;
    const dogName = dogMap.get(s.dogId)?.name ?? "";
    const skillNames = s.trainingItems
      .map((item) => skillNameMap.get(item.skillId) ?? item.skillNameSnapshot ?? "")
      .join(" ");
    const exerciseNames = s.trainingItems
      .map((item) =>
        item.exerciseId
          ? (exNameMap.get(item.exerciseId) ?? item.exerciseNameSnapshot ?? "")
          : "",
      )
      .join(" ");
    const hay = `${s.title} ${dogName} ${skillNames} ${exerciseNames} ${s.locationName ?? ""}`.toLowerCase();
    return hay.includes(q);
  });

  const sortedSessions = sortByOriginalDate(searched, sortOrder);

  const handleContinueDraftClick = () => {
    if (drafts.length === 1) {
      router.push(`/sessions/new?draftId=${drafts[0].id}` as Route);
    } else if (drafts.length > 1) {
      setDraftPickerOpen(true);
    }
  };

  const scopeLabel =
    dogScope === "my_dogs"
      ? "My Dogs"
      : dogScope === "client_dogs"
        ? "Client Dogs"
        : "Across all dogs";

  return (
    <Container preset="workspace" className="space-y-6">
      {/* Compact Header with Right-Cropped Muted Green Mountain Mark (Bottom Nav Training p. 7) */}
      <div className="relative overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-5 py-5 sm:px-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -end-8 -top-3 select-none opacity-25 dark:opacity-30"
        >
          <BrandLogo
            variant="mountain_svg"
            tone="auto"
            width={220}
            height={98}
            className="h-[92px] w-auto text-[var(--accent-primary)]"
          />
        </div>

        <div className="relative z-10">
          <h1 className="font-barlow text-[32px] font-extrabold uppercase leading-none text-[var(--text-primary)] sm:text-[38px]">
            Training Sessions
          </h1>
          <p className="mt-1.5 font-inter text-[13px] text-[var(--text-secondary)]">
            {scopeLabel}
          </p>
        </div>
      </div>

      {/* Action Stack: Record Session -> S&C -> Conditional Continue Draft */}
      <div className="space-y-3">
        <Link
          href={"/sessions/new?category=training" as Route}
          className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[12px] bg-[var(--accent-primary)] px-6 font-inter text-[14px] font-medium text-[var(--text-on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)]"
        >
          <UlvenikIcon action="action.recordSession" size={19} />
          <span>Record Session</span>
        </Link>

        <Button
          variant="secondary"
          actionIcon="module.sc"
          fullWidth
          onClick={() => setScPickerOpen(true)}
        >
          Strength &amp; Conditioning
        </Button>

        {drafts.length > 0 ? (
          <Button
            variant="secondary"
            actionIcon="action.play"
            fullWidth
            onClick={handleContinueDraftClick}
          >
            Continue Draft
          </Button>
        ) : null}
      </div>

      {/* Live Search (No Microphone!) */}
      <div className="relative">
        <UlvenikIcon
          action="action.search"
          size={17}
          className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search sessions, dogs or skills..."
          aria-label="Search sessions, dogs or skills"
          className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] pe-4 ps-10 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none md:text-[14px]"
        />
      </div>

      {/* Scope Pills + Date Range Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "All Dogs" },
              { id: "my_dogs", label: "My Dogs" },
              ...(trainerEnabled
                ? [{ id: "client_dogs", label: "Client Dogs" } as const]
                : []),
            ] as ReadonlyArray<{ id: DogScopeFilter; label: string }>
          ).map((chip) => {
            const active = dogScope === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setDogScope(chip.id)}
                className={`min-h-[38px] rounded-[10px] border px-3.5 font-inter text-[13px] font-medium transition-colors ${
                  active
                    ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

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
          <span>Date Range · {formatTimePeriodLabel(dateRange)}</span>
        </button>
      </div>

      {/* Recent Sessions Header + Sort Control */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Recent Sessions
          </h2>

          <button
            type="button"
            onClick={() =>
              setSortOrder((prev) => (prev === "newest" ? "oldest" : "newest"))
            }
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[12px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
          >
            <UlvenikIcon action="action.sort" size={14} />
            <span>
              {sortOrder === "newest" ? "Newest First" : "Oldest First"}
            </span>
          </button>
        </div>

        {sortedSessions.length === 0 ? (
          <EmptyState
            icon="training"
            title="No Recent Sessions"
            description="Start a training session or clear your current filters to view saved sessions."
          />
        ) : (
          <div className="space-y-2.5">
            {sortedSessions.map((session) => {
              const dog = dogMap.get(session.dogId);
              const rates = session.trainingItems
                .map((i) => i.successRatePercent)
                .filter((r): r is number => typeof r === "number");
              const avgSuccess =
                rates.length > 0
                  ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length)
                  : null;

              return (
                <Link
                  key={session.id}
                  href={`/sessions/${session.id}` as Route}
                  className="block"
                >
                  <Card
                    interactive
                    padding="sm"
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                        {session.title}
                      </p>
                      <p className="mt-0.5 truncate font-inter text-[12px] text-[var(--text-muted)]">
                        {dog?.name ?? "Dog"} ·{" "}
                        {formatRegionalDate(session.originalDate, dateFmt, tzIana)}{" "}
                        · {formatRegionalTime(session.originalDate, timeFmt, tzIana)}
                        {session.durationSeconds > 0
                          ? ` · ${formatDurationCompact(session.durationSeconds)}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      {avgSuccess !== null ? (
                        <span className="rounded-full bg-[var(--accent-primary)]/18 px-2.5 py-0.5 font-inter text-[12px] font-medium text-[var(--accent-mint)]">
                          {avgSuccess}%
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
      </div>

      {/* Select Time Period Sheet */}
      <TimePeriodSheet
        open={periodSheetOpen}
        onClose={() => setPeriodSheetOpen(false)}
        value={dateRange}
        onChange={setDateRange}
      />

      {/* S&C Dog Picker Sheet */}
      <DogPickerSheet
        open={scPickerOpen}
        onClose={() => setScPickerOpen(false)}
        dogs={dogs}
        title="Strength & Conditioning — Select Dog"
        onSelectDog={(dog) => {
          router.push(`/dogs/${dog.id}?tab=sc` as Route);
        }}
      />

      {/* Multiple Drafts Picker Sheet (Newest Edited First) */}
      <ResponsiveModalOrSheet
        open={draftPickerOpen}
        onClose={() => setDraftPickerOpen(false)}
        title="Choose a Draft"
      >
        <div className="space-y-2.5">
          {drafts.map((d) => {
            const dogName = dogMap.get(d.dogId)?.name ?? "Dog";
            return (
              <Link
                key={d.id}
                href={`/sessions/new?draftId=${d.id}` as Route}
                onClick={() => setDraftPickerOpen(false)}
                className="flex min-h-[54px] items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2.5 hover:border-[var(--accent-moss)]"
              >
                <div className="min-w-0">
                  <p className="truncate font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                    {d.title}
                  </p>
                  <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                    {dogName} · {d.category === "sc" ? "S&C" : "Training"}
                  </p>
                </div>
                <UlvenikIcon
                  action="action.details"
                  size={16}
                  className="text-[var(--text-muted)]"
                />
              </Link>
            );
          })}
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
