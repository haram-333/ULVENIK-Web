"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  DogRecord,
  HealthReminderRecord,
  SessionRecord,
} from "@/core/db/schema";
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
import { commitLocalEntityMutation, createBaseFields } from "@/core/sync/sync-engine";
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

type CalendarCategoryFilter = TimelineCategoryKey | "reminder" | "all";

interface CalendarItem {
  readonly uid: string;
  readonly dogId: string;
  readonly dogName: string;
  readonly categoryFilterKey: CalendarCategoryFilter;
  readonly categoryLabel: string;
  readonly title: string;
  readonly dateIso: string;
  readonly hasExplicitTime: boolean;
  readonly durationSeconds: number;
  readonly locationName: string | null;
  readonly notes: string | null;
  readonly routeHref: string;
  readonly searchableText: string;
  readonly timelineEntry?: TimelineEntry;
}

function buildCalendarItems(params: {
  readonly dogs: readonly DogRecord[];
  readonly timelineEntries: readonly TimelineEntry[];
  readonly sessions: readonly SessionRecord[];
  readonly reminders: readonly HealthReminderRecord[];
  readonly sportEnabled: boolean;
}): CalendarItem[] {
  const dogMap = new Map(params.dogs.map((d) => [d.id, d.name]));
  const items: CalendarItem[] = [];

  for (const e of params.timelineEntries) {
    if (e.isTimelineArchived || e.isOriginalDeleted) continue;
    if (e.categoryKey === "competition" && !params.sportEnabled) continue;
    items.push({
      uid: e.uid,
      dogId: e.dogId,
      dogName: e.dogName,
      categoryFilterKey: e.categoryKey,
      categoryLabel: e.categoryKey === "sc" ? "Strength & Conditioning (S&C)" : e.categoryLabel,
      title: e.title,
      dateIso: e.originalDate,
      hasExplicitTime: e.hasExplicitTime,
      durationSeconds: e.durationSeconds,
      locationName: e.locationLabel,
      notes: e.notes,
      routeHref: e.routeHref,
      searchableText: `${e.searchableText} ${e.dogName.toLowerCase()}`,
      timelineEntry: e,
    });
  }

  // Scheduled sessions (calendar events created directly on the calendar/home schedule)
  for (const s of params.sessions) {
    if (s.isDeleted || s.isDraft || !s.isScheduled) continue;
    if (s.scheduledStatus === "cancelled") continue;
    if (s.category === "sport" && !params.sportEnabled) continue;
    const dogName = dogMap.get(s.dogId) ?? "Unknown Dog";
    const dateIso = s.scheduledAtIso || s.originalDate;
    const catKey: CalendarCategoryFilter =
      s.category === "sc" ? "sc" : s.category === "sport" ? "competition" : "training";
    const catLabel =
      s.category === "sc"
        ? "Strength & Conditioning (S&C)"
        : s.category === "sport"
          ? "Sport"
          : "Training";
    items.push({
      uid: `scheduled:${s.id}`,
      dogId: s.dogId,
      dogName,
      categoryFilterKey: catKey,
      categoryLabel: `${catLabel} · Scheduled`,
      title: s.title,
      dateIso,
      hasExplicitTime: /T\d{2}:\d{2}/.test(dateIso),
      durationSeconds: s.durationSeconds,
      locationName: s.locationName ?? null,
      notes: s.notes ?? null,
      routeHref: `/sessions/${s.id}`,
      searchableText: [s.title, catLabel, dogName, s.locationName ?? "", s.notes ?? ""]
        .join(" ")
        .toLowerCase(),
    });
  }

  // Reminders
  for (const r of params.reminders) {
    if (r.isDeleted || r.actionStatus === "dismissed") continue;
    const dogName = dogMap.get(r.dogId) ?? "Unknown Dog";
    items.push({
      uid: `reminder:${r.id}`,
      dogId: r.dogId,
      dogName,
      categoryFilterKey: "reminder",
      categoryLabel: "Reminder",
      title: r.title,
      dateIso: r.dueAtIso,
      hasExplicitTime: /T\d{2}:\d{2}/.test(r.dueAtIso),
      durationSeconds: 0,
      locationName: null,
      notes: r.notes ?? null,
      routeHref: `/dogs/${r.dogId}/health`,
      searchableText: [r.title, "reminder", r.category, dogName, r.notes ?? ""]
        .join(" ")
        .toLowerCase(),
    });
  }

  return items;
}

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
  const [categoryFilter, setCategoryFilter] = useState<CalendarCategoryFilter>(
    (sp.get("category") as CalendarCategoryFilter) || "all",
  );
  const [addOpen, setAddOpen] = useState(false);
  const [createEventOpen, setCreateEventOpen] = useState(false);
  const [eventDogId, setEventDogId] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [eventCategory, setEventCategory] = useState<
    "training" | "sc" | "sport" | "reminder"
  >("training");
  const [eventDate, setEventDate] = useState("");
  const [eventTime, setEventTime] = useState("09:00");
  const [eventDurationMinutes, setEventDurationMinutes] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [eventSaving, setEventSaving] = useState(false);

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
      healthReminders,
    ] = await Promise.all([
      db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
      db.sessions.filter((s) => !s.isDeleted).toArray(),
      db.healthRecords.filter((h) => !h.isDeleted).toArray(),
      db.goals.filter((g) => !g.isDeleted).toArray(),
      db.competitions.filter((c) => !c.isDeleted).toArray(),
      db.timelineAnnotations.filter((a) => !a.isDeleted).toArray(),
      db.mediaItems.filter((m) => !m.isDeleted).toArray(),
      db.healthReminders.filter((r) => !r.isDeleted).toArray(),
    ]);

    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      sessions,
      healthRecords,
      goals,
      competitions,
      annotations,
      mediaItems,
      healthReminders,
      todayYmd: new Date().toISOString().slice(0, 10),
    };
  }, []);

  const dogs = snapshot?.dogs ?? [];
  const selectedScope =
    dogOverride && dogOverride !== ALL_DOGS_SCOPE && dogs.some((d) => d.id === dogOverride)
      ? dogOverride
      : ALL_DOGS_SCOPE;
  const activeDog =
    selectedScope === ALL_DOGS_SCOPE
      ? null
      : (dogs.find((d) => d.id === selectedScope) ?? null);
  const todayYmd = snapshot?.todayYmd ?? "";
  const selectedYmd = selectedYmdOverride || todayYmd;

  const dogEntries = useMemo(() => {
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
    const allItems = buildCalendarItems({
      dogs: snapshot.dogs,
      timelineEntries: built,
      sessions: snapshot.sessions,
      reminders: snapshot.healthReminders,
      sportEnabled,
    });
    return allItems.filter(
      (item) =>
        (selectedScope === ALL_DOGS_SCOPE || item.dogId === selectedScope) &&
        (categoryFilter === "all" || item.categoryFilterKey === categoryFilter),
    );
  }, [snapshot, selectedScope, sportEnabled, categoryFilter]);

  const countsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of dogEntries) {
      const ymd = e.dateIso.slice(0, 10);
      map.set(ymd, (map.get(ymd) ?? 0) + 1);
    }
    return map;
  }, [dogEntries]);

  const selectedDayEntries = useMemo(() => {
    if (!selectedYmd) return [];
    const matching = dogEntries.filter(
      (e) => e.dateIso.slice(0, 10) === selectedYmd,
    );
    const timed = matching
      .filter((e) => e.hasExplicitTime)
      .sort((a, b) => a.dateIso.localeCompare(b.dateIso));
    const untimed = matching.filter((e) => !e.hasExplicitTime);
    return [...timed, ...untimed];
  }, [dogEntries, selectedYmd]);

  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tf = regional?.timeFormat ?? "24h";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  const monthCells = selectedYmd ? buildMonthCells(selectedYmd) : [];
  const weekDays = selectedYmd ? buildWeekDays(selectedYmd) : [];
  const currentMonthPrefix = selectedYmd.slice(0, 7);

  const monthHeading = selectedYmd
    ? new Intl.DateTimeFormat("en-GB", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${selectedYmd.slice(0, 7)}-01T00:00:00Z`))
    : "";

  const navigationHeading =
    viewMode === "month"
      ? monthHeading
      : viewMode === "week" && weekDays.length === 7
        ? `${formatRegionalDate(weekDays[0], df, tz)} – ${formatRegionalDate(weekDays[6], df, tz)}`
        : selectedYmd
          ? formatRegionalDate(selectedYmd, df, tz)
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

  const openCreateEventModal = () => {
    setEventDogId(activeDog?.id ?? dogs[0]?.id ?? "");
    setEventTitle("");
    setEventCategory("training");
    setEventDate(selectedYmd || todayYmd);
    setEventTime("09:00");
    setEventDurationMinutes("");
    setEventLocation("");
    setCreateEventOpen(true);
  };

  const handleCreateCalendarEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDogId = eventDogId || activeDog?.id || dogs[0]?.id;
    if (!targetDogId || !eventTitle.trim() || !eventDate) return;
    setEventSaving(true);
    try {
      const db = getUlvenikDb();
      const nowIso = new Date().toISOString();
      const ctx = {
        ownerUserId: accountCtx.ownerUserId,
        deviceId: accountCtx.deviceId,
      };
      const scheduledAtIso = eventTime
        ? `${eventDate}T${eventTime}:00.000Z`
        : `${eventDate}T00:00:00.000Z`;
      const parsedMinutes = Number(eventDurationMinutes);
      const durationSeconds =
        Number.isFinite(parsedMinutes) && parsedMinutes > 0
          ? Math.round(parsedMinutes * 60)
          : 0;

      if (eventCategory === "reminder") {
        const reminder: HealthReminderRecord = {
          ...createBaseFields(ctx, nowIso),
          dogId: targetDogId,
          title: eventTitle.trim(),
          category: "custom",
          dueAtIso: scheduledAtIso,
          repeatRule: "none",
          actionStatus: "pending",
          notes: eventLocation.trim() ? `Location: ${eventLocation.trim()}` : null,
        };
        await commitLocalEntityMutation(
          db.healthReminders,
          "health_reminder",
          reminder,
          "create",
          1,
        );
      } else {
        const session: SessionRecord = {
          ...createBaseFields(ctx, nowIso),
          dogId: targetDogId,
          category:
            eventCategory === "sport" && sportEnabled
              ? "sport"
              : eventCategory === "sc"
                ? "sc"
                : "training",
          title: eventTitle.trim(),
          originalDate: scheduledAtIso,
          durationSeconds,
          timerUsed: false,
          locationName: eventLocation.trim() || null,
          trainingItems: [],
          scItems: [],
          sportItems: [],
          rewardIds: [],
          equipmentIds: [],
          mediaIds: [],
          isDraft: false,
          isScheduled: true,
          scheduledAtIso,
          scheduledStatus: "planned",
        };
        await commitLocalEntityMutation(db.sessions, "session", session, "create", 1);
      }
      setSelectedYmdOverride(eventDate);
      setCreateEventOpen(false);
    } finally {
      setEventSaving(false);
    }
  };

  const renderEntryCard = (entry: CalendarItem) => (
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
            {entry.timelineEntry?.sourceType === "competition" &&
            entry.timelineEntry.competitionStatus ? (
              <span
                className={`rounded-[6px] px-2 py-0.5 font-inter text-[11px] font-semibold capitalize ${
                  entry.timelineEntry.competitionStatus === "cancelled" ||
                  entry.timelineEntry.competitionStatus === "withdrawn"
                    ? "bg-[#B45353]/15 text-[#E06C6C]"
                    : entry.timelineEntry.competitionStatus === "completed"
                      ? "bg-[var(--accent-primary)]/20 text-[var(--accent-mint)]"
                      : "bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                }`}
              >
                {entry.timelineEntry.competitionStatus}
              </span>
            ) : null}
            {selectedScope === ALL_DOGS_SCOPE ? (
              <span className="font-inter text-[12px] font-medium text-[var(--accent-mint)]">
                · {entry.dogName}
              </span>
            ) : null}
          </div>
          <p className="font-inter text-[12px] text-[var(--text-muted)]">
            {entry.timelineEntry
              ? entry.hasExplicitTime
                ? formatEntryDateDisplay(entry.timelineEntry, df, tf, tz)
                : "Time not recorded"
              : entry.hasExplicitTime
                ? formatRegionalDate(entry.dateIso, df, tz)
                : "Time not recorded"}
            {entry.durationSeconds > 0
              ? ` · ${formatDurationCompact(entry.durationSeconds)}`
              : ""}
            {entry.locationName ? ` · ${entry.locationName}` : ""}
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
        <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <Link
            href={`${APP_ROUTES.calendarSearch}?dogId=${encodeURIComponent(activeDog?.id ?? ALL_DOGS_SCOPE)}&category=${encodeURIComponent(categoryFilter)}&date=${encodeURIComponent(selectedYmd)}&view=${encodeURIComponent(viewMode)}` as Route}
            className="w-full sm:w-auto"
          >
            <Button variant="secondary" className="w-full px-3 text-[13px] sm:w-auto sm:px-5 sm:text-[14px]">Search</Button>
          </Link>
          <Button variant="secondary" className="w-full px-3 text-[13px] sm:w-auto sm:px-5 sm:text-[14px]" onClick={openCreateEventModal}>
            Create Event
          </Button>
          <Button className="w-full px-3 text-[13px] sm:w-auto sm:px-5 sm:text-[14px]" onClick={() => setAddOpen(true)}>Add Record</Button>
        </div>
      </div>

      <SectionHeader eyebrow="Saved Records" title="Timeline Calendar" />

      <TimelineDogScopeBanner
        dogs={dogs}
        selectedScope={selectedScope}
        onSelectScope={(id) => setDogOverride(id)}
        allowAllDogs
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <Button
            type="button"
            variant="secondary"
            aria-label={`Previous ${viewMode}`}
            className="min-h-[36px] px-2.5 py-1.5 text-[12px] sm:px-3"
            onClick={stepBackward}
          >
            ←
          </Button>
          <span className="min-w-0 text-center font-barlow text-[17px] font-bold uppercase tracking-[0.03em] text-[var(--text-primary)] sm:min-w-[140px] sm:text-[18px]">
            {navigationHeading}
          </span>
          <Button
            type="button"
            variant="secondary"
            aria-label={`Next ${viewMode}`}
            className="min-h-[36px] px-2.5 py-1.5 text-[12px] sm:px-3"
            onClick={stepForward}
          >
            →
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="min-h-[36px] px-2.5 py-1.5 text-[12px] sm:px-3"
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
              setCategoryFilter(e.target.value as CalendarCategoryFilter)
            }
            className="min-h-[38px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
          >
            <option value="all">All Categories</option>
            <option value="training">Training</option>
            <option value="sc">Strength &amp; Conditioning (S&amp;C)</option>
            <option value="health">Health</option>
            <option value="goal">Goals</option>
            <option value="milestone">Milestones</option>
            <option value="reminder">Reminders</option>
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
                  className={`flex h-[56px] flex-col items-center justify-between rounded-[10px] p-1 font-inter text-[13px] transition-colors sm:h-[64px] sm:p-1.5 ${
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
        dogId={activeDog?.id ?? dogs[0]?.id ?? null}
        selectedDateYmd={selectedYmd}
      />

      <ResponsiveModalOrSheet
        open={createEventOpen}
        onClose={() => setCreateEventOpen(false)}
        title="Create Calendar Event"
      >
        <form onSubmit={handleCreateCalendarEvent} className="space-y-4">
          {dogs.length === 0 ? (
            <p className="font-inter text-[14px] text-[var(--text-secondary)]">
              Add a dog first before creating a calendar event.
            </p>
          ) : (
            <>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Dog
                </label>
                <select
                  value={eventDogId || activeDog?.id || dogs[0]?.id || ""}
                  onChange={(e) => setEventDogId(e.target.value)}
                  className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                >
                  {dogs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Event Title
                </label>
                <input
                  type="text"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="Enter event title"
                  className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Category
                </label>
                <select
                  value={eventCategory}
                  onChange={(e) =>
                    setEventCategory(
                      e.target.value as "training" | "sc" | "sport" | "reminder",
                    )
                  }
                  className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                >
                  <option value="training">Training</option>
                  <option value="sc">Strength &amp; Conditioning (S&amp;C)</option>
                  {sportEnabled ? <option value="sport">Sport</option> : null}
                  <option value="reminder">Reminder</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block font-inter text-[13px] font-medium">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block font-inter text-[13px] font-medium">
                    Time
                  </label>
                  <input
                    type="time"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Duration
                </label>
                <input
                  type="number"
                  min={0}
                  value={eventDurationMinutes}
                  onChange={(e) => setEventDurationMinutes(e.target.value)}
                  placeholder="Enter duration in minutes"
                  className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Location
                </label>
                <input
                  type="text"
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  placeholder="Enter location"
                  className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setCreateEventOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={eventSaving}>
                  {eventSaving ? "Saving..." : "Save Event"}
                </Button>
              </div>
            </>
          )}
        </form>
      </ResponsiveModalOrSheet>
    </Container>
  );
}

export function CalendarSearchView() {
  const sp = useSearchParams();
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const dogId = sp.get("dogId") ?? ALL_DOGS_SCOPE;
  const initialCategory =
    (sp.get("category") as CalendarCategoryFilter) || "all";
  const returnDate = sp.get("date") ?? "";
  const returnView = sp.get("view") ?? "month";

  const [query, setQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState<CalendarCategoryFilter>(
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
      healthReminders,
      recentRows,
    ] = await Promise.all([
      db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
      db.sessions.filter((s) => !s.isDeleted).toArray(),
      db.healthRecords.filter((h) => !h.isDeleted).toArray(),
      db.goals.filter((g) => !g.isDeleted).toArray(),
      db.competitions.filter((c) => !c.isDeleted).toArray(),
      db.timelineAnnotations.filter((a) => !a.isDeleted).toArray(),
      db.mediaItems.filter((m) => !m.isDeleted).toArray(),
      db.healthReminders.filter((r) => !r.isDeleted).toArray(),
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
      healthReminders,
      recents: recentRows
        .filter((r) => dogId === ALL_DOGS_SCOPE || !dogId || r.dogId === dogId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  }, [accountCtx.ownerUserId, dogId]);

  const isAllDogs = !dogId || dogId === ALL_DOGS_SCOPE;
  const activeDog = isAllDogs
    ? null
    : (snapshot?.dogs.find((d) => d.id === dogId) ?? snapshot?.dogs[0] ?? null);

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!snapshot || !q) return [];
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
    const allItems = buildCalendarItems({
      dogs: snapshot.dogs,
      timelineEntries: built,
      sessions: snapshot.sessions,
      reminders: snapshot.healthReminders,
      sportEnabled,
    });
    return allItems.filter((item) => {
      if (!isAllDogs && activeDog && item.dogId !== activeDog.id) {
        return false;
      }
      if (searchCategory !== "all" && item.categoryFilterKey !== searchCategory) {
        return false;
      }
      return item.searchableText.includes(q);
    });
  }, [snapshot, isAllDogs, activeDog, sportEnabled, query, searchCategory]);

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
              placeholder="Search calendar events..."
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
          All dates · {activeDog ? activeDog.name : "All Dogs"}
        </p>
        <select
          aria-label="Search category"
          value={searchCategory}
          onChange={(e) =>
            setSearchCategory(e.target.value as CalendarCategoryFilter)
          }
          className="min-h-[38px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
        >
          <option value="all">All Categories</option>
          <option value="training">Training</option>
          <option value="sc">Strength &amp; Conditioning (S&amp;C)</option>
          <option value="health">Health</option>
          <option value="goal">Goals</option>
          <option value="milestone">Milestones</option>
          <option value="reminder">Reminders</option>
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
                    {entry.categoryLabel} ·{" "}
                    {entry.timelineEntry
                      ? formatEntryDateDisplay(entry.timelineEntry, df, tf, tz)
                      : formatRegionalDate(entry.dateIso, df, tz)}
                    {isAllDogs ? ` · ${entry.dogName}` : ""}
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
