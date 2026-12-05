"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import {
  sortByOriginalDate,
} from "@/core/domain/counting";
import { formatDurationCompact } from "@/core/domain/datetime";
import {
  buildTimelineEntries,
  formatEntryDateDisplay,
  groupEntriesByTimelineSection,
  isIsoInTimelinePeriod,
  type TimelineCategoryKey,
  type TimelineEntry,
  type TimelinePeriodPreset,
} from "@/core/domain/timeline";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveTimelineEvent,
  recordRecentlyViewedItem,
  toggleTimelineEventFavourite,
} from "@/core/repositories/timeline-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import {
  ALL_DOGS_SCOPE,
  AddRecordChooserModal,
  TimelineDogScopeBanner,
} from "./TimelineShared";

const CATEGORY_OPTIONS: readonly {
  readonly key: TimelineCategoryKey;
  readonly label: string;
}[] = [
  { key: "training", label: "Training" },
  { key: "sc", label: "S&C" },
  { key: "health", label: "Health" },
  { key: "goal", label: "Goals" },
  { key: "milestone", label: "Milestones" },
  { key: "competition", label: "Sport" },
];

const PERIOD_OPTIONS: readonly {
  readonly key: TimelinePeriodPreset;
  readonly label: string;
}[] = [
  { key: "lifetime", label: "Lifetime" },
  { key: "this_year", label: "This Year" },
  { key: "last_6_months", label: "Last 6 Months" },
  { key: "this_month", label: "This Month" },
  { key: "custom", label: "Custom" },
];

