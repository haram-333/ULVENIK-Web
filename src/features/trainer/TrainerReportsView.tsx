"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { formatDurationCompact, formatRegionalDate } from "@/core/domain/datetime";
import {
  buildClientShareSafeReportFilter,
  resolveEligibleClientDogs,
} from "@/core/domain/trainer";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  createTrainerReportRecord,
  generateTrainerReportPdfBytes,
  markTrainerReportShared,
} from "@/core/repositories/trainer-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { TrainerPackGate } from "./TrainerPackGate";

const REPORT_SECTION_OPTIONS = [
  { key: "client_info", label: "Client Information" },
  { key: "dog_profile", label: "Dog Profile" },
  { key: "training_summary", label: "Training Summary" },
  { key: "sc_summary", label: "S&C Summary" },
  { key: "goals", label: "Goals" },
  { key: "homework", label: "Homework" },
  { key: "health_summary", label: "Permitted Health Summary" },
  { key: "recommendations", label: "Recommendations" },
  { key: "next_session_plan", label: "Next Session Plan" },
] as const;

const REPORT_TYPES = [
  "Training Progress Report",
  "Puppy Progress Report",
  "Behaviour Consultation Report",
  "Competition Progress Report",
  "Homework Summary",
  "Full Client Report",
] as const;

/**
 * Trainer Reports (`/trainer/reports`):
 * Desktop split-pane Builder (left) & Live Preview (right), plus separated
 * Preview / Download PDF / Share Report actions. Never leaks Private Trainer Notes!
 */
