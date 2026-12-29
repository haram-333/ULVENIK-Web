"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { DogSex } from "@/core/db/schema";
import { formatDogAgeLabel } from "@/core/domain/datetime";
import {
  allowedDogOwnershipGroups,
  type DogOwnershipGroup,
} from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { filterAndSortDogs } from "@/core/repositories/dogs-repository";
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
import { DogPhoto } from "./DogPhoto";

export function DogsDirectoryView() {
  const accountCtx = useActiveAccountContext();
  const allowedGroups = allowedDogOwnershipGroups(accountCtx.entitlements);
  const showClientTab = allowedGroups.includes("client_dogs");

  const { dogsViewMode, setDogsViewMode } = useWorkspaceStore();
  const [ownershipTab, setOwnershipTab] =
    useState<DogOwnershipGroup>("my_dogs");
  const [search, setSearch] = useState("");
  const [breedFilter, setBreedFilter] = useState("");
  const [sexFilter, setSexFilter] = useState<DogSex | "all">("all");
  const [sortMode, setSortMode] = useState<"alphabetical" | "recent">(
    "alphabetical",
  );
  const [filterOpen, setFilterOpen] = useState(false);
  const scopeTabListRef = useRef<HTMLDivElement | null>(null);
  const scopeIndicatorRef = useRef<HTMLSpanElement | null>(null);
  const viewGroupRef = useRef<HTMLDivElement | null>(null);
  const viewIndicatorRef = useRef<HTMLSpanElement | null>(null);

  const data = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [allDogs, sessions] = await Promise.all([
      db.dogs.filter((d) => !d.isDeleted).toArray(),
      db.sessions.filter((s) => !s.isDeleted && !s.isDraft).toArray(),
    ]);
    return { allDogs, sessions };
  }, []);

  const allDogs = useMemo(() => data?.allDogs ?? [], [data?.allDogs]);
  const archivedCount = allDogs.filter((d) => d.isArchived).length;

  const recentActivityMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of data?.sessions ?? []) {
      const prev = map.get(s.dogId);
      if (!prev || s.originalDate > prev) map.set(s.dogId, s.originalDate);
    }
    return map;
  }, [data?.sessions]);

  const activeScope: DogOwnershipGroup =
    showClientTab && ownershipTab === "client_dogs" ? "client_dogs" : "my_dogs";

  useSlidingIndicator(scopeTabListRef, scopeIndicatorRef, activeScope, [showClientTab]);
  useSlidingIndicator(viewGroupRef, viewIndicatorRef, dogsViewMode);

  const availableBreeds = useMemo(() => {
    const set = new Set<string>();
    for (const d of allDogs) {
      if (!d.isArchived && d.ownershipGroup === activeScope && d.breed.trim()) {
        set.add(d.breed.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allDogs, activeScope]);

  const filteredDogs = useMemo(
    () =>
      filterAndSortDogs(allDogs, {
        ownershipGroup: activeScope,
        search,
        breed: breedFilter,
        sex: sexFilter,
        sort: sortMode,
        recentActivityMap,
      }),
    [
      allDogs,
      activeScope,
      search,
      breedFilter,
      sexFilter,
      sortMode,
      recentActivityMap,
    ],
  );

  const hasFilters = Boolean(breedFilter || sexFilter !== "all" || sortMode !== "alphabetical");

  return (
    <Container preset="workspace" className="space-y-5">
      {/* Header Row: Title Dogs + Archive Link + Add Dog */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="font-barlow text-[34px] font-extrabold uppercase leading-none text-[var(--text-primary)]">
            Dogs
          </h1>
          {archivedCount > 0 ? (
            <Link
              href="/dogs/archived"
              className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2.5 py-1 font-inter text-[12px] text-[var(--text-secondary)] hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
            >
              Archived ({archivedCount})
            </Link>
          ) : null}
        </div>

        <Link
          href="/dogs/new"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-4 font-inter text-[14px] font-medium text-[var(--text-on-accent)] transition-all duration-150 hover:bg-[var(--accent-primary-hover)] active:scale-[0.98]"
        >
          <UlvenikIcon action="action.add" size={18} />
          <span>Add Dog</span>
        </Link>
      </div>

      {/* My Dogs / Client Dogs Switcher (Trainer Pack only — NO Sport Dogs category!) */}
      {showClientTab ? (
        <div
          ref={scopeTabListRef}
          role="tablist"
          aria-label="Dog Workspace Scope"
          className="relative inline-flex rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] p-1"
        >
          <span
            ref={scopeIndicatorRef}
            aria-hidden="true"
            className="ulv-sliding-indicator pointer-events-none absolute inset-y-1 start-0 rounded-[9px] bg-[var(--accent-primary)] opacity-0 shadow-xs"
          />
          {[
            { id: "my_dogs" as const, label: "My Dogs" },
            { id: "client_dogs" as const, label: "Client Dogs" },
          ].map((tab) => {
            const active = activeScope === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                data-sliding-item={tab.id}
                aria-selected={active}
                onClick={() => setOwnershipTab(tab.id)}
                className={`relative z-10 min-h-[38px] cursor-pointer rounded-[9px] px-4 font-inter text-[13px] font-medium transition-colors duration-200 active:scale-[0.97] ${
                  active
                    ? "text-[var(--text-on-accent)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Sticky Search, Filter & View Controls */}
      <div className="sticky top-[68px] z-20 -mx-4 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 md:-mx-10 md:px-10 lg:-mx-12 lg:px-12">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-0 flex-1 basis-full sm:basis-auto sm:min-w-[220px]">
            <UlvenikIcon
              action="action.search"
              size={17}
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dogs or breed"
              aria-label="Search dogs or breed"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] pe-3.5 ps-10 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none md:text-[14px]"
            />
          </div>

          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border px-3.5 font-inter text-[13px] font-medium transition-all duration-150 active:scale-[0.97] ${
              hasFilters
                ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15 text-[var(--accent-mint)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
            }`}
          >
            <UlvenikIcon action="action.sort" size={16} />
            <span>Filter &amp; Sort</span>
          </button>

          {/* List View / Card View Toggle */}
          <div
            ref={viewGroupRef}
            role="group"
            aria-label="Layout view"
            className="relative inline-flex rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] p-1"
          >
            <span
              ref={viewIndicatorRef}
              aria-hidden="true"
              className="ulv-sliding-indicator pointer-events-none absolute inset-y-1 start-0 rounded-[8px] bg-[var(--accent-primary)] opacity-0 shadow-xs"
            />
            <button
              type="button"
              data-sliding-item="list"
              aria-label="List view"
              aria-pressed={dogsViewMode === "list"}
              onClick={() => setDogsViewMode("list")}
              className={`relative z-10 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] transition-colors duration-200 active:scale-[0.94] ${
                dogsViewMode === "list"
                  ? "text-[var(--text-on-accent)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <UlvenikIcon action="view.list" size={18} />
            </button>
            <button
              type="button"
              data-sliding-item="card"
              aria-label="Card view"
              aria-pressed={dogsViewMode === "card"}
              onClick={() => setDogsViewMode("card")}
              className={`relative z-10 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] transition-colors duration-200 active:scale-[0.94] ${
                dogsViewMode === "card"
                  ? "text-[var(--text-on-accent)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <UlvenikIcon action="view.card" size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Dog Directory List / Grid */}
      <AnimatedSwap transitionKey={`${activeScope}-${dogsViewMode}-${filteredDogs.length === 0}`}>
      {filteredDogs.length === 0 ? (
        <EmptyState
          icon="dogs"
          title={
            search || hasFilters
              ? "No Matching Dogs"
              : activeScope === "client_dogs"
                ? "No Client Dogs Yet"
                : "No Dogs Yet"
          }
          description={
            search || hasFilters
              ? "Try clearing your search or filters."
              : "Add your dog to begin recording sessions, conditioning, health logs, and timeline milestones."
          }
          action={
            search || hasFilters ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch("");
                  setBreedFilter("");
                  setSexFilter("all");
                  setSortMode("alphabetical");
                }}
              >
                Clear Filters
              </Button>
            ) : (
              <Link
                href="/dogs/new"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
              >
                <UlvenikIcon action="action.add" size={18} />
                <span>Add Dog</span>
              </Link>
            )
          }
        />
      ) : dogsViewMode === "list" ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filteredDogs.map((dog) => {
            const ageStr = formatDogAgeLabel(
              dog.dateOfBirthIso,
              dog.ageYearsOverride,
            );
            const sexStr =
              dog.sex === "male"
                ? "Male"
                : dog.sex === "female"
                  ? "Female"
                  : "Unknown";
            const metaLine = [dog.breed || "Mixed", ageStr, sexStr].join(" · ");

            return (
              <Link key={dog.id} href={`/dogs/${dog.id}` as Route} className="block">
                <Card interactive padding="sm" className="flex items-center gap-3.5">
                  <DogPhoto
                    mediaId={dog.thumbnailMediaId}
                    alt={dog.name}
                    className="h-14 w-14 shrink-0 rounded-[12px]"
                    iconSize={22}
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-inter text-[16px] font-semibold text-[var(--text-primary)]">
                      {dog.name}
                    </h2>
                    <p className="mt-0.5 truncate font-inter text-[13px] text-[var(--text-secondary)]">
                      {metaLine}
                    </p>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredDogs.map((dog) => {
            const ageStr = formatDogAgeLabel(
              dog.dateOfBirthIso,
              dog.ageYearsOverride,
            );
            const sexStr =
              dog.sex === "male"
                ? "Male"
                : dog.sex === "female"
                  ? "Female"
                  : "Unknown";
            const metaLine = [dog.breed || "Mixed", ageStr, sexStr].join(" · ");

            return (
              <Link key={dog.id} href={`/dogs/${dog.id}` as Route} className="block">
                <div className="group relative h-[210px] w-full overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-section)] transition-colors hover:border-[var(--accent-moss)]">
                  <DogPhoto
                    mediaId={dog.coverMediaId ?? dog.thumbnailMediaId}
                    alt={dog.name}
                    shape="wide"
                    className="h-full w-full"
                    iconSize={36}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4">
                    <h2 className="truncate font-barlow text-[24px] font-extrabold uppercase leading-none text-[#F0ECE4]">
                      {dog.name}
                    </h2>
                    <p className="mt-1 truncate font-inter text-[12px] text-[#F0ECE4]/80">
                      {metaLine}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
      </AnimatedSwap>

      {/* Filter & Sort Sheet/Modal */}
      <ResponsiveModalOrSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filter & Sort Dogs"
      >
        <div className="space-y-5">
          <div className="space-y-1.5">
            <label
              htmlFor="dog-filter-breed"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Breed
            </label>
            <select
              id="dog-filter-breed"
              value={breedFilter}
              onChange={(e) => setBreedFilter(e.target.value)}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
            >
              <option value="">All Breeds</option>
              {availableBreeds.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Sex
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: "all", label: "All" },
                  { value: "male", label: "Male" },
                  { value: "female", label: "Female" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSexFilter(opt.value)}
                  className={`min-h-[40px] rounded-[10px] border font-inter text-[13px] font-medium ${
                    sexFilter === opt.value
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Sort Order
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {[
                { value: "alphabetical" as const, label: "Alphabetical (A–Z)" },
                { value: "recent" as const, label: "Most Recently Active" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSortMode(opt.value)}
                  className={`min-h-[42px] rounded-[10px] border font-inter text-[13px] font-medium ${
                    sortMode === opt.value
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-between">
            <Button
              variant="ghost"
              onClick={() => {
                setBreedFilter("");
                setSexFilter("all");
                setSortMode("alphabetical");
              }}
            >
              Clear Filters
            </Button>
            <Button variant="primary" onClick={() => setFilterOpen(false)}>
              Apply
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
