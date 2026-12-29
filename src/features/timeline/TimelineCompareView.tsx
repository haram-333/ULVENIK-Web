"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { formatRegionalDate } from "@/core/domain/datetime";
import type { ExportFormat, GeneratedExportResult } from "@/core/domain/exports";
import {
  buildTimelineEntries,
  computeComparePeriods,
  getDefaultCompareMonthRanges,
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
import { ExportLifecyclePanel, TimelineDogScopeBanner } from "./TimelineShared";

export function TimelineCompareView() {
  const sp = useSearchParams();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const [dogOverride, setDogOverride] = useState<string | null>(sp.get("dogId"));
  const [categoryFilter, setCategoryFilter] = useState<TimelineCategoryKey | "all">(
    "all",
  );
  const [customRanges, setCustomRanges] = useState<{
    readonly firstStart: string;
    readonly firstEnd: string;
    readonly secondStart: string;
    readonly secondEnd: string;
  } | null>(null);

  const [datesOpen, setDatesOpen] = useState(false);
  const [draftFirstStart, setDraftFirstStart] = useState("");
  const [draftFirstEnd, setDraftFirstEnd] = useState("");
  const [draftSecondStart, setDraftSecondStart] = useState("");
  const [draftSecondEnd, setDraftSecondEnd] = useState("");

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("pdf");
  const [exportStatus, setExportStatus] = useState<
    "idle" | "preparing" | "ready" | "error"
  >("idle");
  const [exportResult, setExportResult] = useState<GeneratedExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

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

  const activeRanges = useMemo(() => {
    if (customRanges) return customRanges;
    if (!snapshot) {
      return {
        firstStart: "",
        firstEnd: "",
        secondStart: "",
        secondEnd: "",
      };
    }
    return getDefaultCompareMonthRanges(new Date(snapshot.nowIso));
  }, [customRanges, snapshot]);

  const dogEntries = useMemo(() => {
    if (!snapshot || !activeDog) return [];
    return buildTimelineEntries({
      dogs: snapshot.dogs,
      sessions: snapshot.sessions,
      healthRecords: snapshot.healthRecords,
      goals: snapshot.goals,
      competitions: snapshot.competitions,
      annotations: snapshot.annotations,
      mediaItems: snapshot.mediaItems,
      sportPackEnabled: sportEnabled,
      includeTimelineArchived: false,
    }).filter((e) => e.dogId === activeDog.id && !e.isTimelineArchived);
  }, [snapshot, activeDog, sportEnabled]);

  const comparison = useMemo(
    () =>
      computeComparePeriods(
        dogEntries,
        activeRanges.firstStart,
        activeRanges.firstEnd,
        activeRanges.secondStart,
        activeRanges.secondEnd,
        categoryFilter,
        sportEnabled,
      ),
    [dogEntries, activeRanges, categoryFilter, sportEnabled],
  );

  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tz = regional?.timeZoneIana ?? "Europe/London";
  const fmtSpan = (s: string, e: string) =>
    s && e
      ? `${formatRegionalDate(s, df, tz)} – ${formatRegionalDate(e, df, tz)}`
      : "—";

  const firstLabel = fmtSpan(activeRanges.firstStart, activeRanges.firstEnd);
  const secondLabel = fmtSpan(activeRanges.secondStart, activeRanges.secondEnd);
  const todayYmd = snapshot ? snapshot.nowIso.slice(0, 10) : "";

  const openDatesEditor = () => {
    setDraftFirstStart(activeRanges.firstStart);
    setDraftFirstEnd(activeRanges.firstEnd);
    setDraftSecondStart(activeRanges.secondStart);
    setDraftSecondEnd(activeRanges.secondEnd);
    setDatesOpen(true);
  };

  const applyPreset = (preset: "months" | "weeks") => {
    if (!snapshot) return;
    const now = new Date(snapshot.nowIso);
    if (preset === "months") {
      const m = getDefaultCompareMonthRanges(now);
      setDraftFirstStart(m.firstStart);
      setDraftFirstEnd(m.firstEnd);
      setDraftSecondStart(m.secondStart);
      setDraftSecondEnd(m.secondEnd);
      return;
    }
    const dow = now.getUTCDay() === 0 ? 7 : now.getUTCDay();
    const thisMon = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (dow - 1)),
    );
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const firstEnd = new Date(thisMon.getTime() - 86400000);
    const firstStart = new Date(thisMon.getTime() - 7 * 86400000);
    const secondEnd = new Date(thisMon.getTime() - 8 * 86400000);
    const secondStart = new Date(thisMon.getTime() - 14 * 86400000);
    setDraftFirstStart(fmt(firstStart));
    setDraftFirstEnd(fmt(firstEnd));
    setDraftSecondStart(fmt(secondStart));
    setDraftSecondEnd(fmt(secondEnd));
  };

  const draftInvalid =
    !draftFirstStart ||
    !draftFirstEnd ||
    !draftSecondStart ||
    !draftSecondEnd ||
    draftFirstEnd < draftFirstStart ||
    draftSecondEnd < draftSecondStart ||
    (todayYmd ? draftFirstEnd > todayYmd || draftSecondEnd > todayYmd : false);

  const handleRunCompareExport = async () => {
    if (!activeDog || !snapshot) return;
    setExportStatus("preparing");
    setExportError(null);
    setShareNote(null);
    try {
      const { generateCompareExportFile } = await import("@/core/domain/exports");
      const res = await generateCompareExportFile({
        dogName: activeDog.name,
        categoryLabel: categoryFilter === "all" ? "All Categories" : categoryFilter,
        firstRangeLabel: firstLabel,
        secondRangeLabel: secondLabel,
        result: comparison,
        format: exportFormat,
        exportDateIso: snapshot.nowIso,
      });
      setExportResult(res);
      setExportStatus("ready");
    } catch (err) {
      setExportError(err instanceof Error ? err.message : null);
      setExportStatus("error");
    }
  };

  const bothEmpty = comparison.firstTotal === 0 && comparison.secondTotal === 0;

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`${APP_ROUTES.timeline}${activeDog ? `?dogId=${encodeURIComponent(activeDog.id)}` : ""}` as Route}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Timeline
        </Link>
        <Button
          type="button"
          variant="secondary"
          disabled={bothEmpty}
          onClick={() => {
            setExportStatus("idle");
            setExportModalOpen(true);
          }}
        >
          Export Comparison
        </Button>
      </div>

      <SectionHeader
        eyebrow="Recorded Activity Comparison"
        title="Timeline Compare"
        subtitle="Compare what you recorded in two periods."
      />

      <TimelineDogScopeBanner
        dogs={dogs}
        selectedScope={activeDog?.id ?? ""}
        onSelectScope={(id) => setDogOverride(id)}
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Card padding="sm" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              First Date Range ({comparison.firstDays} days)
            </p>
            <Button
              type="button"
              variant="ghost"
              className="min-h-[36px] shrink-0 whitespace-nowrap px-3 py-1.5 text-[12px]"
              onClick={openDatesEditor}
            >
              Change dates
            </Button>
          </div>
          <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
            {firstLabel}
          </p>
        </Card>

        <Card padding="sm" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Second Date Range ({comparison.secondDays} days)
            </p>
            <Button
              type="button"
              variant="ghost"
              className="min-h-[36px] shrink-0 whitespace-nowrap px-3 py-1.5 text-[12px]"
              onClick={openDatesEditor}
            >
              Change dates
            </Button>
          </div>
          <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
            {secondLabel}
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          type="button"
          variant="secondary"
          onClick={() =>
            setCustomRanges({
              firstStart: activeRanges.secondStart,
              firstEnd: activeRanges.secondEnd,
              secondStart: activeRanges.firstStart,
              secondEnd: activeRanges.firstEnd,
            })
          }
        >
          Swap Dates
        </Button>

        <select
          aria-label="Category filter"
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

        {comparison.rangesOverlap ? (
          <span className="font-inter text-[12px] text-[var(--text-muted)]">
            · Overlapping ranges
          </span>
        ) : null}
        {comparison.differentLengths ? (
          <span className="font-inter text-[12px] text-[var(--text-muted)]">
            · Different range lengths
          </span>
        ) : null}
      </div>

      {dogEntries.length === 0 ? (
        <EmptyState
          icon="history"
          title="No Records Yet"
          description="Record events on your dog's Timeline to compare periods over time."
          action={
            <Link
              href={`${APP_ROUTES.timeline}${activeDog ? `?dogId=${encodeURIComponent(activeDog.id)}` : ""}` as Route}
            >
              <Button>Go to Timeline</Button>
            </Link>
          }
        />
      ) : bothEmpty && categoryFilter !== "all" ? (
        <EmptyState
          icon="search"
          title="No Matching Records"
          description="No recorded events match this category in either range."
          action={
            <Button variant="secondary" onClick={() => setCategoryFilter("all")}>
              Clear Category
            </Button>
          }
        />
      ) : bothEmpty ? (
        <EmptyState
          icon="calendar"
          title="No Records in These Date Ranges"
          description="Choose different dates or record an event to start comparing your dog's recorded activity."
          action={
            <div className="flex flex-wrap gap-2">
              <Button onClick={openDatesEditor}>Change Dates</Button>
              <Link
                href={`${APP_ROUTES.timeline}${activeDog ? `?dogId=${encodeURIComponent(activeDog.id)}` : ""}` as Route}
              >
                <Button variant="secondary">Go to Timeline</Button>
              </Link>
            </div>
          }
        />
      ) : (
        <Card padding="sm" className="overflow-x-auto border-[var(--border-hairline)]">
          <table className="w-full text-left font-inter text-[14px]">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[12px] uppercase tracking-[0.04em] text-[var(--text-muted)]">
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">{firstLabel}</th>
                <th className="px-4 py-3">{secondLabel}</th>
                <th className="px-4 py-3">Difference</th>
              </tr>
            </thead>
            <tbody>
              {comparison.rows.map((r) => (
                <tr
                  key={r.key}
                  className="border-b border-[var(--border-hairline)] last:border-none"
                >
                  <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                    {r.label}
                  </td>
                  <td className="px-4 py-3 text-[var(--text-primary)]">
                    {r.firstCount}
                  </td>
                  <td className="px-4 py-3 text-[var(--text-primary)]">
                    {r.secondCount}
                  </td>
                  <td className="px-4 py-3 font-medium text-[var(--text-secondary)]">
                    {r.diff > 0 ? `+${r.diff}` : String(r.diff)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Compare Dates Modal */}
      <ResponsiveModalOrSheet
        open={datesOpen}
        onClose={() => setDatesOpen(false)}
        title="Compare Dates"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              className="min-h-[36px] px-3 py-1.5 text-[12px]"
              onClick={() => applyPreset("months")}
            >
              Last Month vs Previous Month
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="min-h-[36px] px-3 py-1.5 text-[12px]"
              onClick={() => applyPreset("weeks")}
            >
              Last Week vs Previous Week
            </Button>
          </div>

          <div className="space-y-2">
            <p className="font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              First Date Range
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                max={todayYmd}
                value={draftFirstStart}
                onChange={(e) => setDraftFirstStart(e.target.value)}
                className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
              />
              <input
                type="date"
                max={todayYmd}
                value={draftFirstEnd}
                onChange={(e) => setDraftFirstEnd(e.target.value)}
                className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Second Date Range
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                max={todayYmd}
                value={draftSecondStart}
                onChange={(e) => setDraftSecondStart(e.target.value)}
                className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
              />
              <input
                type="date"
                max={todayYmd}
                value={draftSecondEnd}
                onChange={(e) => setDraftSecondEnd(e.target.value)}
                className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setDatesOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={draftInvalid}
              onClick={() => {
                setCustomRanges({
                  firstStart: draftFirstStart,
                  firstEnd: draftFirstEnd,
                  secondStart: draftSecondStart,
                  secondEnd: draftSecondEnd,
                });
                setDatesOpen(false);
              }}
            >
              Apply Dates
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      {/* Export Comparison Modal */}
      <ResponsiveModalOrSheet
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="Export Comparison"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setExportFormat("pdf")}
              className={`rounded-[10px] border p-3 text-left ${
                exportFormat === "pdf"
                  ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/16"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
              }`}
            >
              <p className="font-inter text-[13px] font-semibold">PDF Document</p>
              <p className="font-inter text-[11px] text-[var(--text-muted)]">
                A formatted comparison for reading, printing and sharing
              </p>
            </button>
            <button
              type="button"
              onClick={() => setExportFormat("csv")}
              className={`rounded-[10px] border p-3 text-left ${
                exportFormat === "csv"
                  ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/16"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
              }`}
            >
              <p className="font-inter text-[13px] font-semibold">CSV Spreadsheet</p>
              <p className="font-inter text-[11px] text-[var(--text-muted)]">
                Comparison figures for Excel or Google Sheets
              </p>
            </button>
          </div>

          <ExportLifecyclePanel
            status={exportStatus}
            preparingMessage="Preparing your comparison export..."
            result={exportResult}
            errorMessage={exportError}
            onRetry={handleRunCompareExport}
            onOpenFile={() => {
              if (!exportResult) return;
              window.open(URL.createObjectURL(exportResult.blob), "_blank", "noopener,noreferrer");
            }}
            onSaveFile={async () => {
              if (!exportResult) return;
              const { triggerFileDownload } = await import("@/core/domain/exports");
              triggerFileDownload(exportResult);
              setShareNote("File Saved");
            }}
            onShareFile={async () => {
              if (!exportResult) return;
              const { shareExportFile, triggerFileDownload } = await import(
                "@/core/domain/exports"
              );
              const out = await shareExportFile(exportResult);
              if (out === "cancelled") {
                setShareNote("Share cancelled. Your export file remains ready.");
              } else if (out === "unsupported") {
                triggerFileDownload(exportResult);
                setShareNote("Native sharing unavailable here; downloaded file instead.");
              }
            }}
            shareNote={shareNote}
          />

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setExportModalOpen(false)}>
              Close
            </Button>
            <Button
              disabled={exportStatus === "preparing"}
              onClick={handleRunCompareExport}
            >
              Generate Export
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
