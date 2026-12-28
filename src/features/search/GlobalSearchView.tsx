"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import {
  searchAllWorkspaceRecords,
  type GlobalSearchResultItem,
  type GlobalSearchResultKind,
} from "@/core/domain/search";
import { buildTimelineEntries } from "@/core/domain/timeline";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  clearRecentSearches,
  recordRecentlyViewedItem,
  removeRecentSearchEntry,
  saveRecentSearchQuery,
} from "@/core/repositories/timeline-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

const BASE_KIND_FILTERS: readonly {
  readonly key: GlobalSearchResultKind | "all";
  readonly label: string;
}[] = [
  { key: "all", label: "All" },
  { key: "dog", label: "Dogs" },
  { key: "session", label: "Training" },
  { key: "sc_activity", label: "S&C" },
  { key: "health", label: "Health" },
  { key: "goal", label: "Goals" },
  { key: "milestone", label: "Milestones" },
  { key: "skill", label: "Skills" },
  { key: "exercise", label: "Exercises" },
  { key: "media", label: "Media" },
  { key: "location", label: "Locations" },
  { key: "equipment", label: "Equipment" },
  { key: "reward", label: "Rewards" },
];

export function GlobalSearchView() {
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const sportEnabled = hasSportPack(accountCtx.entitlements);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<GlobalSearchResultKind | "all">(
    "all",
  );
  const [dogFilterId, setDogFilterId] = useState<string>("all");

  const kindFilters = useMemo(() => {
    if (!sportEnabled) return BASE_KIND_FILTERS;
    const list = [...BASE_KIND_FILTERS];
    list.splice(3, 0, { key: "competition", label: "Sport" });
    return list;
  }, [sportEnabled]);

  const hasFilters = categoryFilter !== "all" || dogFilterId !== "all";
  const hasQuery = query.trim().length > 0;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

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
      skills,
      exercises,
      scActivities,
      equipment,
      rewards,
      recentRows,
    ] = await Promise.all([
      db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
      db.sessions.filter((s) => !s.isDeleted).toArray(),
      db.healthRecords.filter((h) => !h.isDeleted).toArray(),
      db.goals.filter((g) => !g.isDeleted).toArray(),
      db.competitions.filter((c) => !c.isDeleted).toArray(),
      db.timelineAnnotations.filter((a) => !a.isDeleted).toArray(),
      db.mediaItems.filter((m) => !m.isDeleted).toArray(),
      db.skills.filter((s) => !s.isDeleted).toArray(),
      db.exercises.filter((e) => !e.isDeleted).toArray(),
      db.scActivities.filter((a) => !a.isDeleted).toArray(),
      db.equipment.filter((e) => !e.isDeleted).toArray(),
      db.rewards.filter((r) => !r.isDeleted).toArray(),
      db.recentSearches
        .where("[ownerUserId+scope]")
        .anyOf([
          [accountCtx.ownerUserId, "global"],
          [accountCtx.ownerUserId, "viewed"],
        ])
        .toArray(),
    ]);

    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      sessions,
      healthRecords,
      goals,
      competitions,
      annotations,
      mediaItems,
      skills,
      exercises,
      scActivities,
      equipment,
      rewards,
      recentSearches: recentRows
        .filter((r) => r.scope === "global")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      recentlyViewed: recentRows
        .filter((r) => r.scope === "viewed")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  }, [accountCtx.ownerUserId]);

  const timelineEntries = useMemo(() => {
    if (!snapshot) return [];
    return buildTimelineEntries({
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
  }, [snapshot, sportEnabled]);

  const results = useMemo(() => {
    if (!snapshot || !query.trim()) return [];
    return searchAllWorkspaceRecords({
      query,
      dogs: snapshot.dogs,
      timelineEntries,
      skills: snapshot.skills,
      exercises: snapshot.exercises,
      scActivities: snapshot.scActivities,
      mediaItems: snapshot.mediaItems,
      equipment: snapshot.equipment,
      rewards: snapshot.rewards,
      categoryFilter,
      dogFilterId,
      dateFormat: regional?.dateFormat ?? "DD/MM/YYYY",
      timeZoneIana: regional?.timeZoneIana ?? "Europe/London",
    });
  }, [
    snapshot,
    query,
    timelineEntries,
    categoryFilter,
    dogFilterId,
    regional?.dateFormat,
    regional?.timeZoneIana,
  ]);

  const groupedResults = useMemo(() => {
    const groups = new Map<string, GlobalSearchResultItem[]>();
    for (const item of results) {
      const list = groups.get(item.groupLabel) ?? [];
      list.push(item);
      groups.set(item.groupLabel, list);
    }
    return Array.from(groups.entries());
  }, [results]);

  const smartShortcuts = useMemo(() => {
    if (!snapshot) return [];
    const shortcuts: { readonly label: string; readonly sub: string; readonly href: string }[] = [];
    const latestSession = timelineEntries.find((e) => e.sourceType === "session");
    if (latestSession) {
      shortcuts.push({
        label: `Latest Session: ${latestSession.title}`,
        sub: latestSession.dogName,
        href: latestSession.routeHref,
      });
    }
    const latestHealth = timelineEntries.find((e) => e.sourceType === "health");
    if (latestHealth) {
      shortcuts.push({
        label: `Latest Health: ${latestHealth.title}`,
        sub: latestHealth.dogName,
        href: latestHealth.routeHref,
      });
    }
    const activeGoal = timelineEntries.find(
      (e) => e.sourceType === "goal" && e.goalStatus === "active",
    );
    if (activeGoal) {
      shortcuts.push({
        label: `Active Goal: ${activeGoal.title}`,
        sub: activeGoal.dogName,
        href: activeGoal.routeHref,
      });
    }
    shortcuts.push({
      label: "Open Calendar",
      sub: "Month, Week & Day Schedule",
      href: "/calendar",
    });
    return shortcuts;
  }, [snapshot, timelineEntries]);

  const handleSubmitQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    await saveRecentSearchQuery(accountCtx.ownerUserId, "global", null, query);
  };

  const handleOpenResult = async (item: GlobalSearchResultItem) => {
    if (query.trim()) {
      await saveRecentSearchQuery(accountCtx.ownerUserId, "global", null, query);
    }
    await recordRecentlyViewedItem(
      accountCtx.ownerUserId,
      item.title,
      item.href,
      `${item.categoryLabel}${item.dogName ? ` · ${item.dogName}` : ""}`,
    );
  };

  return (
    <Container preset="settings" className="space-y-6">
      <SectionHeader
        eyebrow="One Search"
        title="Search All Records"
        subtitle="Find dogs, training, sport, S&C, health records (including BCS), goals, milestones, media, and locations."
      />

      <form onSubmit={handleSubmitQuery} className="space-y-3">
        <div className="flex items-center gap-2 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 py-2 focus-within:border-[var(--accent-mint)]">
          <UlvenikIcon
            action="action.search"
            size={18}
            className="shrink-0 text-[var(--text-muted)]"
          />
          <input
            ref={inputRef}
            id="global-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search all records..."
            className="min-h-[42px] w-full bg-transparent font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none md:text-[15px]"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear Search"
              className="shrink-0 rounded-[8px] px-2.5 py-1 font-inter text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              Clear Search
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {snapshot && snapshot.dogs.length > 0 ? (
            <select
              aria-label="Filter search by dog"
              value={dogFilterId}
              onChange={(e) => setDogFilterId(e.target.value)}
              className="min-h-[38px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px] text-[var(--text-primary)]"
            >
              <option value="all">All Dogs</option>
              {snapshot.dogs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          ) : null}

          <div className="flex flex-wrap items-center gap-1.5">
            {kindFilters.map((f) => {
              const active = categoryFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setCategoryFilter(f.key)}
                  className={`min-h-[34px] rounded-[10px] border px-3 font-inter text-[12px] font-medium transition-colors ${
                    active
                      ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent-moss)]"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter("all");
                  setDogFilterId("all");
                }}
                className="min-h-[34px] rounded-[10px] border border-[var(--border-hairline)] px-3 font-inter text-[12px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
              >
                Clear Filters
              </button>
            ) : null}
            {hasQuery && hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategoryFilter("all");
                  setDogFilterId("all");
                }}
                className="min-h-[34px] rounded-[10px] border border-[var(--border-hairline)] px-3 font-inter text-[12px] font-medium text-[var(--accent-mint)] hover:border-[var(--accent-mint)]"
              >
                Clear All
              </button>
            ) : null}
          </div>
        </div>
      </form>

      {!query.trim() ? (
        <div className="space-y-6">
          {snapshot && snapshot.recentSearches.length > 0 ? (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                  Recent Searches
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    clearRecentSearches(accountCtx.ownerUserId, "global")
                  }
                  className="font-inter text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Clear All
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {snapshot.recentSearches.map((r) => (
                  <div
                    key={r.id}
                    className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] ps-3 pe-1.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => setQuery(r.query)}
                      className="font-inter text-[13px] text-[var(--text-primary)] hover:text-[var(--accent-mint)]"
                    >
                      {r.query}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRecentSearchEntry(r.id)}
                      aria-label={`Remove ${r.query}`}
                      className="rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {snapshot && snapshot.recentlyViewed.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                Recently Viewed
              </h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {snapshot.recentlyViewed.map((rv) => (
                  <Link
                    key={rv.id}
                    href={(rv.targetRoute ?? "/home") as Route}
                    className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 py-3 transition-colors hover:border-[var(--accent-moss)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                        {rv.query}
                      </p>
                      <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                        {rv.targetSubLabel ?? "Record"}
                      </p>
                    </div>
                    <UlvenikIcon
                      action="action.details"
                      size={16}
                      className="shrink-0 text-[var(--text-muted)]"
                    />
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          <section className="space-y-3">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
              Quick Shortcuts
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {smartShortcuts.map((s) => (
                <Link
                  key={s.href + s.label}
                  href={s.href as Route}
                  className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 py-3 transition-colors hover:border-[var(--accent-moss)]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                      {s.label}
                    </p>
                    <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                      {s.sub}
                    </p>
                  </div>
                  <UlvenikIcon
                    action="action.details"
                    size={16}
                    className="shrink-0 text-[var(--text-muted)]"
                  />
                </Link>
              ))}
            </div>
          </section>
        </div>
      ) : groupedResults.length === 0 ? (
        <EmptyState
          icon="search"
          title="No Matching Records"
          description="Try another keyword or clear your active search filters."
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setQuery("")}>
                Clear Search
              </Button>
              {hasFilters ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setCategoryFilter("all");
                    setDogFilterId("all");
                  }}
                >
                  Clear Filters
                </Button>
              ) : null}
              {hasQuery && hasFilters ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setQuery("");
                    setCategoryFilter("all");
                    setDogFilterId("all");
                  }}
                >
                  Clear All
                </Button>
              ) : null}
            </div>
          }
        />
      ) : (
        <div className="space-y-6">
          <p className="font-inter text-[13px] text-[var(--text-muted)]">
            {results.length} matching result{results.length === 1 ? "" : "s"}
          </p>

          {groupedResults.map(([groupLabel, items]) => (
            <section key={groupLabel} className="space-y-2.5">
              <h2 className="font-barlow text-[17px] font-bold uppercase tracking-[0.05em] text-[var(--text-secondary)]">
                {groupLabel === "Dogs"
                  ? `Dogs (${items.length} ${items.length === 1 ? "profile" : "profiles"})`
                  : `${groupLabel} (${items.length})`}
              </h2>
              <div className="space-y-2.5">
                {items.map((item) => (
                  <Card
                    key={item.id}
                    padding="sm"
                    className="border-[var(--border-hairline)] bg-[var(--bg-section)] transition-colors hover:border-[var(--accent-moss)]"
                  >
                    <Link
                      href={item.href as Route}
                      onClick={() => handleOpenResult(item)}
                      className="flex items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                          <UlvenikIcon action={item.iconAction} size={18} />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                              {item.title}
                            </p>
                            <span className="font-inter text-[12px] text-[var(--text-muted)]">
                              · {item.categoryLabel}
                            </span>
                          </div>
                          <p className="font-inter text-[12px] text-[var(--text-secondary)]">
                            {[item.dogName, item.dateDisplay, item.supportingInfo, item.mediaBadges]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <p className="font-inter text-[11px] text-[var(--accent-mint)]">
                            {item.matchedReason}
                          </p>
                        </div>
                      </div>
                      <UlvenikIcon
                        action="action.details"
                        size={16}
                        className="shrink-0 text-[var(--text-muted)]"
                      />
                    </Link>
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </Container>
  );
}
