"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { TimelineSourceType } from "@/core/db/schema";
import { sortByOriginalDate } from "@/core/domain/counting";
import { formatRegionalDate } from "@/core/domain/datetime";
import {
  buildTimelineEntries,
  formatEntryDateDisplay,
  type TimelineCategoryKey,
  type TimelineEntry,
} from "@/core/domain/timeline";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  removeDeletedTimelineReference,
  restoreTimelineEvents,
} from "@/core/repositories/timeline-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { ALL_DOGS_SCOPE, TimelineDogScopeBanner } from "./TimelineShared";

export function TimelineArchiveView() {
  const sp = useSearchParams();
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const [scopeOverride, setScopeOverride] = useState<string | null>(sp.get("dogId"));
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<TimelineCategoryKey | "all">("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  const [selectMode, setSelectMode] = useState(false);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [removeRefTarget, setRemoveRefTarget] = useState<{
    readonly sourceType: TimelineSourceType;
    readonly sourceId: string;
    readonly title: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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
  const activeDog = dogs.find((d) => d.id === activeScope) ?? null;

  const archivedEntries = useMemo(() => {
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
      includeTimelineArchived: true,
    });
    return built.filter(
      (e) =>
        e.isTimelineArchived &&
        (activeScope === ALL_DOGS_SCOPE || e.dogId === activeScope),
    );
  }, [snapshot, sportEnabled, activeScope]);

  const visibleEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = archivedEntries.filter((e) => {
      if (categoryFilter !== "all" && e.categoryKey !== categoryFilter) return false;
      if (q && !e.searchableText.includes(q)) return false;
      return true;
    });
    return sortByOriginalDate(list, sortOrder);
  }, [archivedEntries, categoryFilter, query, sortOrder]);

  const eligibleVisible = visibleEntries.filter((e) => !e.isOriginalDeleted);
  const selectedEntries = eligibleVisible.filter((e) => selectedUids.includes(e.uid));

  const ctx = {
    ownerUserId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
  };

  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tf = regional?.timeFormat ?? "24h";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  const handleScopeChange = (newScope: string) => {
    setScopeOverride(newScope);
    setSelectedUids([]);
    setSelectMode(false);
  };

  const handleToggleSelectAll = () => {
    if (selectedEntries.length === eligibleVisible.length) {
      setSelectedUids([]);
    } else {
      setSelectedUids(eligibleVisible.map((e) => e.uid));
    }
  };

  const handleRestoreConfirmed = async () => {
    if (selectedEntries.length === 0) return;
    const res = await restoreTimelineEvents(
      ctx,
      selectedEntries.map((e) => ({
        sourceType: e.sourceType,
        sourceId: e.sourceId,
      })),
    );
    setRestoreConfirmOpen(false);
    setSelectedUids([]);
    setSelectMode(false);
    if (res.failedIds.length > 0) {
      setFeedback(
        `Restored ${res.restoredCount} event(s). ${res.failedIds.length} could not be restored.`,
      );
    } else {
      setFeedback(
        `Restored ${res.restoredCount} event${res.restoredCount === 1 ? "" : "s"} to Timeline.`,
      );
    }
  };

  const handleExportSelected = () => {
    if (selectedEntries.length === 0) return;
    const targetDogId = selectedEntries[0].dogId;
    const ids = selectedEntries.map((e) => e.uid).join(",");
    router.push(
      `${APP_ROUTES.timelineExport}?dogId=${encodeURIComponent(targetDogId)}&source=archive&ids=${encodeURIComponent(ids)}` as Route,
    );
  };

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`${APP_ROUTES.timeline}?dogId=${encodeURIComponent(activeScope)}` as Route}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Timeline
        </Link>
        {archivedEntries.length > 0 ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setSelectMode((v) => !v);
              setSelectedUids([]);
            }}
          >
            {selectMode ? "Done" : "Select"}
          </Button>
        ) : null}
      </div>

      <SectionHeader eyebrow="Hidden from Timeline" title="Timeline Archive" />

      <TimelineDogScopeBanner
        dogs={dogs}
        selectedScope={activeScope}
        onSelectScope={handleScopeChange}
        allowAllDogs
      />

      {feedback ? (
        <Card padding="sm" className="border-[var(--accent-mint)]/40 bg-[var(--accent-primary)]/10">
          <p className="font-inter text-[13px] text-[var(--text-primary)]">
            {feedback}
          </p>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search archive..."
          className="min-h-[42px] min-w-[200px] flex-1 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />

        <Button
          type="button"
          variant="secondary"
          onClick={() => setSortOrder((s) => (s === "newest" ? "oldest" : "newest"))}
        >
          {sortOrder === "newest" ? "Newest First" : "Oldest First"}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Category filter"
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as TimelineCategoryKey | "all")
          }
          className="min-h-[40px] rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] text-[var(--text-primary)]"
        >
          <option value="all">All Categories</option>
          <option value="training">Training</option>
          <option value="sc">S&amp;C</option>
          <option value="health">Health</option>
          <option value="goal">Goals</option>
          <option value="milestone">Milestones</option>
          {sportEnabled ? <option value="competition">Sport</option> : null}
        </select>

        {selectMode && eligibleVisible.length > 0 ? (
          <Button type="button" variant="ghost" onClick={handleToggleSelectAll}>
            {selectedEntries.length === eligibleVisible.length
              ? `Deselect All (${selectedEntries.length})`
              : `Select All (${eligibleVisible.length})`}
          </Button>
        ) : null}
      </div>

      {selectMode && selectedEntries.length > 0 ? (
        <Card padding="sm" className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
            {selectedEntries.length} selected
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={handleExportSelected}>
              Export
            </Button>
            <Button type="button" onClick={() => setRestoreConfirmOpen(true)}>
              Restore
            </Button>
          </div>
        </Card>
      ) : null}

      {visibleEntries.length === 0 ? (
        archivedEntries.length === 0 ? (
          <EmptyState
            icon="history"
            title="No Archived Events Yet"
            description="Events you archive from your dog's Timeline will appear here. You can restore them whenever you need."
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
            title="No Matching Archived Events"
            description="Try a different keyword or reset the category filter."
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
          {visibleEntries.map((entry: TimelineEntry) => {
            const isSelected = selectedUids.includes(entry.uid);
            const archivedLabel = entry.archivedAtIso
              ? `Archived ${formatRegionalDate(entry.archivedAtIso, df, tz)}`
              : "Archived";

            if (entry.isOriginalDeleted) {
              return (
                <Card
                  key={entry.uid}
                  padding="sm"
                  className="flex flex-wrap items-center justify-between gap-3 border-[var(--border-hairline)] bg-[var(--bg-section)]"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-inter text-[12px] font-medium uppercase tracking-[0.04em] text-[#E06C6C]">
                      Original Record Deleted
                    </p>
                    <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                      {entry.title}
                    </p>
                    <p className="font-inter text-[12px] text-[var(--text-muted)]">
                      {formatEntryDateDisplay(entry, df, tf, tz)} · {archivedLabel}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      setRemoveRefTarget({
                        sourceType: entry.sourceType,
                        sourceId: entry.sourceId,
                        title: entry.title,
                      })
                    }
                  >
                    Remove Reference
                  </Button>
                </Card>
              );
            }

            return (
              <Card
                key={entry.uid}
                padding="sm"
                className={`border-[var(--border-hairline)] bg-[var(--bg-section)] ${
                  isSelected ? "border-[var(--accent-mint)]" : ""
                }`}
              >
                {selectMode ? (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedUids((prev) =>
                        prev.includes(entry.uid)
                          ? prev.filter((x) => x !== entry.uid)
                          : [...prev, entry.uid],
                      )
                    }
                    className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] ${
                        isSelected
                          ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                          : "border-[var(--border-hairline)]"
                      }`}
                    >
                      {isSelected ? "✓" : ""}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                        {entry.title}
                      </p>
                      <p className="font-inter text-[12px] text-[var(--text-muted)]">
                        {entry.categoryLabel} · {formatEntryDateDisplay(entry, df, tf, tz)} · {archivedLabel}
                      </p>
                    </div>
                  </button>
                ) : (
                  <Link
                    href={entry.routeHref as Route}
                    className="flex items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                        {entry.title}
                      </p>
                      <p className="font-inter text-[12px] text-[var(--text-muted)]">
                        {entry.categoryLabel}
                        {activeScope === ALL_DOGS_SCOPE ? ` · ${entry.dogName}` : ""} ·{" "}
                        {formatEntryDateDisplay(entry, df, tf, tz)} · {archivedLabel}
                      </p>
                    </div>
                    <UlvenikIcon
                      action="action.details"
                      size={16}
                      className="shrink-0 text-[var(--text-muted)]"
                    />
                  </Link>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Restore Confirmation */}
      <ResponsiveModalOrSheet
        open={restoreConfirmOpen}
        onClose={() => setRestoreConfirmOpen(false)}
        title={`Restore ${selectedEntries.length} ${
          selectedEntries.length === 1 ? "Event" : "Events"
        }?`}
      >
        <div className="space-y-4">
          <p className="font-inter text-[14px] text-[var(--text-secondary)]">
            {selectedEntries.length === 1 ? "This event" : "These events"} will return to{" "}
            {activeDog ? `${activeDog.name}'s` : "your selected"} Timeline at{" "}
            {selectedEntries.length === 1 ? "its original date" : "their original dates"}.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRestoreConfirmOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleRestoreConfirmed}>
              {selectedEntries.length === 1 ? "Restore Event" : "Restore Events"}
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      {/* Remove Leftover Reference Confirmation */}
      <ResponsiveModalOrSheet
        open={Boolean(removeRefTarget)}
        onClose={() => setRemoveRefTarget(null)}
        title="Remove Leftover Reference?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[14px] text-[var(--text-secondary)]">
            Only this leftover archive entry (&ldquo;{removeRefTarget?.title}&rdquo;) will be
            removed. Independently stored files in your Media Library stay untouched.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRemoveRefTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (!removeRefTarget) return;
                await removeDeletedTimelineReference(
                  ctx,
                  removeRefTarget.sourceType,
                  removeRefTarget.sourceId,
                );
                setRemoveRefTarget(null);
              }}
            >
              Remove Reference
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
