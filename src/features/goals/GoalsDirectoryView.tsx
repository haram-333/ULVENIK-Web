"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { GoalRecord } from "@/core/db/schema";
import { formatRegionalDate } from "@/core/domain/datetime";
import {
  GOAL_CATEGORIES,
  evaluateGoalLiveProgress,
  formatGoalCategoryLabel,
  normalizeGoalLinkedRefs,
  resolveGoalStatus,
} from "@/core/domain/goals";
import { hasSportPack, hasTrainerPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "@/features/dogs/DogPhoto";
import { DogPickerSheet } from "@/features/dogs/DogPickerSheet";

type GoalStatusFilter = "all" | "active" | "completed" | "overdue";
type GoalSortMode = "due_date" | "created" | "updated" | "alpha" | "priority";

const PRIORITY_RANK: Record<string, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * Unified Goals Directory (`Dogs & Goals COMPLETE pp. 1-2`):
 * - Back arrow + Dog switcher + Search + Sort + Filters
 * - Strictly 3 clickable status summary cards (Active Goals | Completed | Overdue)
 * - ZERO duplicate All/Active/Completed/Overdue pill row; `View All` beside heading resets filter
 */
export function GoalsDirectoryView({
  initialDogId,
  initialStatusFilter = "all",
}: {
  initialDogId?: string | null;
  initialStatusFilter?: GoalStatusFilter;
}) {
  const accountCtx = useActiveAccountContext();
  const trainerEnabled = hasTrainerPack(accountCtx.entitlements);
  const sportEnabled = hasSportPack(accountCtx.entitlements);
  const dateFmt = accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY";
  const tzIana = accountCtx.account?.regional.timeZoneIana ?? "UTC";

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dogs, goals, sessions, healthRecords, mediaItems] = await Promise.all([
      db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
      db.goals.filter((g) => !g.isDeleted).toArray(),
      db.sessions.filter((s) => !s.isDeleted).toArray(),
      db.healthRecords.filter((h) => !h.isDeleted).toArray(),
      db.mediaItems.filter((m) => !m.isDeleted).toArray(),
    ]);
    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      goals,
      sessions,
      healthRecords,
      mediaItems,
      todayIso: new Date().toISOString(),
    };
  }, []);

  const [selectedDogId, setSelectedDogId] = useState<string>(initialDogId ?? "all");
  const [statusFilter, setStatusFilter] =
    useState<GoalStatusFilter>(initialStatusFilter);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [methodFilter, setMethodFilter] = useState<"all" | "automatic" | "manual">(
    "all",
  );
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<GoalSortMode>("updated");

  const [dogPickerOpen, setDogPickerOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);

  const visibleDogs = (snapshot?.dogs ?? []).filter(
    (d) => trainerEnabled || d.ownershipGroup === "my_dogs",
  );
  const dogMap = new Map(visibleDogs.map((d) => [d.id, d]));
  const scopedDog = selectedDogId !== "all" ? (dogMap.get(selectedDogId) ?? null) : null;

  const now = snapshot ? new Date(snapshot.todayIso) : new Date();
  const scopedGoalsAll = (snapshot?.goals ?? []).filter((g) => {
    const dog = dogMap.get(g.dogId);
    if (!dog) return false;
    if (scopedDog && g.dogId !== scopedDog.id) return false;
    return true;
  });

  const nonArchivedGoals = scopedGoalsAll.filter((g) => !g.isArchived);

  const activeCount = nonArchivedGoals.filter((g) => {
    const st = resolveGoalStatus(g, now);
    return st === "active" || st === "overdue" || st === "paused";
  }).length;
  const completedCount = nonArchivedGoals.filter(
    (g) => resolveGoalStatus(g, now) === "completed",
  ).length;
  const overdueCount = nonArchivedGoals.filter(
    (g) => resolveGoalStatus(g, now) === "overdue",
  ).length;

  const q = search.trim().toLowerCase();
  const filteredGoals = scopedGoalsAll
    .filter((g) => {
      if (showArchived) {
        if (!g.isArchived) return false;
      } else {
        if (g.isArchived) return false;
      }

      const st = resolveGoalStatus(g, now);
      if (statusFilter === "active" && st !== "active" && st !== "overdue" && st !== "paused") {
        return false;
      }
      if (statusFilter === "completed" && st !== "completed") return false;
      if (statusFilter === "overdue" && st !== "overdue") return false;

      if (categoryFilter !== "all" && (g.category ?? "training") !== categoryFilter) {
        return false;
      }
      if (methodFilter === "automatic" && !g.autoTrackQualifyingSessions) {
        return false;
      }
      if (methodFilter === "manual" && g.autoTrackQualifyingSessions) {
        return false;
      }

      if (q) {
        const refLabels = normalizeGoalLinkedRefs(g)
          .map((r) => r.labelSnapshot ?? "")
          .join(" ");
        const hay = `${g.title} ${g.description ?? ""} ${formatGoalCategoryLabel(g)} ${g.notes ?? ""} ${refLabels}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a: GoalRecord, b: GoalRecord) => {
      if (sortMode === "alpha") return a.title.localeCompare(b.title);
      if (sortMode === "created") return b.createdAt.localeCompare(a.createdAt);
      if (sortMode === "due_date") {
        const da = a.dueDateIso ?? "9999-12-31";
        const db = b.dueDateIso ?? "9999-12-31";
        return da.localeCompare(db);
      }
      if (sortMode === "priority") {
        return (
          (PRIORITY_RANK[b.priority ?? ""] ?? 0) -
          (PRIORITY_RANK[a.priority ?? ""] ?? 0)
        );
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });

  const hasAnyFilterActive =
    statusFilter !== "all" ||
    categoryFilter !== "all" ||
    methodFilter !== "all" ||
    showArchived ||
    search.trim() !== "";

  const newGoalHref = (
    scopedDog ? `/goals/new?dogId=${scopedDog.id}` : "/goals/new"
  ) as Route;

  return (
    <Container preset="workspace" className="space-y-6 pb-12">
      {/* Header: Back arrow + Goals + + Add Goal */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={(scopedDog ? `/dogs/${scopedDog.id}` : "/home") as Route}
            aria-label="Back"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>
          <div>
            <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
              Goals
            </h1>
            <p className="mt-1 font-inter text-[13px] text-[var(--text-secondary)]">
              Track everything you&apos;re working towards with your dogs.
            </p>
          </div>
        </div>

        <Link
          href={newGoalHref}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
        >
          <UlvenikIcon action="action.add" size={18} />
          <span>Create Goal</span>
        </Link>
      </div>

      {/* Selected Dog Switcher */}
      {visibleDogs.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setDogPickerOpen(true)}
            className="flex min-h-[48px] flex-1 items-center justify-between gap-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 py-2.5 text-left hover:border-[var(--accent-moss)]"
          >
            <div className="flex min-w-0 items-center gap-3">
              {scopedDog ? (
                <DogPhoto
                  mediaId={scopedDog.thumbnailMediaId}
                  alt={scopedDog.name}
                  className="h-9 w-9 shrink-0 rounded-[8px]"
                  iconSize={16}
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]">
                  <UlvenikIcon action="nav.dogs" size={17} />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate font-inter text-[14px] font-semibold">
                  {scopedDog ? scopedDog.name : "All Dogs"}
                </p>
                <p className="font-inter text-[11px] text-[var(--text-muted)]">
                  {scopedDog
                    ? scopedDog.ownershipGroup === "client_dogs"
                      ? "Client Dog"
                      : "My Dog"
                    : "Showing goals across all accessible dogs"}
                </p>
              </div>
            </div>
            <span className="shrink-0 whitespace-nowrap font-inter text-[12px] font-medium text-[var(--accent-mint)]">
              Switch Dog
            </span>
          </button>

          {scopedDog ? (
            <button
              type="button"
              onClick={() => setSelectedDogId("all")}
              className="min-h-[48px] rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 font-inter text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              All Dogs
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Strictly 3 Clickable Status Summary Cards (Active Goals | Completed | Overdue) */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        {(
          [
            { id: "active", label: "Active Goals", count: activeCount },
            { id: "completed", label: "Completed", count: completedCount },
            { id: "overdue", label: "Overdue", count: overdueCount },
          ] as const
        ).map((card) => {
          const selected = statusFilter === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === card.id ? "all" : card.id))
              }
              className={`flex flex-col items-center justify-center rounded-[16px] border px-3 py-4 text-center transition-colors ${
                selected
                  ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18"
                  : "border-[var(--border-hairline)] bg-[var(--bg-section)] hover:border-[var(--accent-moss)]"
              }`}
            >
              <span className="font-barlow text-[26px] font-extrabold leading-none text-[var(--text-primary)] sm:text-[30px]">
                {card.count}
              </span>
              <span className="mt-1.5 font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                {card.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live Search + Category / Method / Archived Filters + Sort */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <UlvenikIcon
              action="action.search"
              size={17}
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search goals..."
              aria-label="Search goals"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] pe-4 ps-10 text-[14px]"
            />
          </div>

          <button
            type="button"
            onClick={() => setSortOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 font-inter text-[13px] font-medium hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.sort" size={15} />
            <span>Sort</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Category filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[40px] min-w-0 flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[12px] sm:flex-none"
          >
            <option value="all">All Categories</option>
            {GOAL_CATEGORIES.filter((c) => !c.sportOnly || sportEnabled).map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Tracking method filter"
            value={methodFilter}
            onChange={(e) =>
              setMethodFilter(e.target.value as "all" | "automatic" | "manual")
            }
            className="min-h-[40px] min-w-0 flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[12px] sm:flex-none"
          >
            <option value="all">Automatic &amp; Manual</option>
            <option value="automatic">Automatic Only</option>
            <option value="manual">Manual Only</option>
          </select>

          <button
            type="button"
            onClick={() => setShowArchived((p) => !p)}
            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-[10px] border px-3.5 font-inter text-[12px] font-medium ${
              showArchived
                ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15 text-[var(--accent-mint)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
            }`}
          >
            {showArchived ? "Viewing Archived" : "Archived"}
          </button>
        </div>
      </div>

      {/* List Heading + `View All` link to reset filters */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            {statusFilter === "active"
              ? "Active Goals"
              : statusFilter === "completed"
                ? "Completed Goals"
                : statusFilter === "overdue"
                  ? "Overdue Goals"
                  : showArchived
                    ? "Archived Goals"
                    : "All Goals"}
          </h2>

          {hasAnyFilterActive ? (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setCategoryFilter("all");
                setMethodFilter("all");
                setShowArchived(false);
                setSearch("");
              }}
              className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
            >
              View All
            </button>
          ) : null}
        </div>

        {nonArchivedGoals.length === 0 && !showArchived ? (
          <EmptyState
            icon="goals"
            title="Start Working Towards Your Next Achievement"
            description="Create goals for training, health, competitions or personal milestones and track your progress as your dog develops."
            action={
              <Link
                href={newGoalHref}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
              >
                <UlvenikIcon action="action.add" size={18} />
                <span>Create Your First Goal</span>
              </Link>
            }
          />
        ) : filteredGoals.length === 0 ? (
          <EmptyState
            icon="goals"
            title="No Matching Goals"
            description="Adjust your search or clear active filters to view your goals."
          />
        ) : (
          <div className="space-y-3">
            {filteredGoals.map((goal) => {
              const dog = dogMap.get(goal.dogId);
              const status = resolveGoalStatus(goal, now);
              const progress = evaluateGoalLiveProgress({
                goal,
                sessions: snapshot?.sessions ?? [],
                healthRecords: snapshot?.healthRecords ?? [],
                mediaItems: snapshot?.mediaItems ?? [],
              });

              return (
                <Link
                  key={goal.id}
                  href={`/goals/${goal.id}` as Route}
                  className="block"
                >
                  <Card interactive padding="md" className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]">
                          <UlvenikIcon action="module.goals" size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                            {goal.title}
                          </p>
                          <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                            {dog?.name ?? "Dog"} · {formatGoalCategoryLabel(goal)} ·{" "}
                            {goal.autoTrackQualifyingSessions ? "Automatic" : "Manual"}
                            {goal.priority ? ` · ${goal.priority.toUpperCase()}` : ""}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 font-inter text-[11px] font-medium capitalize ${
                          status === "completed"
                            ? "bg-[var(--accent-primary)]/20 text-[var(--accent-mint)]"
                            : status === "overdue"
                              ? "bg-[var(--danger-fill)]/25 text-[var(--danger-text)]"
                              : "bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {status}
                      </span>
                    </div>

                    {!progress.isOpenEndedWithoutProgressBar &&
                    progress.targetCount !== null ? (
                      <div className="space-y-1.5">
                        <div className="flex justify-between font-inter text-[12px] text-[var(--text-secondary)]">
                          <span>
                            {progress.currentCount} / {progress.targetCount}{" "}
                            {progress.unitLabel}
                          </span>
                          <span>{progress.percent ?? 0}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                          <div
                            style={{ width: `${progress.percent ?? 0}%` }}
                            className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300 ease-out"
                          />
                        </div>
                      </div>
                    ) : null}

                    {goal.dueDateIso ? (
                      <p className="font-inter text-[12px] text-[var(--text-muted)]">
                        Due: {formatRegionalDate(goal.dueDateIso, dateFmt, tzIana)}
                      </p>
                    ) : null}
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <DogPickerSheet
        open={dogPickerOpen}
        onClose={() => setDogPickerOpen(false)}
        dogs={visibleDogs}
        selectedDogId={scopedDog?.id}
        onSelectDog={(dog) => setSelectedDogId(dog.id)}
      />

      <ResponsiveModalOrSheet
        open={sortOpen}
        onClose={() => setSortOpen(false)}
        title="Sort Goals"
      >
        <div className="space-y-2">
          {(
            [
              { id: "updated", label: "Recently Updated" },
              { id: "due_date", label: "Due Date" },
              { id: "created", label: "Date Created" },
              { id: "alpha", label: "Alphabetical (A–Z)" },
              { id: "priority", label: "Priority" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setSortMode(opt.id);
                setSortOpen(false);
              }}
              className={`flex min-h-[46px] w-full items-center justify-between rounded-[12px] border px-4 font-inter text-[14px] ${
                sortMode === opt.id
                  ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
              }`}
            >
              <span>{opt.label}</span>
              {sortMode === opt.id ? (
                <UlvenikIcon
                  action="action.completed"
                  size={17}
                  className="text-[var(--accent-mint)]"
                />
              ) : null}
            </button>
          ))}
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
