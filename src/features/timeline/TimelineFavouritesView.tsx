"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { sortByOriginalDate } from "@/core/domain/counting";
import {
  buildTimelineEntries,
  formatEntryDateDisplay,
  type TimelineCategoryKey,
} from "@/core/domain/timeline";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { toggleTimelineEventFavourite } from "@/core/repositories/timeline-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { ALL_DOGS_SCOPE, TimelineDogScopeBanner } from "./TimelineShared";

export function TimelineFavouritesView() {
  const sp = useSearchParams();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const [scopeOverride, setScopeOverride] = useState<string | null>(sp.get("dogId"));
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<TimelineCategoryKey | "all">("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dogs, sessions, healthRecords, goals, competitions, annotations, mediaItems] =
      await Promise.all([
        db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
        db.sessions.filter((s) => !s.isDeleted).toArray(),
        db.healthRecords.filter((h) => !h.isDeleted).toArray(),
        db.goals.filter((g) => !g.isDeleted).toArray(),
        db.competitions.filter((c) => !c.isDeleted).toArray(),
        db.timelineAnnotations.filter((a) => !a.isDeleted).toArray(),
        db.mediaItems.filter((m) => !m.isDeleted).toArray(),
      ]);
    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      sessions,
      healthRecords,
      goals,
      competitions,
      annotations,
      mediaItems,
    };
  }, []);

  const dogs = snapshot?.dogs ?? [];
  const activeScope = scopeOverride ?? dogs[0]?.id ?? ALL_DOGS_SCOPE;

  const favouriteEntries = useMemo(() => {
    if (!snapshot) return [];
    const built = buildTimelineEntries({
      dogs: snapshot.dogs,
      sessions: snapshot.sessions,
      healthRecords: snapshot.healthRecords,
      goals: snapshot.goals,
      competitions: snapshot.competitions,
      annotations: snapshot.annotations,
      mediaItems: snapshot.mediaItems,
      sportPackEnabled: sportEnabled,
      includeTimelineArchived: false,
    });
    return built.filter(
      (e) =>
        e.isFavourite &&
        !e.isTimelineArchived &&
        !e.isOriginalDeleted &&
        (activeScope === ALL_DOGS_SCOPE || e.dogId === activeScope),
    );
  }, [snapshot, sportEnabled, activeScope]);

  const visibleEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = favouriteEntries.filter((e) => {
      if (categoryFilter !== "all" && e.categoryKey !== categoryFilter) return false;
      if (q && !e.searchableText.includes(q)) return false;
      return true;
    });
    return sortByOriginalDate(filtered, sortOrder);
  }, [favouriteEntries, categoryFilter, query, sortOrder]);

  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tf = regional?.timeFormat ?? "24h";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href={`${APP_ROUTES.timeline}?dogId=${encodeURIComponent(activeScope)}` as Route}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Timeline
        </Link>
      </div>

      <SectionHeader eyebrow="Saved Moments" title="Favourites" />

      <TimelineDogScopeBanner
        dogs={dogs}
        selectedScope={activeScope}
        onSelectScope={(s) => setScopeOverride(s)}
        allowAllDogs
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search favourites..."
          className="min-h-[42px] min-w-[200px] flex-1 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />

        <select
          aria-label="Filter category"
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as TimelineCategoryKey | "all")
          }
          className="min-h-[42px] rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px] text-[var(--text-primary)]"
        >
          <option value="all">All Categories</option>
          <option value="training">Training</option>
          <option value="sc">S&amp;C</option>
          <option value="health">Health</option>
          <option value="goal">Goals</option>
          <option value="milestone">Milestones</option>
          {sportEnabled ? <option value="competition">Sport</option> : null}
        </select>

        <Button
          type="button"
          variant="secondary"
          onClick={() => setSortOrder((s) => (s === "newest" ? "oldest" : "newest"))}
        >
          {sortOrder === "newest" ? "Newest First" : "Oldest First"}
        </Button>
      </div>

      {visibleEntries.length === 0 ? (
        favouriteEntries.length === 0 ? (
          <EmptyState
            icon="favourite"
            title="No Favourites Yet"
            description="Tap the heart on a Timeline event to save it here, so you can easily revisit your dog's memorable moments."
            action={
              <Link
                href={`${APP_ROUTES.timeline}?dogId=${encodeURIComponent(activeScope)}` as Route}
              >
                <Button>Go to Timeline</Button>
              </Link>
            }
          />
        ) : (
          <EmptyState
            icon="search"
            title="No Matching Favourites"
            description="Try a different search term or clear your category filter."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setCategoryFilter("all");
                }}
              >
                Clear Filters
              </Button>
            }
          />
        )
      ) : (
        <div className="space-y-2.5">
          {visibleEntries.map((entry) => (
            <Card
              key={entry.uid}
              padding="sm"
              className="border-[var(--border-hairline)] bg-[var(--bg-section)] transition-colors hover:border-[var(--accent-moss)]"
            >
              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <Link href={entry.routeHref as Route} className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                      {entry.title}
                    </p>
                    <span className="font-inter text-[12px] text-[var(--text-muted)]">
                      · {entry.categoryLabel}
                      {activeScope === ALL_DOGS_SCOPE ? ` · ${entry.dogName}` : ""}
                    </span>
                  </div>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    {formatEntryDateDisplay(entry, df, tf, tz)}
                  </p>
                </Link>

                <button
                  type="button"
                  onClick={() =>
                    toggleTimelineEventFavourite(
                      {
                        ownerUserId: accountCtx.ownerUserId,
                        deviceId: accountCtx.deviceId,
                      },
                      entry,
                    )
                  }
                  aria-label="Remove from favourites"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-[var(--accent-primary)] hover:bg-[var(--bg-elevated)]"
                >
                  <UlvenikIcon action="state.favouriteFilled" size={18} />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </Container>
  );
}
