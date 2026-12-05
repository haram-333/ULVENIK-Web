"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import {
  buildTimelineEntries,
  findMemoryGroups,
  formatEntryDateDisplay,
  type MemoryItem,
  type TimelineCategoryKey,
} from "@/core/domain/timeline";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { TimelineDogScopeBanner } from "./TimelineShared";

export function TimelineMemoriesView() {
  const sp = useSearchParams();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const [dogOverride, setDogOverride] = useState<string | null>(sp.get("dogId"));
  const [categoryFilter, setCategoryFilter] = useState<TimelineCategoryKey | "all">(
    "all",
  );
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [previewCardUrl, setPreviewCardUrl] = useState<string | null>(null);
  const [previewFilename, setPreviewFilename] = useState("Ulvenik_Memory.png");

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
      nowIso: new Date().toISOString(),
    };
  }, []);

  const dogs = snapshot?.dogs ?? [];
  const activeDog = dogs.find((d) => d.id === dogOverride) ?? dogs[0] ?? null;

  const memories = useMemo(() => {
    if (!snapshot || !activeDog) return null;
    const entries = buildTimelineEntries({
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
    return findMemoryGroups(
      entries,
      activeDog.id,
      new Date(snapshot.nowIso),
      regional?.timeZoneIana ?? "Europe/London",
    );
  }, [snapshot, activeDog, sportEnabled, regional?.timeZoneIana]);

  const filterMemoryList = (list: readonly MemoryItem[]) =>
    list.filter((m) => {
      if (categoryFilter !== "all" && m.entry.categoryKey !== categoryFilter) {
        return false;
      }
      if (yearFilter !== "all" && !m.entry.originalDate.startsWith(yearFilter)) {
        return false;
      }
      return true;
    });

  const onThisDayFiltered = memories ? filterMemoryList(memories.onThisDay) : [];
  const thisMonthFiltered = memories ? filterMemoryList(memories.thisMonth) : [];

  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tf = regional?.timeFormat ?? "24h";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  const handleCopyMemoryLink = async (item: MemoryItem) => {
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      await navigator.clipboard.writeText(`${origin}${item.entry.routeHref}`);
      setShareNote("Memory link copied. Only accounts with access can view private notes.");
    } catch {
      setShareNote("Could not copy memory link. Please try again.");
    }
  };

  const handlePreviewMemoryCard = async (item: MemoryItem) => {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#121212";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#1C1C1C";
    ctx.fillRect(36, 36, canvas.width - 72, canvas.height - 72);

    ctx.fillStyle = "#4A8F7D";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(`ULVENIK · ${item.anniversaryLabel.toUpperCase()}`, 72, 98);

    ctx.fillStyle = "#F5F5F5";
    ctx.font = "bold 44px sans-serif";
    ctx.fillText(item.entry.title.slice(0, 38), 72, 180);

    ctx.fillStyle = "#C9C9C9";
    ctx.font = "24px sans-serif";
    ctx.fillText(
      `${item.entry.dogName} · ${item.entry.categoryLabel} · ${formatEntryDateDisplay(item.entry, df, tf, tz)}`,
      72,
      235,
    );

    if (item.entry.notes) {
      ctx.fillStyle = "#8E8E8E";
      ctx.font = "20px sans-serif";
      ctx.fillText(item.entry.notes.slice(0, 68), 72, 310);
    }

    ctx.fillStyle = "#4A8F7D";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("TRAIN · RECORD · PROGRESS", 72, 468);

    setPreviewFilename(
      `Ulvenik_Memory_${item.entry.originalDate.slice(0, 10)}.png`,
    );
    setPreviewCardUrl(canvas.toDataURL("image/png"));
  };

  const renderMemoryCard = (item: MemoryItem) => (
    <Card key={item.entry.uid} className="space-y-3 border-[var(--border-hairline)] bg-[var(--bg-section)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="font-barlow text-[13px] font-bold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
            {item.anniversaryLabel}
          </p>
          <Link
            href={item.entry.routeHref as Route}
            className="block font-inter text-[16px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent-mint)]"
          >
            {item.entry.title}
          </Link>
          <p className="font-inter text-[12px] text-[var(--text-muted)]">
            {item.entry.categoryLabel} · {formatEntryDateDisplay(item.entry, df, tf, tz)}
          </p>
        </div>

        <Link href={item.entry.routeHref as Route}>
          <Button variant="secondary" className="min-h-[36px] px-3 py-1.5 text-[12px]">
            Open Record
          </Button>
        </Link>
      </div>

      {item.entry.notes ? (
        <p className="line-clamp-2 font-inter text-[13px] text-[var(--text-secondary)]">
          {item.entry.notes}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2 pt-1">
        <Button
          type="button"
          variant="ghost"
          className="min-h-[36px] px-3 py-1.5 text-[12px]"
          onClick={() => handleCopyMemoryLink(item)}
        >
          Copy Link
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="min-h-[36px] px-3 py-1.5 text-[12px]"
          onClick={() => handlePreviewMemoryCard(item)}
        >
          Save Memory Card
        </Button>
      </div>
    </Card>
  );

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href={`${APP_ROUTES.timeline}${activeDog ? `?dogId=${encodeURIComponent(activeDog.id)}` : ""}` as Route}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Timeline
        </Link>
      </div>

      <SectionHeader
        eyebrow="Anniversaries"
        title="Memories"
        subtitle="Eligible historical records resurfacing on their calendar anniversaries."
      />

      <TimelineDogScopeBanner
        dogs={dogs}
        selectedScope={activeDog?.id ?? ""}
        onSelectScope={(id) => {
          setDogOverride(id);
          setYearFilter("all");
        }}
      />

      {shareNote ? (
        <Card padding="sm" className="border-[var(--accent-mint)]/40 bg-[var(--accent-primary)]/10">
          <p className="font-inter text-[13px] text-[var(--text-primary)]">
            {shareNote}
          </p>
        </Card>
      ) : null}

      {memories && memories.totalMemories > 0 ? (
        <div className="flex flex-wrap gap-2.5">
          <select
            aria-label="Filter category"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as TimelineCategoryKey | "all")
            }
            className="min-h-[42px] rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] text-[var(--text-primary)]"
          >
            <option value="all">All Categories</option>
            <option value="training">Training</option>
            <option value="sc">S&amp;C</option>
            <option value="health">Health</option>
            <option value="goal">Goals</option>
            <option value="milestone">Milestones</option>
            {sportEnabled ? <option value="competition">Sport</option> : null}
          </select>

          <select
            aria-label="Browse Memories by Year"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="min-h-[42px] rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] text-[var(--text-primary)]"
          >
            <option value="all">All Years</option>
            {memories.availableYears.map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {!memories || memories.totalMemories === 0 ? (
        <EmptyState
          icon="history"
          title="No Memories Yet"
          description="Memories from previous years will appear here around their anniversaries as your dog's Timeline grows."
          action={
            <Link
              href={`${APP_ROUTES.timeline}${activeDog ? `?dogId=${encodeURIComponent(activeDog.id)}` : ""}` as Route}
            >
              <Button>Go to Timeline</Button>
            </Link>
          }
        />
      ) : onThisDayFiltered.length === 0 && thisMonthFiltered.length === 0 ? (
        <EmptyState
          icon="search"
          title="No Matching Memories"
          description="Try a different category or year to see more memories."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setCategoryFilter("all");
                setYearFilter("all");
              }}
            >
              Clear Filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {onThisDayFiltered.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                On This Day
              </h2>
              <div className="space-y-3">
                {onThisDayFiltered.map(renderMemoryCard)}
              </div>
            </section>
          ) : null}

          {thisMonthFiltered.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                This Month
              </h2>
              <div className="space-y-3">
                {thisMonthFiltered.map(renderMemoryCard)}
              </div>
            </section>
          ) : null}
        </div>
      )}

      <ResponsiveModalOrSheet
        open={Boolean(previewCardUrl)}
        onClose={() => setPreviewCardUrl(null)}
        title="Memory Card Preview"
      >
        <div className="space-y-4">
          {previewCardUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewCardUrl}
              alt="Memory card preview"
              className="w-full rounded-[12px] border border-[var(--border-hairline)]"
            />
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPreviewCardUrl(null)}>
              Cancel
            </Button>
            {previewCardUrl ? (
              <a href={previewCardUrl} download={previewFilename}>
                <Button>Save Image</Button>
              </a>
            ) : null}
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
