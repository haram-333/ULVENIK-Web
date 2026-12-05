"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { ExportFormat, GeneratedExportResult } from "@/core/domain/exports";
import {
  buildTimelineEntries,
  formatEntryDateDisplay,
  isIsoInTimelinePeriod,
  type TimelineCategoryKey,
  type TimelinePeriodPreset,
} from "@/core/domain/timeline";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { ExportLifecyclePanel, TimelineDogScopeBanner } from "./TimelineShared";

export function TimelineExportView() {
  const sp = useSearchParams();
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const initialSource = sp.get("source") === "archive" ? "archive" : "timeline";
  const preselectedIds = (sp.get("ids") ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  const [dogOverride, setDogOverride] = useState<string | null>(sp.get("dogId"));
  const [format, setFormat] = useState<ExportFormat>("pdf");
  const [mode, setMode] = useState<"specific" | "date_range">(
    preselectedIds.length > 0 ? "specific" : "date_range",
  );
  const [selectedUids, setSelectedUids] = useState<string[]>(preselectedIds);
  const [selectModalOpen, setSelectModalOpen] = useState(false);
  const [selectSearch, setSelectSearch] = useState("");
  const [selectCategory, setSelectCategory] = useState<TimelineCategoryKey | "all">(
    "all",
  );

  // Date Range Mode Controls
  const [period, setPeriod] = useState<TimelinePeriodPreset>("lifetime");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [rangeCategory, setRangeCategory] = useState<TimelineCategoryKey | "all">("all");

  // Delivery Lifecycle
  const [exportStatus, setExportStatus] = useState<
    "idle" | "preparing" | "ready" | "error"
  >("idle");
  const [exportResult, setExportResult] = useState<GeneratedExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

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
  const activeDog =
    dogs.find((d) => d.id === dogOverride) ?? dogs[0] ?? null;

  const dogPool = useMemo(() => {
    if (!snapshot || !activeDog) return [];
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
      includeTimelineArchived: initialSource === "archive",
    });
    return built.filter((e) => {
      if (e.dogId !== activeDog.id || e.isOriginalDeleted) return false;
      if (initialSource === "archive") return e.isTimelineArchived;
      return !e.isTimelineArchived;
    });
  }, [snapshot, activeDog, sportEnabled, initialSource]);

  const nowDate = useMemo(
    () => (snapshot ? new Date(snapshot.nowIso) : null),
    [snapshot],
  );

  const specificEntries = useMemo(
    () => dogPool.filter((e) => selectedUids.includes(e.uid)),
    [dogPool, selectedUids],
  );

  const rangeEntries = useMemo(() => {
    if (!nowDate) return [];
    return dogPool.filter((e) => {
      if (rangeCategory !== "all" && e.categoryKey !== rangeCategory) return false;
      return isIsoInTimelinePeriod(e.originalDate, period, customStart, customEnd, nowDate);
    });
  }, [dogPool, rangeCategory, period, customStart, customEnd, nowDate]);

  const activeExportEntries = mode === "specific" ? specificEntries : rangeEntries;

  const selectableModalEntries = useMemo(() => {
    const q = selectSearch.trim().toLowerCase();
    return dogPool.filter((e) => {
      if (selectCategory !== "all" && e.categoryKey !== selectCategory) return false;
      if (q && !e.searchableText.includes(q)) return false;
      return true;
    });
  }, [dogPool, selectSearch, selectCategory]);

  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tf = regional?.timeFormat ?? "24h";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  const handleGenerate = async () => {
    if (!activeDog || activeExportEntries.length === 0 || !snapshot) return;
    setExportStatus("preparing");
    setExportError(null);
    setShareNote(null);

    try {
      const exportsMod = await import("@/core/domain/exports");
      const db = getUlvenikDb();
      const mediaMap = new Map(snapshot.mediaItems.map((m) => [m.id, m]));

      const result = await exportsMod.generateTimelineExportFile({
        scopeLabel: activeDog.name,
        entries: activeExportEntries,
        format,
        dateFormat: df,
        timeFormat: tf,
        timeZoneIana: tz,
        exportDateIso: snapshot.nowIso,
        photoBytesLoader:
          format === "pdf"
            ? async (mediaId) => {
                const item = mediaMap.get(mediaId);
                if (!item || item.kind !== "photo" || !item.localBlobKey) return null;
                const blobRec = await db.mediaBlobs.get(item.localBlobKey);
                if (!blobRec) return null;
                const buf = await blobRec.blob.arrayBuffer();
                return { bytes: new Uint8Array(buf), mimeType: item.mimeType };
              }
            : undefined,
      });

      setExportResult(result);
      setExportStatus("ready");
    } catch (err) {
      setExportError(err instanceof Error ? err.message : null);
      setExportStatus("error");
    }
  };

  return (
    <Container preset="settings" className="space-y-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back
        </button>
      </div>

      <SectionHeader
        eyebrow={initialSource === "archive" ? "Archive Export" : "Timeline"}
        title="Timeline Export"
      />

      <TimelineDogScopeBanner
        dogs={dogs}
        selectedScope={activeDog?.id ?? ""}
        onSelectScope={(id) => {
          setDogOverride(id);
          setSelectedUids([]);
          setExportStatus("idle");
        }}
      />

      <Card className="space-y-4">
        <p className="font-barlow text-[17px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
          Format
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setFormat("pdf");
              setExportStatus("idle");
            }}
            className={`rounded-[12px] border p-4 text-left transition-colors ${
              format === "pdf"
                ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/16"
                : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
            }`}
          >
            <p className="font-inter text-[14px] font-semibold text-[var(--text-primary)]">
              PDF Document
            </p>
            <p className="mt-1 font-inter text-[12px] text-[var(--text-muted)]">
              A formatted report for reading, printing and sharing
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFormat("csv");
              setExportStatus("idle");
            }}
            className={`rounded-[12px] border p-4 text-left transition-colors ${
              format === "csv"
                ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/16"
                : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
            }`}
          >
            <p className="font-inter text-[14px] font-semibold text-[var(--text-primary)]">
              CSV Spreadsheet
            </p>
            <p className="mt-1 font-inter text-[12px] text-[var(--text-muted)]">
              Event data for Excel or Google Sheets
            </p>
          </button>
        </div>
      </Card>

      <Card className="space-y-4">
        <p className="font-barlow text-[17px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
          Export Scope
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={mode === "date_range" ? "primary" : "secondary"}
            onClick={() => {
              setMode("date_range");
              setExportStatus("idle");
            }}
          >
            Date Range
          </Button>
          <Button
            type="button"
            variant={mode === "specific" ? "primary" : "secondary"}
            onClick={() => {
              setMode("specific");
              setExportStatus("idle");
            }}
          >
            Specific Events
          </Button>
        </div>

        {mode === "specific" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-inter text-[14px] font-medium text-[var(--text-primary)]">
                Selected Events ({specificEntries.length})
              </p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSelectModalOpen(true)}
              >
                Edit Selection
              </Button>
            </div>

            {specificEntries.length === 0 ? (
              <p className="font-inter text-[13px] text-[var(--text-muted)]">
                Select at least one event to export.
              </p>
            ) : (
              <div className="space-y-2">
                {specificEntries.map((e) => (
                  <div
                    key={e.uid}
                    className="flex items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-inter text-[13px] font-medium text-[var(--text-primary)]">
                        {e.title}
                      </p>
                      <p className="font-inter text-[12px] text-[var(--text-muted)]">
                        {e.categoryLabel} · {formatEntryDateDisplay(e, df, tf, tz)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-inter text-[12px] text-[var(--text-muted)]">
                  Period
                </label>
                <select
                  value={period}
                  onChange={(e) => {
                    setPeriod(e.target.value as TimelinePeriodPreset);
                    setExportStatus("idle");
                  }}
                  className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                >
                  <option value="lifetime">Lifetime</option>
                  <option value="this_year">This Year</option>
                  <option value="last_6_months">Last 6 Months</option>
                  <option value="this_month">This Month</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-inter text-[12px] text-[var(--text-muted)]">
                  Category
                </label>
                <select
                  value={rangeCategory}
                  onChange={(e) => {
                    setRangeCategory(e.target.value as TimelineCategoryKey | "all");
                    setExportStatus("idle");
                  }}
                  className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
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
            </div>

            {period === "custom" ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-inter text-[12px] text-[var(--text-muted)]">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-inter text-[12px] text-[var(--text-muted)]">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
                  />
                </div>
              </div>
            ) : null}

            <p className="font-inter text-[13px] text-[var(--text-secondary)]">
              {rangeEntries.length === 0
                ? "No events found for this period. Choose a different date range."
                : `${rangeEntries.length} event${rangeEntries.length === 1 ? "" : "s"} in scope.`}
            </p>
          </div>
        )}
      </Card>

      <ExportLifecyclePanel
        status={exportStatus}
        preparingMessage="Preparing your selected Timeline events..."
        result={exportResult}
        errorMessage={exportError}
        onCancelPreparing={() => setExportStatus("idle")}
        onRetry={handleGenerate}
        onOpenFile={() => {
          if (!exportResult) return;
          const url = URL.createObjectURL(exportResult.blob);
          window.open(url, "_blank", "noopener,noreferrer");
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
          const outcome = await shareExportFile(exportResult);
          if (outcome === "cancelled") {
            setShareNote("Share cancelled. Your export file remains ready.");
          } else if (outcome === "unsupported") {
            triggerFileDownload(exportResult);
            setShareNote("Native sharing unavailable here; downloaded file instead.");
          } else {
            setShareNote("Shared.");
          }
        }}
        shareNote={shareNote}
      />

      <div className="flex flex-wrap justify-end gap-3 pb-4">
        <Link
          href={`${APP_ROUTES.timeline}${activeDog ? `?dogId=${encodeURIComponent(activeDog.id)}` : ""}` as Route}
        >
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </Link>
        <Button
          type="button"
          disabled={
            activeExportEntries.length === 0 || exportStatus === "preparing"
          }
          onClick={handleGenerate}
        >
          Generate Export
        </Button>
      </div>

      {/* Select Events Modal */}
      <ResponsiveModalOrSheet
        open={selectModalOpen}
        onClose={() => setSelectModalOpen(false)}
        title="Select Events"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              value={selectSearch}
              onChange={(e) => setSelectSearch(e.target.value)}
              placeholder="Search events..."
              className="min-h-[40px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
            />
            <select
              value={selectCategory}
              onChange={(e) =>
                setSelectCategory(e.target.value as TimelineCategoryKey | "all")
              }
              className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
            >
              <option value="all">All Categories</option>
              <option value="training">Training</option>
              <option value="sc">S&amp;C</option>
              <option value="health">Health</option>
              <option value="goal">Goals</option>
              <option value="milestone">Milestones</option>
            </select>
          </div>

          <div className="max-h-[320px] space-y-2 overflow-y-auto">
            {selectableModalEntries.map((e) => {
              const checked = selectedUids.includes(e.uid);
              return (
                <button
                  key={e.uid}
                  type="button"
                  onClick={() =>
                    setSelectedUids((prev) =>
                      prev.includes(e.uid)
                        ? prev.filter((x) => x !== e.uid)
                        : [...prev, e.uid],
                    )
                  }
                  className={`flex w-full items-center justify-between gap-2 rounded-[10px] border px-3 py-2.5 text-left ${
                    checked
                      ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/16"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-inter text-[13px] font-semibold text-[var(--text-primary)]">
                      {e.title}
                    </p>
                    <p className="font-inter text-[12px] text-[var(--text-muted)]">
                      {e.categoryLabel} · {formatEntryDateDisplay(e, df, tf, tz)}
                    </p>
                  </div>
                  <span className="shrink-0 font-inter text-[13px] text-[var(--accent-mint)]">
                    {checked ? "✓" : ""}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex justify-end pt-2">
            <Button type="button" onClick={() => setSelectModalOpen(false)}>
              Done ({selectedUids.length})
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