export function TimelineMainView() {
  const sp = useSearchParams();
  const initialDogParam = sp.get("dogId");
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const [scopeOverride, setScopeOverride] = useState<string | null>(initialDogParam);
  const [query, setQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  // Committed Filter state
  const [selectedCategories, setSelectedCategories] = useState<TimelineCategoryKey[]>([]);
  const [period, setPeriod] = useState<TimelinePeriodPreset>("lifetime");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [mediaOnly, setMediaOnly] = useState(false);

  // Draft Filter modal state
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftCategories, setDraftCategories] = useState<TimelineCategoryKey[]>([]);
  const [draftPeriod, setDraftPeriod] = useState<TimelinePeriodPreset>("lifetime");
  const [draftCustomStart, setDraftCustomStart] = useState("");
  const [draftCustomEnd, setDraftCustomEnd] = useState("");
  const [draftMediaOnly, setDraftMediaOnly] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [
      dogs,
      sessions,
      healthRecords,
      goals,
      competitions,
      annotations,
      mediaItems,
      rewards,
      equipment,
    ] = await Promise.all([
      db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
      db.sessions.filter((s) => !s.isDeleted).toArray(),
      db.healthRecords.filter((h) => !h.isDeleted).toArray(),
      db.goals.filter((g) => !g.isDeleted).toArray(),
      db.competitions.filter((c) => !c.isDeleted).toArray(),
      db.timelineAnnotations.filter((a) => !a.isDeleted).toArray(),
      db.mediaItems.filter((m) => !m.isDeleted).toArray(),
      db.rewards.filter((r) => !r.isDeleted).toArray(),
      db.equipment.filter((e) => !e.isDeleted).toArray(),
    ]);

    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      sessions,
      healthRecords,
      goals,
      competitions,
      annotations,
      mediaItems,
      rewards,
      equipment,
      nowIso: new Date().toISOString(),
    };
  }, []);

  const dogs = snapshot?.dogs ?? [];
  const activeScope = scopeOverride ?? dogs[0]?.id ?? ALL_DOGS_SCOPE;
  const resolvedDogId =
    activeScope === ALL_DOGS_SCOPE
      ? dogs[0]?.id ?? null
      : dogs.find((d) => d.id === activeScope)?.id ?? dogs[0]?.id ?? null;

  const nowDate = useMemo(
    () => (snapshot ? new Date(snapshot.nowIso) : null),
    [snapshot],
  );

  const allUnarchived = useMemo(() => {
    if (!snapshot) return [];
    const built = buildTimelineEntries({
      dogs: snapshot.dogs,
      sessions: snapshot.sessions,
      healthRecords: snapshot.healthRecords,
      goals: snapshot.goals,
      competitions: snapshot.competitions,
      annotations: snapshot.annotations,
      mediaItems: snapshot.mediaItems,
      rewards: snapshot.rewards,
      equipment: snapshot.equipment,
      sportPackEnabled: sportEnabled,
      includeTimelineArchived: false,
    });
    return built.filter((e) => !e.isTimelineArchived && !e.isOriginalDeleted);
  }, [snapshot, sportEnabled]);

  const scopedTotalCount = useMemo(() => {
    if (activeScope === ALL_DOGS_SCOPE) return allUnarchived.length;
    return allUnarchived.filter((e) => e.dogId === activeScope).length;
  }, [allUnarchived, activeScope]);

  const filteredEntries = useMemo(() => {
    if (!nowDate) return [];
    const q = query.trim().toLowerCase();
    const list = allUnarchived.filter((e) => {
      if (activeScope !== ALL_DOGS_SCOPE && e.dogId !== activeScope) return false;
      if (
        selectedCategories.length > 0 &&
        !selectedCategories.includes(e.categoryKey)
      ) {
        return false;
      }
      if (!isIsoInTimelinePeriod(e.originalDate, period, customStart, customEnd, nowDate)) {
        return false;
      }
      if (mediaOnly && !e.hasPhotoOrVideo) return false;
      if (q && !e.searchableText.includes(q)) return false;
      return true;
    });
    return sortByOriginalDate(list, sortOrder);
  }, [
    allUnarchived,
    activeScope,
    selectedCategories,
    period,
    customStart,
    customEnd,
    mediaOnly,
    query,
    sortOrder,
    nowDate,
  ]);

  const groupedSections = useMemo(() => {
    if (!nowDate) return [];
    return groupEntriesByTimelineSection(
      filteredEntries,
      regional?.timeZoneIana ?? "Europe/London",
      nowDate,
    );
  }, [filteredEntries, regional?.timeZoneIana, nowDate]);

  const activeFilterGroups =
    (selectedCategories.length > 0 ? 1 : 0) +
    (period !== "lifetime" ? 1 : 0) +
    (mediaOnly ? 1 : 0);

  const openFilters = () => {
    setDraftCategories([...selectedCategories]);
    setDraftPeriod(period);
    setDraftCustomStart(customStart);
    setDraftCustomEnd(customEnd);
    setDraftMediaOnly(mediaOnly);
    setFilterOpen(true);
  };

  const applyFilters = () => {
    if (
      draftPeriod === "custom" &&
      draftCustomStart &&
      draftCustomEnd &&
      draftCustomEnd < draftCustomStart
    ) {
      return;
    }
    setSelectedCategories([...draftCategories]);
    setPeriod(draftPeriod);
    setCustomStart(draftCustomStart);
    setCustomEnd(draftCustomEnd);
    setMediaOnly(draftMediaOnly);
    setFilterOpen(false);
  };

  const resetDraftFilters = () => {
    setDraftCategories([]);
    setDraftPeriod("lifetime");
    setDraftCustomStart("");
    setDraftCustomEnd("");
    setDraftMediaOnly(false);
  };

  const clearCommittedFilters = () => {
    setSelectedCategories([]);
    setPeriod("lifetime");
    setCustomStart("");
    setCustomEnd("");
    setMediaOnly(false);
  };

  const ctx = {
    ownerUserId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
  };

  const scopeParam =
    activeScope === ALL_DOGS_SCOPE
      ? ALL_DOGS_SCOPE
      : encodeURIComponent(activeScope);
  const singleDogParam = resolvedDogId
    ? `dogId=${encodeURIComponent(resolvedDogId)}`
    : "";

  const retainedMenuLinks: readonly { label: string; href: string }[] = [
    { label: "Favourites", href: `${APP_ROUTES.timelineFavourites}?dogId=${scopeParam}` },
    { label: "Timeline Archive", href: `${APP_ROUTES.timelineArchive}?dogId=${scopeParam}` },
    { label: "Memories", href: `${APP_ROUTES.timelineMemories}${singleDogParam ? `?${singleDogParam}` : ""}` },
    { label: "Activity Map", href: `${APP_ROUTES.timelineMap}?dogId=${scopeParam}` },
    { label: "Compare", href: `${APP_ROUTES.timelineCompare}${singleDogParam ? `?${singleDogParam}` : ""}` },
    { label: "Smart Collections", href: `${APP_ROUTES.timelineCollections}${singleDogParam ? `?${singleDogParam}` : ""}` },
    { label: "Home Widgets", href: APP_ROUTES.timelineWidgets },
    { label: "Statistics", href: `${APP_ROUTES.timelineStatistics}?dogId=${scopeParam}` },
    { label: "Timeline Export", href: `${APP_ROUTES.timelineExport}${singleDogParam ? `?${singleDogParam}` : ""}` },
    { label: "Calendar", href: `${APP_ROUTES.calendar}${singleDogParam ? `?${singleDogParam}` : ""}` },
  ];

  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tf = regional?.timeFormat ?? "24h";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  const renderCard = (entry: TimelineEntry) => (
    <Card
      key={entry.uid}
      padding="sm"
      className="border-[var(--border-hairline)] bg-[var(--bg-section)] transition-colors hover:border-[var(--accent-moss)]"
    >
      <div className="flex items-start justify-between gap-3 px-4 py-3.5">
        <Link
          href={entry.routeHref as Route}
          onClick={() =>
            recordRecentlyViewedItem(
              accountCtx.ownerUserId,
              entry.title,
              entry.routeHref,
              `${entry.categoryLabel} · ${entry.dogName}`,
              entry.dogId,
            )
          }
          className="flex min-w-0 flex-1 items-start gap-3"
        >
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
            <UlvenikIcon action={entry.iconAction} size={18} />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                {entry.title}
              </p>
              <span className="font-inter text-[12px] text-[var(--text-muted)]">
                · {entry.categoryLabel}
              </span>
              {activeScope === ALL_DOGS_SCOPE ? (
                <span className="font-inter text-[12px] text-[var(--text-secondary)]">
                  · {entry.dogName}
                </span>
              ) : null}
            </div>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              {formatEntryDateDisplay(entry, df, tf, tz)}
              {entry.durationSeconds > 0 &&
              !entry.summaryLine?.includes(formatDurationCompact(entry.durationSeconds))
                ? ` · ${formatDurationCompact(entry.durationSeconds)}`
                : ""}
            </p>
            {entry.summaryLine ? (
              <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                {entry.summaryLine}
              </p>
            ) : null}
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => toggleTimelineEventFavourite(ctx, entry)}
            aria-label={entry.isFavourite ? "Remove from favourites" : "Add to favourites"}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-[10px] transition-colors hover:bg-[var(--bg-elevated)] ${
              entry.isFavourite
                ? "text-[var(--accent-primary)]"
                : "text-[var(--text-muted)]"
            }`}
          >
            <UlvenikIcon
              action={entry.isFavourite ? "state.favouriteFilled" : "state.favourite"}
              size={18}
            />
          </button>
          <button
            type="button"
            onClick={() => archiveTimelineEvent(ctx, entry)}
            aria-label={`Archive ${entry.title}`}
            title="Hide from main Timeline"
            className="rounded-[8px] px-2.5 py-1.5 font-inter text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            Archive
          </button>
        </div>
      </div>
    </Card>
  );

  return (
    <Container preset="workspace" className="space-y-6">
      <SectionHeader
        eyebrow="Journey"
        title="Timeline"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={() => setAddModalOpen(true)}>
              Add Record
            </Button>
            <Button
              type="button"
              variant="secondary"
              aria-label="Timeline menu"
              onClick={() => setMenuOpen(true)}
            >
              Menu
            </Button>
          </div>
        }
      />

      <TimelineDogScopeBanner
        dogs={dogs}
        selectedScope={activeScope}
        onSelectScope={(s) => setScopeOverride(s)}
        allowAllDogs
        showAge
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 py-1.5">
          <UlvenikIcon action="action.search" size={16} className="text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events..."
            className="min-h-[38px] w-full bg-transparent font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="rounded px-2 py-1 font-inter text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              ×
            </button>
          ) : null}
        </div>

        <Button
          type="button"
          variant="secondary"
          onClick={openFilters}
          className="min-h-[42px]"
        >
          Filters{activeFilterGroups > 0 ? ` (${activeFilterGroups})` : ""}
        </Button>

        <Button
          type="button"
          variant="secondary"
          onClick={() => setSortOrder((prev) => (prev === "newest" ? "oldest" : "newest"))}
          className="min-h-[42px]"
        >
          {sortOrder === "newest" ? "Newest First" : "Oldest First"}
        </Button>
      </div>

      {activeFilterGroups > 0 ? (
        <div className="flex flex-wrap items-center gap-2 font-inter text-[12px] text-[var(--text-secondary)]">
          <span>
            Active:{" "}
            {[
              selectedCategories.length > 0
                ? selectedCategories
                    .map((c) => CATEGORY_OPTIONS.find((o) => o.key === c)?.label ?? c)
                    .join(", ")
                : null,
              period !== "lifetime"
                ? period === "custom" && customStart && customEnd
                  ? `${customStart} to ${customEnd}`
                  : PERIOD_OPTIONS.find((p) => p.key === period)?.label
                : null,
              mediaOnly ? "With Photos or Videos Only" : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <button
            type="button"
            onClick={clearCommittedFilters}
            className="text-[var(--accent-mint)] hover:underline"
          >
            Clear Filters
          </button>
        </div>
      ) : null}

      {groupedSections.length === 0 ? (
        scopedTotalCount === 0 && !query.trim() && activeFilterGroups === 0 ? (
          <EmptyState
            icon="timeline"
            title="No Timeline Events Yet"
            description="Recorded training sessions, S&C sessions, health records, goals, and milestones will appear chronologically here."
            action={
              <Button type="button" onClick={() => setAddModalOpen(true)}>
                Add Record
              </Button>
            }
          />
        ) : query.trim() && activeFilterGroups === 0 ? (
          <EmptyState
            icon="search"
            title="No Matching Events"
            description="Try another search term or clear your search"
            action={
              <Button variant="secondary" onClick={() => setQuery("")}>
                Clear Search
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon="search"
            title="No Matching Events"
            description="No events match your current filters and search criteria."
            action={
              <div className="flex flex-wrap gap-2">
                {query.trim() ? (
                  <Button variant="secondary" onClick={() => setQuery("")}>
                    Clear Search
                  </Button>
                ) : null}
                {activeFilterGroups > 0 ? (
                  <Button variant="secondary" onClick={clearCommittedFilters}>
                    Clear Filters
                  </Button>
                ) : null}
              </div>
            }
          />
        )
      ) : (
        <div className="space-y-6">
          {groupedSections.map((group) => (
            <section key={group.header} className="space-y-3">
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                {group.header}
              </h2>
              <div className="space-y-2.5">{group.entries.map(renderCard)}</div>
            </section>
          ))}
        </div>
      )}

      {/* Compact Timeline Destinations Menu */}
      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Timeline Destinations"
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {retainedMenuLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href as Route}
              onClick={() => setMenuOpen(false)}
              className="flex items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 font-inter text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-moss)]"
            >
              <span>{item.label}</span>
              <UlvenikIcon
                action="action.details"
                size={16}
                className="text-[var(--text-muted)]"
              />
            </Link>
          ))}
        </div>
      </ResponsiveModalOrSheet>

      {/* Draft Filter Timeline Modal */}
      <ResponsiveModalOrSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filter Timeline"
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Categories ({draftCategories.length === 0 ? "All Categories" : `${draftCategories.length} selected`})
            </p>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_OPTIONS.filter(
                (c) => c.key !== "competition" || sportEnabled,
              ).map((c) => {
                const selected = draftCategories.includes(c.key);
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() =>
                      setDraftCategories((prev) =>
                        prev.includes(c.key)
                          ? prev.filter((x) => x !== c.key)
                          : [...prev, c.key],
                      )
                    }
                    className={`min-h-[36px] rounded-[10px] border px-3 font-inter text-[13px] font-medium transition-colors ${
                      selected
                        ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Time Period
            </p>
            <div className="flex flex-wrap gap-2">
              {PERIOD_OPTIONS.map((p) => {
                const selected = draftPeriod === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setDraftPeriod(p.key)}
                    className={`min-h-[36px] rounded-[10px] border px-3 font-inter text-[13px] font-medium transition-colors ${
                      selected
                        ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {draftPeriod === "custom" ? (
              <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-inter text-[12px] text-[var(--text-muted)]">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={draftCustomStart}
                    onChange={(e) => setDraftCustomStart(e.target.value)}
                    className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-inter text-[12px] text-[var(--text-muted)]">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={draftCustomEnd}
                    onChange={(e) => setDraftCustomEnd(e.target.value)}
                    className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
                  />
                </div>
              </div>
            ) : null}
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3">
            <span className="font-inter text-[14px] text-[var(--text-primary)]">
              With Photos or Videos Only
            </span>
            <input
              type="checkbox"
              checked={draftMediaOnly}
              onChange={(e) => setDraftMediaOnly(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={resetDraftFilters}>
              Reset Filters
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setFilterOpen(false)}>
                Cancel
              </Button>
              <Button type="button" onClick={applyFilters}>
                Apply Filters
              </Button>
            </div>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      <AddRecordChooserModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        dogId={resolvedDogId}
      />
    </Container>
  );
}
