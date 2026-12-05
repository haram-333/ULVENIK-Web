"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { formatDurationCompact, formatRegionalDate } from "@/core/domain/datetime";
import {
  buildTimelineEntries,
  formatEntryDateDisplay,
  type TimelineCategoryKey,
  type TimelineEntry,
} from "@/core/domain/timeline";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  clearRecentSearches,
  removeRecentSearchEntry,
  saveRecentSearchQuery,
} from "@/core/repositories/timeline-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { AddRecordChooserModal, TimelineDogScopeBanner } from "./TimelineShared";

function shiftIsoDate(ymd: string, deltaDays: number): string {
  const dt = new Date(`${ymd}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function shiftIsoMonth(ymd: string, deltaMonths: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  const maxDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const safeDay = Math.min(d || 1, maxDay);
  const pad2 = (n: number) => String(n).padStart(2, "0");
  return `${target.getUTCFullYear()}-${pad2(target.getUTCMonth() + 1)}-${pad2(safeDay)}`;
}

function buildMonthCells(anchorYmd: string): readonly string[] {
  const [y, m] = anchorYmd.split("-").map(Number);
  const firstDay = new Date(Date.UTC(y, m - 1, 1));
  const dow = firstDay.getUTCDay() === 0 ? 7 : firstDay.getUTCDay(); // Mon=1..Sun=7
  const start = new Date(Date.UTC(y, m - 1, 1 - (dow - 1)));
  const cells: string[] = [];
  for (let i = 0; i < 42; i += 1) {
    const cell = new Date(start.getTime() + i * 86400000);
    cells.push(cell.toISOString().slice(0, 10));
  }
  return cells;
}

function buildWeekDays(selectedYmd: string): readonly string[] {
  const [y, m, d] = selectedYmd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay() === 0 ? 7 : dt.getUTCDay();
  const mon = new Date(dt.getTime() - (dow - 1) * 86400000);
  return Array.from({ length: 7 }, (_, i) =>
    new Date(mon.getTime() + i * 86400000).toISOString().slice(0, 10),
  );
}

export function CalendarView() {
  const sp = useSearchParams();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const [dogOverride, setDogOverride] = useState<string | null>(sp.get("dogId"));
  const [viewMode, setViewMode] = useState<"month" | "week" | "day">(
    (sp.get("view") as "month" | "week" | "day") || "month",
  );
  const [selectedYmdOverride, setSelectedYmdOverride] = useState<string | null>(
    sp.get("date"),
  );
  const [categoryFilter, setCategoryFilter] = useState<TimelineCategoryKey | "all">(
    (sp.get("category") as TimelineCategoryKey | "all") || "all",
  );
  const [addOpen, setAddOpen] = useState(false);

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
      todayYmd: new Date().toISOString().slice(0, 10),
    };
  }, []);

  const dogs = snapshot?.dogs ?? [];
  const activeDog = dogs.find((d) => d.id === dogOverride) ?? dogs[0] ?? null;
  const todayYmd = snapshot?.todayYmd ?? "";
  const selectedYmd = selectedYmdOverride || todayYmd;

  const dogEntries = useMemo(() => {
    if (!snapshot || !activeDog) return [];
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
        e.dogId === activeDog.id &&
        !e.isTimelineArchived &&
        !e.isOriginalDeleted &&
        (categoryFilter === "all" || e.categoryKey === categoryFilter),
    );
  }, [snapshot, activeDog, sportEnabled, categoryFilter]);

  const countsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of dogEntries) {
      const ymd = e.originalDate.slice(0, 10);
      map.set(ymd, (map.get(ymd) ?? 0) + 1);
    }
    return map;
  }, [dogEntries]);

  const selectedDayEntries = useMemo(() => {
    if (!selectedYmd) return [];
    const matching = dogEntries.filter(
      (e) => e.originalDate.slice(0, 10) === selectedYmd,
    );
    const timed = matching
      .filter((e) => e.hasExplicitTime)
      .sort((a, b) => a.originalDate.localeCompare(b.originalDate));
    const untimed = matching.filter((e) => !e.hasExplicitTime);
    return [...timed, ...untimed];
  }, [dogEntries, selectedYmd]);

  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tf = regional?.timeFormat ?? "24h";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  const monthHeading = selectedYmd
    ? new Intl.DateTimeFormat("en-GB", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${selectedYmd.slice(0, 7)}-01T00:00:00Z`))
    : "";

  const stepBackward = () => {
    if (!selectedYmd) return;
    if (viewMode === "month") setSelectedYmdOverride(shiftIsoMonth(selectedYmd, -1));
    else if (viewMode === "week") setSelectedYmdOverride(shiftIsoDate(selectedYmd, -7));
    else setSelectedYmdOverride(shiftIsoDate(selectedYmd, -1));
  };

  const stepForward = () => {
    if (!selectedYmd) return;
    if (viewMode === "month") setSelectedYmdOverride(shiftIsoMonth(selectedYmd, 1));
    else if (viewMode === "week") setSelectedYmdOverride(shiftIsoDate(selectedYmd, 7));
    else setSelectedYmdOverride(shiftIsoDate(selectedYmd, 1));
  };

  const monthCells = selectedYmd ? buildMonthCells(selectedYmd) : [];
  const weekDays = selectedYmd ? buildWeekDays(selectedYmd) : [];
  const currentMonthPrefix = selectedYmd.slice(0, 7);

  const renderEntryCard = (entry: TimelineEntry) => (
    <Card
      key={entry.uid}
      padding="sm"
      className="border-[var(--border-hairline)] bg-[var(--bg-section)] transition-colors hover:border-[var(--accent-moss)]"
    >
      <Link
        href={entry.routeHref as Route}
        className="flex items-start justify-between gap-3 px-4 py-3.5"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
              {entry.title}
            </p>
            <span className="font-inter text-[12px] text-[var(--text-muted)]">
              · {entry.categoryLabel}
            </span>
          </div>
          <p className="font-inter text-[12px] text-[var(--text-muted)]">
            {entry.hasExplicitTime
              ? formatEntryDateDisplay(entry, df, tf, tz)
              : "Time not recorded"}
            {entry.durationSeconds > 0
              ? ` · ${formatDurationCompact(entry.durationSeconds)}`
              : ""}
          </p>
          {entry.notes ? (
            <p className="line-clamp-2 font-inter text-[13px] text-[var(--text-secondary)]">
              {entry.notes}
            </p>
          ) : null}
        </div>
        <UlvenikIcon
          action="action.details"
          size={16}
          className="mt-1 shrink-0 text-[var(--text-muted)]"
        />
      </Link>
    </Card>
  );

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`${APP_ROUTES.timeline}${activeDog ? `?dogId=${encodeURIComponent(activeDog.id)}` : ""}` as Route}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Timeline
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`${APP_ROUTES.calendarSearch}?dogId=${encodeURIComponent(activeDog?.id ?? "")}&category=${encodeURIComponent(categoryFilter)}&date=${encodeURIComponent(selectedYmd)}&view=${encodeURIComponent(viewMode)}` as Route}
          >
            <Button variant="secondary">Search</Button>
          </Link>
          <Button onClick={() => setAddOpen(true)}>Add Record</Button>
        </div>
      </div>

      <SectionHeader eyebrow="Saved Records" title="Timeline Calendar" />

      <TimelineDogScopeBanner
        dogs={dogs}
        selectedScope={activeDog?.id ?? ""}
        onSelectScope={(id) => setDogOverride(id)}
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            className="min-h-[36px] px-3 py-1.5 text-[12px]"
            onClick={stepBackward}
          >
            ←
          </Button>
          <span className="min-w-[140px] text-center font-barlow text-[18px] font-bold uppercase tracking-[0.03em] text-[var(--text-primary)]">
            {monthHeading}
          </span>
          <Button
            type="button"
            variant="secondary"
            className="min-h-[36px] px-3 py-1.5 text-[12px]"
            onClick={stepForward}
          >
            →
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="min-h-[36px] px-3 py-1.5 text-[12px]"
            onClick={() => setSelectedYmdOverride(todayYmd)}
          >
            Today
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Calendar category filter"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as TimelineCategoryKey | "all")
            }
            className="min-h-[38px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
          >
            <option value="all">All Categories</option>
            <option value="training">Training</option>
            <option value="sc">S&amp;C</option>
            <option value="health">Health</option>
            <option value="goal">Goals</option>
            <option value="milestone">Milestones</option>
            {sportEnabled ? <option value="competition">Sport</option> : null}
          </select>

          <div className="inline-flex rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] p-0.5">
            {(["month", "week", "day"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`rounded-[8px] px-3 py-1.5 font-inter text-[12px] font-medium capitalize transition-colors ${
                  viewMode === m
                    ? "bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {viewMode === "month" && selectedYmd ? (
        <Card padding="sm" className="space-y-2 border-[var(--border-hairline)] bg-[var(--bg-section)]">
          <div className="grid grid-cols-7 gap-1 text-center font-inter text-[11px] font-medium text-[var(--text-muted)]">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {monthCells.map((cellYmd) => {
              const inMonth = cellYmd.slice(0, 7) === currentMonthPrefix;
              const isSelected = cellYmd === selectedYmd;
              const isToday = cellYmd === todayYmd;
              const count = countsByDate.get(cellYmd) ?? 0;
              return (
                <button
                  key={cellYmd}
                  type="button"
                  onClick={() => setSelectedYmdOverride(cellYmd)}
                  className={`flex min-h-[52px] flex-col items-center justify-between rounded-[10px] p-1.5 font-inter text-[13px] transition-colors ${
                    isSelected
                      ? "bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : isToday
                        ? "border border-[var(--accent-mint)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                        : inMonth
                          ? "bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border hover:border-[var(--accent-moss)]"
                          : "bg-transparent text-[var(--text-muted)] opacity-55"
                  }`}
                >
                  <span>{Number(cellYmd.slice(8, 10))}</span>
                  {count > 0 ? (
                    <span
                      className={`font-inter text-[10px] font-semibold ${
                        isSelected ? "text-white" : "text-[var(--accent-mint)]"
                      }`}
                    >
                      {count}
                    </span>
                  ) : (
                    <span className="h-[14px]" />
                  )}
                </button>
              );
            })}
          </div>
        </Card>
      ) : null}

      {viewMode === "week" && selectedYmd ? (
        <div className="space-y-3">
          <div className="grid grid-cols-7 gap-1.5">
            {weekDays.map((dayYmd) => {
              const isSelected = dayYmd === selectedYmd;
              const isToday = dayYmd === todayYmd;
              const count = countsByDate.get(dayYmd) ?? 0;
              return (
                <button
                  key={dayYmd}
                  type="button"
                  onClick={() => setSelectedYmdOverride(dayYmd)}
                  className={`flex flex-col items-center gap-1 rounded-[10px] border p-2 font-inter text-[12px] ${
                    isSelected
                      ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : isToday
                        ? "border-[var(--accent-mint)] bg-[var(--bg-section)] text-[var(--text-primary)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)]"
                  }`}
                >
                  <span className="text-[11px] opacity-80">
                    {new Intl.DateTimeFormat("en-GB", {
                      weekday: "short",
                      timeZone: "UTC",
                    }).format(new Date(`${dayYmd}T00:00:00Z`))}
                  </span>
                  <span className="text-[15px] font-bold">
                    {Number(dayYmd.slice(8, 10))}
                  </span>
                  <span className="text-[11px]">{count > 0 ? `${count}` : "·"}</span>
                </button>
              );
            })}
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="secondary"
              className="min-h-[36px] px-3 py-1.5 text-[12px]"
              onClick={() => setViewMode("day")}
            >
              View Day
            </Button>
          </div>
        </div>
      ) : null}

      {/* Selected Day Records List (shown across Month, Week, and Day) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-barlow text-[19px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
            {selectedYmd ? formatRegionalDate(selectedYmd, df, tz) : "Selected Date"} ·{" "}
            {selectedDayEntries.length} record{selectedDayEntries.length === 1 ? "" : "s"}
          </h2>
        </div>

        {selectedDayEntries.length === 0 ? (
          categoryFilter !== "all" ? (
            <EmptyState
              icon="search"
              title="No Matching Records on This Date"
              description="Try clearing your category filter or select another date."
              action={
                <Button variant="secondary" onClick={() => setCategoryFilter("all")}>
                  Clear Category Filter
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon="calendar"
              title="No Records on This Date"
              description="Choose another date or add a record."
              action={<Button onClick={() => setAddOpen(true)}>Add Record</Button>}
            />
          )
        ) : (
          <div className="space-y-2.5">{selectedDayEntries.map(renderEntryCard)}</div>
        )}
      </section>

      <AddRecordChooserModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        dogId={activeDog?.id ?? null}
        selectedDateYmd={selectedYmd}
      />
    </Container>
  );
}

export function CalendarSearchView() {
  const sp = useSearchParams();
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const dogId = sp.get("dogId") ?? "";
  const initialCategory =
    (sp.get("category") as TimelineCategoryKey | "all") || "all";
  const returnDate = sp.get("date") ?? "";
  const returnView = sp.get("view") ?? "month";

  const [query, setQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState<TimelineCategoryKey | "all">(
    initialCategory,
  );
  const inputRef = useRef<HTMLInputElement | null>(null);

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
      recentRows,
    ] = await Promise.all([
      db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
      db.sessions.filter((s) => !s.isDeleted).toArray(),
      db.healthRecords.filter((h) => !h.isDeleted).toArray(),
      db.goals.filter((g) => !g.isDeleted).toArray(),
      db.competitions.filter((c) => !c.isDeleted).toArray(),
      db.timelineAnnotations.filter((a) => !a.isDeleted).toArray(),
      db.mediaItems.filter((m) => !m.isDeleted).toArray(),
      db.recentSearches
        .where("[ownerUserId+scope]")
        .equals([accountCtx.ownerUserId, "calendar"])
        .toArray(),
    ]);

    return {
      dogs,
      sessions,
      healthRecords,
      goals,
      competitions,
      annotations,
      mediaItems,
      recents: recentRows
        .filter((r) => !dogId || r.dogId === dogId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  }, [accountCtx.ownerUserId, dogId]);

  const activeDog = snapshot?.dogs.find((d) => d.id === dogId) ?? snapshot?.dogs[0] ?? null;

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!snapshot || !activeDog || !q) return [];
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
    return built.filter((e) => {
      if (e.dogId !== activeDog.id || e.isTimelineArchived || e.isOriginalDeleted) {
        return false;
      }
      if (searchCategory !== "all" && e.categoryKey !== searchCategory) return false;
      return e.searchableText.includes(q);
    });
  }, [snapshot, activeDog, sportEnabled, query, searchCategory]);

  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tf = regional?.timeFormat ?? "24h";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  const handleCancel = () => {
    router.push(
      `${APP_ROUTES.calendar}?dogId=${encodeURIComponent(activeDog?.id ?? "")}&category=${encodeURIComponent(initialCategory)}${returnDate ? `&date=${encodeURIComponent(returnDate)}` : ""}&view=${encodeURIComponent(returnView)}` as Route,
    );
  };

  return (
    <Container preset="settings" className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 py-1.5">
          <UlvenikIcon action="action.search" size={16} className="text-[var(--text-muted)]" />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!query.trim()) return;
              await saveRecentSearchQuery(
                accountCtx.ownerUserId,
                "calendar",
                activeDog?.id ?? null,
                query,
              );
            }}
            className="flex flex-1 items-center"
          >
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search records..."
              className="min-h-[38px] w-full bg-transparent font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </form>
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="rounded px-2 py-1 text-[12px] text-[var(--text-muted)]"
            >
              ×
            </button>
          ) : null}
        </div>

        <Button type="button" variant="secondary" onClick={handleCancel}>
          Cancel
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-inter text-[13px] text-[var(--text-secondary)]">
          All dates · {activeDog?.name ?? "Dog"}
        </p>
        <select
          aria-label="Search category"
          value={searchCategory}
          onChange={(e) =>
            setSearchCategory(e.target.value as TimelineCategoryKey | "all")
          }
          className="min-h-[38px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
        >
          <option value="all">All Categories</option>
          <option value="training">Training</option>
          <option value="sc">S&amp;C</option>
          <option value="health">Health</option>
          <option value="goal">Goals</option>
          <option value="milestone">Milestones</option>
          {sportEnabled ? <option value="competition">Sport</option> : null}
        </select>
      </div>

      {!query.trim() ? (
        <div className="space-y-4">
          {snapshot && snapshot.recents.length > 0 ? (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="font-barlow text-[16px] font-bold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  Recent Searches
                </p>
                <button
                  type="button"
                  onClick={() =>
                    clearRecentSearches(
                      accountCtx.ownerUserId,
                      "calendar",
                      activeDog?.id ?? null,
                    )
                  }
                  className="font-inter text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Clear All
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {snapshot.recents.map((r) => (
                  <div
                    key={r.id}
                    className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] ps-3 pe-1.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => setQuery(r.query)}
                      className="font-inter text-[13px] text-[var(--text-primary)]"
                    >
                      {r.query}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRecentSearchEntry(r.id)}
                      className="px-1.5 text-[11px] text-[var(--text-muted)]"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <EmptyState
            icon="search"
            title="Search Calendar Records"
            description="Search your dog's records by title, notes or attachment name."
          />
        </div>
      ) : matching.length === 0 ? (
        <EmptyState
          icon="search"
          title="No Matching Records"
          description="Try another search term."
          action={
            searchCategory !== "all" ? (
              <Button variant="secondary" onClick={() => setSearchCategory("all")}>
                Clear Category Filter
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-2.5">
          {matching.map((entry) => (
            <Card
              key={entry.uid}
              padding="sm"
              className="border-[var(--border-hairline)] bg-[var(--bg-section)]"
            >
              <Link
                href={entry.routeHref as Route}
                onClick={() =>
                  saveRecentSearchQuery(
                    accountCtx.ownerUserId,
                    "calendar",
                    activeDog?.id ?? null,
                    query,
                  )
                }
                className="flex items-center justify-between gap-3 px-4 py-3.5"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                    {entry.title}
                  </p>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    {entry.categoryLabel} · {formatEntryDateDisplay(entry, df, tf, tz)}
                  </p>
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
      )}
    </Container>
  );
}
