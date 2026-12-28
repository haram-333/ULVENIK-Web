"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { HealthDoseLogEntry, MediaItemRecord } from "@/core/db/schema";
import { formatRegionalDate, formatRegionalTime } from "@/core/domain/datetime";
import { HEALTH_CATEGORY_MAP } from "@/core/domain/health";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveHealthRecord,
  completeHealthTreatmentCourse,
  deleteMedicationDoseLog,
  logMedicationDose,
  softDeleteHealthRecord,
  updateMedicationDoseLog,
} from "@/core/repositories/health-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { MediaLightboxModal } from "@/features/sessions/SessionDetailsView";

export function HealthRecordDetailsView({
  dogId,
  recordId,
}: {
  dogId: string;
  recordId: string;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const dateFmt = accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY";
  const timeFmt = accountCtx.account?.regional.timeFormat ?? "24h";
  const tzIana = accountCtx.account?.regional.timeZoneIana ?? "UTC";

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const record = await db.healthRecords.get(recordId);
    if (!record || record.isDeleted) return { record: null };

    const [dog, dogRecords, mediaItems] = await Promise.all([
      db.dogs.get(dogId),
      db.healthRecords.where("dogId").equals(dogId).filter((r) => !r.isDeleted).toArray(),
      db.mediaItems.where("dogId").equals(dogId).filter((m) => !m.isDeleted).toArray(),
    ]);

    return { dog, record, dogRecords, mediaItems };
  }, [dogId, recordId]);

  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [previewMedia, setPreviewMedia] = useState<MediaItemRecord | null>(null);
  const [editingDose, setEditingDose] = useState<HealthDoseLogEntry | null>(null);
  const [doseStatus, setDoseStatus] = useState<"given" | "skipped">("given");
  const [doseDate, setDoseDate] = useState("");
  const [doseTime, setDoseTime] = useState("");
  const [deletingDose, setDeletingDose] = useState<HealthDoseLogEntry | null>(null);

  if (bundle === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading record…
        </p>
      </Container>
    );
  }

  if (!bundle.record) {
    return (
      <Container preset="settings" className="space-y-6">
        <EmptyState
          icon="health"
          title="Health Record Not Found"
          description="This health record may have been deleted."
          action={
            <Link
              href={`/dogs/${dogId}/health/records` as Route}
              className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Back to Health Records
            </Link>
          }
        />
      </Container>
    );
  }

  const record = bundle.record;
  const catMeta = HEALTH_CATEGORY_MAP[record.category];
  const d = record.details ?? {};

  const linkedInjury = d.linkedInjuryId
    ? bundle.dogRecords.find((r) => r.id === d.linkedInjuryId)
    : undefined;
  const linkedMating = d.linkedMatingId
    ? bundle.dogRecords.find((r) => r.id === d.linkedMatingId)
    : undefined;
  const linkedPregnancy = d.linkedPregnancyId
    ? bundle.dogRecords.find((r) => r.id === d.linkedPregnancyId)
    : undefined;
  const linkedHeatCycle = d.linkedHeatCycleId
    ? bundle.dogRecords.find((r) => r.id === d.linkedHeatCycleId)
    : undefined;

  const priorBreedingHistory =
    record.category === "reproductive" && record.reproductiveArea === "spay_neuter"
      ? bundle.dogRecords.filter(
          (r) =>
            r.category === "reproductive" &&
            r.id !== record.id &&
            r.reproductiveArea !== "spay_neuter",
        )
      : [];

  const attachedMedia = bundle.mediaItems.filter(
    (m) =>
      record.mediaIds.includes(m.id) || m.linkedHealthIds.includes(record.id),
  );

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={
            (record.isArchived
              ? `/dogs/${dogId}/health/archive`
              : `/dogs/${dogId}/health/records?category=${record.category}`) as Route
          }
          aria-label="Back to Health Records"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>

        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Record options"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.overflow" size={18} />
        </button>
      </div>

      <div className="space-y-2">
        <p className="font-barlow text-[13px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-mint)]">
          {catMeta.label}
          {record.isArchived ? " · Archived" : ""}
        </p>
        <h1 className="font-barlow text-[32px] font-extrabold uppercase leading-none sm:text-[38px]">
          {record.title}
        </h1>
        <p className="font-inter text-[13px] text-[var(--text-secondary)]">
          {formatRegionalDate(record.originalDate, dateFmt, tzIana)} ·{" "}
          {formatRegionalTime(record.originalDate, timeFmt, tzIana)}
        </p>
      </div>

      {/* Category Details Card */}
      <Card padding="lg" className="space-y-3">
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {record.category === "weight" && record.numericValue ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Recorded Weight
              </dt>
              <dd className="font-inter text-[15px] font-semibold">
                {record.numericValue} {record.unit ?? "kg"}
              </dd>
            </div>
          ) : null}

          {record.category === "body_condition" && record.bodyConditionScore ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Body Condition Score
              </dt>
              <dd className="font-inter text-[15px] font-semibold">
                {record.bodyConditionScore} / 9
              </dd>
            </div>
          ) : null}

          {d.dosage ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Dosage
              </dt>
              <dd className="font-inter text-[14px]">{d.dosage}</dd>
            </div>
          ) : null}
          {d.frequency ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Frequency
              </dt>
              <dd className="font-inter text-[14px]">{d.frequency}</dd>
            </div>
          ) : null}
          {record.category === "medication" && record.prescribedBy ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Prescribed By
              </dt>
              <dd className="font-inter text-[14px]">{record.prescribedBy}</dd>
            </div>
          ) : null}
          {record.administrationMethod ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Administration Method
              </dt>
              <dd className="font-inter text-[14px]">{record.administrationMethod}</dd>
            </div>
          ) : null}
          {d.brand ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Brand
              </dt>
              <dd className="font-inter text-[14px]">{d.brand}</dd>
            </div>
          ) : null}
          {d.vetPractice ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Veterinary Practice
              </dt>
              <dd className="font-inter text-[14px]">{d.vetPractice}</dd>
            </div>
          ) : null}
          {d.veterinarian ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Veterinarian
              </dt>
              <dd className="font-inter text-[14px]">{d.veterinarian}</dd>
            </div>
          ) : null}
          {d.titreDiseases ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Diseases Tested
              </dt>
              <dd className="font-inter text-[14px]">{d.titreDiseases}</dd>
            </div>
          ) : null}
          {d.titreResult ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Lab Result
              </dt>
              <dd className="font-inter text-[14px]">{d.titreResult}</dd>
            </div>
          ) : null}
          {d.diagnosisFindings ? (
            <div className="sm:col-span-2">
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Diagnosis / Findings
              </dt>
              <dd className="font-inter text-[14px]">{d.diagnosisFindings}</dd>
            </div>
          ) : null}
          {d.treatmentRecommendations ? (
            <div className="sm:col-span-2">
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Treatment / Recommendations
              </dt>
              <dd className="font-inter text-[14px]">{d.treatmentRecommendations}</dd>
            </div>
          ) : null}
          {d.nextDueIso ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Next Due Date
              </dt>
              <dd className="font-inter text-[14px]">
                {formatRegionalDate(d.nextDueIso, dateFmt, tzIana)}
              </dd>
            </div>
          ) : null}
          {d.severity ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Severity
              </dt>
              <dd className="font-inter text-[14px] capitalize">{d.severity}</dd>
            </div>
          ) : null}
          {d.totalPuppiesBorn !== undefined && d.totalPuppiesBorn !== null ? (
            <div>
              <dt className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                Litter Summary
              </dt>
              <dd className="font-inter text-[14px]">
                {d.totalPuppiesBorn} total puppies
                {typeof d.liveBirths === "number" ? ` (${d.liveBirths} live)` : ""}
              </dd>
            </div>
          ) : null}
        </dl>

        {record.notes ? (
          <div className="border-t border-[var(--border-hairline)] pt-3">
            <p className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
              Notes
            </p>
            <p className="mt-1 whitespace-pre-wrap font-inter text-[14px] text-[var(--text-secondary)]">
              {record.notes}
            </p>
          </div>
        ) : null}
      </Card>

      {/* Medication Dose History (`v6 p. 12`) */}
      {record.category === "medication" ? (
        <Card padding="md" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Dose Administration History
            </h2>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                className="min-h-[36px] px-3 py-1 text-[12px]"
                onClick={() =>
                  void logMedicationDose(
                    {
                      ownerUserId: accountCtx.ownerUserId,
                      deviceId: accountCtx.deviceId,
                    },
                    record.id,
                    "given",
                  )
                }
              >
                Given
              </Button>
              <Button
                variant="secondary"
                className="min-h-[36px] px-3 py-1 text-[12px]"
                onClick={() =>
                  void logMedicationDose(
                    {
                      ownerUserId: accountCtx.ownerUserId,
                      deviceId: accountCtx.deviceId,
                    },
                    record.id,
                    "skipped",
                  )
                }
              >
                Skipped
              </Button>
              {record.isActiveTreatment ? (
                <Button
                  variant="primary"
                  className="min-h-[36px] px-3 py-1 text-[12px]"
                  onClick={() =>
                    void completeHealthTreatmentCourse(
                      {
                        ownerUserId: accountCtx.ownerUserId,
                        deviceId: accountCtx.deviceId,
                      },
                      record.id,
                    )
                  }
                >
                  Mark Completed
                </Button>
              ) : null}
            </div>
          </div>

          {!d.doseLogs || d.doseLogs.length === 0 ? (
            <p className="font-inter text-[13px] text-[var(--text-muted)]">
              No dose logs recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {d.doseLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 text-[13px]"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-medium capitalize text-[var(--accent-mint)]">
                      {log.status}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {formatRegionalDate(log.loggedAtIso, dateFmt, tzIana)} ·{" "}
                      {formatRegionalTime(log.loggedAtIso, timeFmt, tzIana)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Edit dose log"
                      onClick={() => {
                        setEditingDose(log);
                        setDoseStatus(log.status);
                        setDoseDate(log.loggedAtIso.slice(0, 10));
                        setDoseTime(log.loggedAtIso.slice(11, 16) || "09:00");
                      }}
                      className="rounded-[8px] border border-[var(--border-hairline)] px-2.5 py-1 font-inter text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      aria-label="Delete dose log"
                      onClick={() => setDeletingDose(log)}
                      className="rounded-[8px] border border-[#B45353]/40 px-2.5 py-1 font-inter text-[11px] font-medium text-[#E06C6C] hover:bg-[#B45353]/15"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : null}

      {/* Linked Records & Previous Breeding History */}
      {linkedInjury ||
      linkedHeatCycle ||
      linkedMating ||
      linkedPregnancy ||
      priorBreedingHistory.length > 0 ? (
        <Card padding="md" className="space-y-2.5">
          <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
            {priorBreedingHistory.length > 0
              ? "Previous Breeding History"
              : "Linked Records"}
          </h2>
          <div className="space-y-2">
            {[linkedInjury, linkedHeatCycle, linkedMating, linkedPregnancy, ...priorBreedingHistory]
              .filter((r): r is NonNullable<typeof r> => Boolean(r))
              .map((linked) => (
                <Link
                  key={linked.id}
                  href={`/dogs/${dogId}/health/records/${linked.id}` as Route}
                  className="flex items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 hover:border-[var(--accent-moss)]"
                >
                  <div>
                    <p className="font-inter text-[14px] font-medium">
                      {linked.title}
                    </p>
                    <p className="font-inter text-[12px] text-[var(--text-muted)]">
                      {formatRegionalDate(linked.originalDate, dateFmt, tzIana)}
                    </p>
                  </div>
                  <UlvenikIcon action="action.details" size={16} />
                </Link>
              ))}
          </div>
        </Card>
      ) : null}

      {/* Attached Documents & Media */}
      {attachedMedia.length > 0 ? (
        <Card padding="md" className="space-y-3">
          <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
            Attached Documents &amp; Media
          </h2>
          <div className="space-y-2">
            {attachedMedia.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPreviewMedia(m)}
                className="flex min-h-[46px] w-full items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 text-left hover:border-[var(--accent-moss)]"
              >
                <span className="truncate font-inter text-[13px] font-medium">
                  {m.title || m.fileName}
                </span>
                <UlvenikIcon action="action.details" size={16} />
              </button>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Overflow Menu: Edit Record | Archive Record / Restore Record | Delete Record */}
      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Record Options"
      >
        <div className="space-y-2.5">
          <Link
            href={`/dogs/${dogId}/health/records/${record.id}/edit` as Route}
            onClick={() => setMenuOpen(false)}
            className="flex min-h-[46px] items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.edit" size={18} />
            <span>Edit Record</span>
          </Link>

          <button
            type="button"
            onClick={async () => {
              await archiveHealthRecord(
                {
                  ownerUserId: accountCtx.ownerUserId,
                  deviceId: accountCtx.deviceId,
                },
                record.id,
                !record.isArchived,
              );
              setMenuOpen(false);
              router.push(`/dogs/${dogId}/health/records?category=${record.category}` as Route);
            }}
            className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="module.history" size={18} />
            <span>{record.isArchived ? "Restore Record" : "Archive Record"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setDeleteOpen(true);
            }}
            className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] bg-[var(--danger-fill)] px-4 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
          >
            Delete Record
          </button>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Health Record?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Permanently delete &ldquo;{record.title}&rdquo;? Shared documents in the dog&apos;s document library will remain intact.
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await softDeleteHealthRecord(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  record.id,
                );
                setDeleteOpen(false);
                router.push(`/dogs/${dogId}/health/records?category=${record.category}` as Route);
              }}
            >
              Delete Record
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      <MediaLightboxModal
        media={previewMedia}
        onClose={() => setPreviewMedia(null)}
      />

      <ResponsiveModalOrSheet
        open={Boolean(editingDose)}
        onClose={() => setEditingDose(null)}
        title="Edit Dose Log"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Status
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["given", "skipped"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setDoseStatus(st)}
                  className={`min-h-[42px] rounded-[10px] border font-inter text-[13px] font-semibold capitalize ${
                    doseStatus === st
                      ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/20 text-[var(--text-primary)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
                Date
              </label>
              <input
                type="date"
                value={doseDate}
                onChange={(e) => setDoseDate(e.target.value)}
                className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[14px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
                Time
              </label>
              <input
                type="time"
                value={doseTime}
                onChange={(e) => setDoseTime(e.target.value)}
                className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[14px]"
              />
            </div>
          </div>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setEditingDose(null)}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                if (!editingDose || !doseDate) return;
                const iso = `${doseDate}T${doseTime || "09:00"}:00Z`;
                await updateMedicationDoseLog(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  record.id,
                  editingDose.id,
                  { status: doseStatus, loggedAtIso: iso },
                );
                setEditingDose(null);
              }}
            >
              Save Changes
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={Boolean(deletingDose)}
        onClose={() => setDeletingDose(null)}
        title="Delete Dose Log?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[14px] text-[var(--text-secondary)]">
            Permanently remove this dose log entry from &ldquo;{record.title}&rdquo;?
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeletingDose(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (!deletingDose) return;
                await deleteMedicationDoseLog(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  record.id,
                  deletingDose.id,
                );
                setDeletingDose(null);
              }}
            >
              Delete Dose Log
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
