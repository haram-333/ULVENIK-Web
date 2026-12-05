"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { ExportFormat, GeneratedExportResult } from "@/core/domain/exports";
import {
  buildTimelineEntries,
  computeTimelineStats,
  type TimelinePeriodPreset,
} from "@/core/domain/timeline";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import {
  ALL_DOGS_SCOPE,
  ExportLifecyclePanel,
  TimelineDogScopeBanner,
} from "./TimelineShared";

export function TimelineStatisticsView() {
  const sp = useSearchParams();
  const accountCtx = useActiveAccountContext();
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const [scopeOverride, setScopeOverride] = useState<string | null>(sp.get("dogId"));
  const [period, setPeriod] = useState<TimelinePeriodPreset>("lifetime");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [customOpen, setCustomOpen] = useState(false);
  const [draftStart, setDraftStart] = useState("");
  const [draftEnd, setDraftEnd] = useState("");
  const [activeBarKey, setActiveBarKey] = useState<string | null>(null);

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
  const activeScope = scopeOverride ?? dogs[0]?.id ?? ALL_DOGS_SCOPE;
  const activeDog = dogs.find((d) => d.id === activeScope) ?? null;

  const scopedAll = useMemo(() => {
    if (!snapshot) return [];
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
    }).filter(
      (e) =>
        !e.isTimelineArchived &&
        !e.isOriginalDeleted &&
        (activeScope === ALL_DOGS_SCOPE || e.dogId === activeScope),
    );
  }, [snapshot, sportEnabled, activeScope]);

  const stats = useMemo(() => {
    if (!snapshot) return null;
    return computeTimelineStats(
      scopedAll,
      period,
      customStart,
      customEnd,
      sportEnabled,
      new Date(snapshot.nowIso),
    );
  }, [snapshot, scopedAll, period, customStart, customEnd, sportEnabled]);

  const maxBucketCount = Math.max(
    1,
    ...(stats?.buckets.map((b) => b.count) ?? [1]),
  );
  const selectedBucket =
    stats?.buckets.find((b) => b.key === activeBarKey) ?? null;

  const todayYmd = snapshot ? snapshot.nowIso.slice(0, 10) : "";

  const handleExportStats = async () => {
    if (!stats || !snapshot || stats.total === 0) return;
    setExportStatus("preparing");
    setExportError(null);
    setShareNote(null);
    try {
      const { generateStatisticsExportFile } = await import("@/core/domain/exports");
      const res = await generateStatisticsExportFile({
        dogName: activeDog ? activeDog.name : "All Dogs",
        rangeLabel:
          period === "custom" && customStart && customEnd
            ? `${customStart} to ${customEnd}`
            : period,
        stats,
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

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`${APP_ROUTES.timeline}?dogId=${encodeURIComponent(activeScope)}` as Route}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Timeline
        </Link>
        <Button
          type="button"
          variant="secondary"
          disabled={!stats || stats.total === 0}
          onClick={() => {
            setExportStatus("idle");
            setExportModalOpen(true);
          }}
        >
          Export Statistics
        </Button>
      </div>

      <SectionHeader
        eyebrow="Overview"
        title="Timeline Statistics"
        subtitle="This shows what you recorded, not a measure of training progress."
      />

      <TimelineDogScopeBanner
        dogs={dogs}
        selectedScope={activeScope}
        onSelectScope={(s) => setScopeOverride(s)}
        allowAllDogs
      />

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Statistics period"
          value={period}
          onChange={(e) => {
            const val = e.target.value as TimelinePeriodPreset;
            if (val === "custom") {
              setDraftStart(customStart || todayYmd);
              setDraftEnd(customEnd || todayYmd);
              setCustomOpen(true);
            } else {
              setPeriod(val);
            }
          }}
          className="min-h-[42px] rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] text-[var(--text-primary)]"
        >
          <option value="lifetime">Lifetime</option>
          <option value="this_year">This Year</option>
          <option value="last_6_months">Last 6 Months</option>
          <option value="this_month">This Month</option>
          <option value="custom">Custom</option>
        </select>

        {period === "custom" && customStart && customEnd ? (
          <Button
            type="button"
            variant="ghost"
            className="min-h-[36px] px-3 py-1.5 text-[12px]"
            onClick={() => {
              setDraftStart(customStart);
              setDraftEnd(customEnd);
              setCustomOpen(true);
            }}
          >
            {customStart} – {customEnd}
          </Button>
        ) : null}
      </div>

      {scopedAll.length === 0 ? (
        <EmptyState
          icon="progress"
          title="No Statistics Yet"
          description="Record your dog's activity to see a summary of your Timeline records."
          action={
            <Link
              href={`${APP_ROUTES.timeline}?dogId=${encodeURIComponent(activeScope)}` as Route}
            >
              <Button>Add Record</Button>
            </Link>
          }
        />
      ) : !stats || stats.total === 0 ? (
        <EmptyState
          icon="calendar"
          title="No Records in This Period"
          description="Choose a different time period to see your recorded activity."
          action={
            <Button variant="secondary" onClick={() => setPeriod("lifetime")}>
              Change Time Period
            </Button>
          }
        />
      ) : (
        <>
          <Card className="flex items-center justify-between gap-4 border-[var(--border-hairline)] bg-[var(--bg-section)]">
            <div>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Total Recorded Events
              </p>
              <p className="font-barlow text-[38px] font-bold leading-tight text-[var(--text-primary)]">
                {stats.total}
              </p>
            </div>
            <Link
              href={`${APP_ROUTES.timeline}?dogId=${encodeURIComponent(activeScope)}` as Route}
            >
              <Button variant="secondary">View Matching Records</Button>
            </Link>
          </Card>

          <Card className="space-y-3 border-[var(--border-hairline)] bg-[var(--bg-section)]">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
              Records by Category
            </h2>
            <div className="divide-y divide-[var(--border-hairline)]">
              {stats.byCategory.map((c) => (
                <Link
                  key={c.key}
                  href={`${APP_ROUTES.timeline}?dogId=${encodeURIComponent(activeScope)}` as Route}
                  className="flex items-center justify-between py-2.5 text-[14px] hover:text-[var(--accent-mint)]"
                >
                  <span className="flex items-center gap-2.5 font-inter text-[var(--text-primary)]">
                    <UlvenikIcon action={c.iconAction} size={16} className="text-[var(--text-secondary)]" />
                    {c.label}
                  </span>
                  <span className="font-barlow text-[18px] font-bold text-[var(--text-primary)]">
                    {c.count}
                  </span>
                </Link>
              ))}
            </div>
          </Card>

          <Card className="space-y-4 border-[var(--border-hairline)] bg-[var(--bg-section)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                Recorded Events Over Time
              </h2>
              {selectedBucket ? (
                <p className="font-inter text-[12px] text-[var(--accent-mint)]">
                  {selectedBucket.label}: {selectedBucket.count} event
                  {selectedBucket.count === 1 ? "" : "s"}
                  {selectedBucket.isPartial ? " (in progress)" : ""}
                </p>
              ) : null}
            </div>

            <div className="flex h-[180px] items-end gap-1.5 overflow-x-auto pt-4">
              {stats.buckets.map((b) => {
                const heightPct = Math.round((b.count / maxBucketCount) * 100);
                return (
                  <button
                    key={b.key}
                    type="button"
                    onClick={() => setActiveBarKey(b.key)}
                    className="flex min-w-[34px] flex-1 flex-col items-center gap-1.5 text-center"
                  >
                    <span className="font-inter text-[11px] text-[var(--text-muted)]">
                      {b.count > 0 ? b.count : ""}
                    </span>
                    <div className="flex h-[110px] w-full items-end">
                      <div
                        style={{ height: `${Math.max(b.count > 0 ? 12 : 3, heightPct)}%` }}
                        className={`w-full rounded-t-[6px] transition-all ${
                          b.count > 0
                            ? b.isPartial
                              ? "border border-dashed border-[var(--accent-mint)] bg-[var(--accent-primary)]/55"
                              : "bg-[var(--accent-primary)]"
                            : "bg-[var(--border-hairline)]/40"
                        }`}
                      />
                    </div>
                    <span className="truncate font-inter text-[10px] text-[var(--text-muted)]">
                      {b.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>
        </>
      )}

      {/* Custom Dates Modal */}
      <ResponsiveModalOrSheet
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        title="Custom Time Period"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-inter text-[12px] text-[var(--text-muted)]">
                Start Date
              </label>
              <input
                type="date"
                max={todayYmd}
                value={draftStart}
                onChange={(e) => setDraftStart(e.target.value)}
                className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="mb-1 block font-inter text-[12px] text-[var(--text-muted)]">
                End Date
              </label>
              <input
                type="date"
                max={todayYmd}
                value={draftEnd}
                onChange={(e) => setDraftEnd(e.target.value)}
                className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCustomOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                !draftStart ||
                !draftEnd ||
                draftEnd < draftStart ||
                (todayYmd ? draftEnd > todayYmd : false)
              }
              onClick={() => {
                setCustomStart(draftStart);
                setCustomEnd(draftEnd);
                setPeriod("custom");
                setCustomOpen(false);
              }}
            >
              Apply Dates
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      {/* Export Statistics Modal */}
      <ResponsiveModalOrSheet
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="Export Statistics"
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
            </button>
          </div>

          <ExportLifecyclePanel
            status={exportStatus}
            preparingMessage="Preparing your Timeline Statistics..."
            result={exportResult}
            errorMessage={exportError}
            onRetry={handleExportStats}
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
              onClick={handleExportStats}
            >
              Generate Export
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