export function TrainerReportsView({
  initialClientId,
}: {
  readonly initialClientId?: string | null;
}) {
  const accountCtx = useActiveAccountContext();

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [clients, dogs, sessions, goals, homework, notes, shared, reports, profile] =
      await Promise.all([
        db.clientRelations.filter((c) => !c.isDeleted && !c.isArchived).toArray(),
        db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
        db.sessions.filter((s) => !s.isDeleted).toArray(),
        db.goals.filter((g) => !g.isDeleted && !g.isArchived).toArray(),
        db.homeworkAssignments.filter((h) => !h.isDeleted && !h.isArchived).toArray(),
        db.trainerNotes.filter((n) => !n.isDeleted).toArray(),
        db.sharedRecords.filter((s) => !s.isDeleted).toArray(),
        db.trainerReports.filter((r) => !r.isDeleted).toArray(),
        db.trainerProfiles
          .where("ownerUserId")
          .equals(accountCtx.ownerUserId)
          .filter((p) => !p.isDeleted)
          .first(),
      ]);
    return {
      clients: clients.sort((a, b) => a.clientName.localeCompare(b.clientName)),
      dogs,
      sessions,
      goals,
      homework,
      notes,
      shared,
      reports: reports.sort((a, b) => b.generatedAtIso.localeCompare(a.generatedAtIso)),
      profile: profile ?? null,
    };
  }, [accountCtx.ownerUserId]);

  const clients = bundle?.clients ?? [];
  const [clientId, setClientId] = useState(initialClientId ?? "");
  const effectiveClient =
    clients.find((c) => c.id === clientId) ?? clients[0] ?? null;

  const clientDogs = bundle
    ? resolveEligibleClientDogs(effectiveClient, bundle.dogs)
    : [];

  const [selectedDogIds, setSelectedDogIds] = useState<string[] | null>(null);
  const activeDogIds = selectedDogIds
    ? selectedDogIds.filter((id) => clientDogs.some((d) => d.id === id))
    : clientDogs.map((d) => d.id);

  const [title, setTitle] = useState("");
  const [reportType, setReportType] = useState<string>(REPORT_TYPES[0]);
  const [startDateIso, setStartDateIso] = useState("");
  const [endDateIso, setEndDateIso] = useState("");
  const [includedSections, setIncludedSections] = useState<string[]>([
    "client_info",
    "dog_profile",
    "training_summary",
    "goals",
    "homework",
    "recommendations",
  ]);
  const [recommendationsText, setRecommendationsText] = useState("");
  const [nextSessionPlanText, setNextSessionPlanText] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [shareMessage, setShareMessage] = useState<string | null>(null);

  const clientNotes = effectiveClient
    ? (bundle?.notes ?? []).filter((n) => n.clientId === effectiveClient.id)
    : [];
  const clientShared = effectiveClient
    ? (bundle?.shared ?? []).filter((s) => s.clientId === effectiveClient.id)
    : [];

  const liveSafePreview =
    effectiveClient && bundle
      ? buildClientShareSafeReportFilter({
          permissions: effectiveClient.permissions,
          sessions: bundle.sessions,
          notes: clientNotes,
          sharedRecords: clientShared,
          startDateIso: startDateIso || null,
          endDateIso: endDateIso || null,
          dogIds: activeDogIds,
        })
      : null;

  const previewDuration = liveSafePreview
    ? liveSafePreview.eligibleSessions.reduce(
        (sum, s) => sum + Math.max(0, s.durationSeconds),
        0,
      )
    : 0;

  const triggerDownload = (bytes: Uint8Array, filename: string) => {
    const bufferCopy = new Uint8Array(bytes.byteLength);
    bufferCopy.set(bytes);
    const blob = new Blob([bufferCopy], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const handlePreviewPdf = async () => {
    if (!effectiveClient || !bundle) return;
    setBusy(true);
    try {
      const pdfBytes = await generateTrainerReportPdfBytes({
        client: effectiveClient,
        dogs: clientDogs,
        dogIds: activeDogIds,
        title: title.trim() || `${effectiveClient.clientName} Report`,
        reportType,
        startDateIso: startDateIso || null,
        endDateIso: endDateIso || null,
        includedSections,
        recommendationsText,
        nextSessionPlanText,
        trainerProfile: bundle.profile,
      });
      const copy = new Uint8Array(pdfBytes.byteLength);
      copy.set(pdfBytes);
      const url = URL.createObjectURL(new Blob([copy], { type: "application/pdf" }));
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
      setPreviewPdfUrl(url);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!effectiveClient || !bundle) return;
    setBusy(true);
    try {
      const { report, pdfBytes } = await createTrainerReportRecord(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          client: effectiveClient,
          dogs: clientDogs,
          dogIds: activeDogIds,
          title: title.trim() || `${effectiveClient.clientName} Report`,
          reportType,
          startDateIso: startDateIso || null,
          endDateIso: endDateIso || null,
          includedSections,
          recommendationsText,
          nextSessionPlanText,
          trainerProfile: bundle.profile,
        },
      );
      triggerDownload(
        pdfBytes,
        `${report.title.replace(/[^a-z0-9]+/gi, "_")}.pdf`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleShareReport = async () => {
    if (!effectiveClient || !bundle) return;
    setBusy(true);
    try {
      const { report } = await createTrainerReportRecord(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          client: effectiveClient,
          dogs: clientDogs,
          dogIds: activeDogIds,
          title: title.trim() || `${effectiveClient.clientName} Report`,
          reportType,
          startDateIso: startDateIso || null,
          endDateIso: endDateIso || null,
          includedSections,
          recommendationsText,
          nextSessionPlanText,
          trainerProfile: bundle.profile,
        },
      );
      await markTrainerReportShared(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        report.id,
        effectiveClient.clientName,
      );
      setShareMessage(
        `Report "${report.title}" marked shared with ${effectiveClient.clientName} (private trainer notes excluded).`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <TrainerPackGate>
      <Container preset="workspace" className="space-y-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/trainer"
              aria-label="Back to Trainer Workspace"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
            >
              <UlvenikIcon action="action.back" size={18} />
            </Link>
            <div>
              <p className="font-inter text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent-mint)]">
                Trainer Pack
              </p>
              <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
                Trainer Reports
              </h1>
            </div>
          </div>
        </div>

        {clients.length === 0 ? (
          <EmptyState
            icon="dogs"
            title="No Clients Yet"
            description="Add a client and client dog to build and export progress reports."
            action={
              <Link href="/trainer/clients/new">
                <Button actionIcon="action.add">Add Client</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[440px_1fr]">
            {/* Report Builder */}
            <Card padding="lg" className="space-y-4">
              <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
                Report Builder
              </h2>

              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Client
                </label>
                <select
                  value={effectiveClient?.id ?? ""}
                  onChange={(e) => {
                    setClientId(e.target.value);
                    setSelectedDogIds(null);
                  }}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.clientName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Report Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    effectiveClient
                      ? `${effectiveClient.clientName} Progress Report`
                      : "Progress Report"
                  }
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Report Type
                </label>
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                >
                  {REPORT_TYPES.map((rt) => (
                    <option key={rt} value={rt}>
                      {rt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <p className="font-inter text-[13px] font-medium">Client Dogs</p>
                {clientDogs.length === 0 ? (
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    No client dogs linked yet.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {clientDogs.map((d) => {
                      const on = activeDogIds.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() =>
                            setSelectedDogIds(
                              on
                                ? activeDogIds.filter((id) => id !== d.id)
                                : [...activeDogIds, d.id],
                            )
                          }
                          className={`rounded-[8px] border px-3 py-1 font-inter text-[12px] ${
                            on
                              ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18"
                              : "border-[var(--border-hairline)]"
                          }`}
                        >
                          {d.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-inter text-[12px]">From</label>
                  <input
                    type="date"
                    value={startDateIso}
                    onChange={(e) => setStartDateIso(e.target.value)}
                    className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-inter text-[13px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-inter text-[12px]">To</label>
                  <input
                    type="date"
                    value={endDateIso}
                    onChange={(e) => setEndDateIso(e.target.value)}
                    className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-inter text-[13px]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-inter text-[13px] font-medium">
                  Included Sections
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {REPORT_SECTION_OPTIONS.map((sec) => {
                    const checked = includedSections.includes(sec.key);
                    return (
                      <label
                        key={sec.key}
                        className="flex cursor-pointer items-center gap-2 font-inter text-[12px]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setIncludedSections((prev) =>
                              e.target.checked
                                ? [...prev, sec.key]
                                : prev.filter((k) => k !== sec.key),
                            )
                          }
                          className="h-4 w-4 accent-[var(--accent-primary)]"
                        />
                        <span>{sec.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Recommendations (Optional)
                </label>
                <textarea
                  rows={2}
                  value={recommendationsText}
                  onChange={(e) => setRecommendationsText(e.target.value)}
                  className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-inter text-[13px]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Next Session Plan (Optional)
                </label>
                <textarea
                  rows={2}
                  value={nextSessionPlanText}
                  onChange={(e) => setNextSessionPlanText(e.target.value)}
                  className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-inter text-[13px]"
                />
              </div>

              {/* Separated Preview / Download PDF / Share Actions */}
              <div className="flex flex-wrap gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy || !effectiveClient}
                  onClick={handlePreviewPdf}
                >
                  Preview PDF
                </Button>
                <Button
                  type="button"
                  disabled={busy || !effectiveClient}
                  actionIcon="action.save"
                  onClick={handleDownloadPdf}
                >
                  Download PDF
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy || !effectiveClient}
                  onClick={handleShareReport}
                >
                  Share Report
                </Button>
              </div>
              {shareMessage ? (
                <p className="font-inter text-[12px] text-[var(--accent-mint)]">
                  {shareMessage}
                </p>
              ) : null}
            </Card>

            {/* Live Split-Pane Client-Safe Preview + History */}
            <div className="space-y-5">
              <Card padding="lg" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                  <div>
                    <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-mint)]">
                      Live Share-Safe Preview
                    </p>
                    <h2 className="font-barlow text-[24px] font-bold uppercase tracking-[0.03em]">
                      {title.trim() || `${effectiveClient?.clientName ?? "Client"} Report`}
                    </h2>
                  </div>
                  <span className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 font-inter text-[11px] text-[var(--text-muted)]">
                    {liveSafePreview?.excludedPrivateNotesCount ?? 0} private note(s) excluded
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                    <p className="font-inter text-[11px] text-[var(--text-muted)]">
                      Permitted Sessions Included
                    </p>
                    <p className="mt-1 font-barlow text-[24px] font-bold">
                      {liveSafePreview?.eligibleSessions.length ?? 0}
                    </p>
                  </div>
                  <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                    <p className="font-inter text-[11px] text-[var(--text-muted)]">
                      Total Training Time
                    </p>
                    <p className="mt-1 font-barlow text-[24px] font-bold text-[var(--accent-mint)]">
                      {previewDuration > 0 ? formatDurationCompact(previewDuration) : "0m"}
                    </p>
                  </div>
                </div>

                {(liveSafePreview?.eligibleSessions ?? []).length > 0 ? (
                  <div className="space-y-2">
                    <p className="font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                      Sessions Included in Export
                    </p>
                    {liveSafePreview!.eligibleSessions.slice(0, 5).map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-inter text-[12px]"
                      >
                        <span className="truncate font-medium">{s.title}</span>
                        <span className="text-[var(--text-muted)]">
                          {formatRegionalDate(s.originalDate, "DD/MM/YYYY", "UTC")}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </Card>

              <Card padding="lg" className="space-y-3">
                <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
                  Generated Reports History
                </h2>
                {!bundle?.reports.length ? (
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    Download or share a report to record it here.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {bundle.reports.map((rep) => (
                      <div
                        key={rep.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                      >
                        <div>
                          <p className="font-inter text-[13px] font-semibold">
                            {rep.title}
                          </p>
                          <p className="font-inter text-[11px] text-[var(--text-muted)]">
                            {rep.reportType} · {Math.round(rep.byteSize / 1024)} KB ·{" "}
                            {formatRegionalDate(rep.generatedAtIso, "DD/MM/YYYY", "UTC")}
                            {rep.isShared ? " · Shared" : ""}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}

        <ResponsiveModalOrSheet
          open={Boolean(previewPdfUrl)}
          onClose={() => {
            if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
            setPreviewPdfUrl(null);
          }}
          title="PDF Report Preview"
          maxWidthClass="md:max-w-[900px]"
        >
          {previewPdfUrl ? (
            <iframe
              src={previewPdfUrl}
              title="Generated Trainer Report Preview"
              className="h-[70vh] w-full rounded-[12px] border border-[var(--border-hairline)] bg-white"
            />
          ) : null}
        </ResponsiveModalOrSheet>
      </Container>
    </TrainerPackGate>
  );
}
