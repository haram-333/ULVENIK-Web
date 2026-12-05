"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  HealthCategory,
  HealthRecord,
  MediaItemRecord,
  WeightUnit,
} from "@/core/db/schema";
import type { AnalyticsDateRange } from "@/core/domain/counting";
import { formatRegionalDate } from "@/core/domain/datetime";
import {
  BCS_SCORE_GUIDE,
  CANONICAL_HEALTH_CATEGORIES,
  HEALTH_CATEGORY_MAP,
  REPRODUCTIVE_AREA_GROUPS,
  extractFilteredBcsSeries,
  extractFilteredWeightSeries,
} from "@/core/domain/health";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  completeHealthTreatmentCourse,
  getDogHealthWeightUnit,
  logMedicationDose,
  setDogHealthWeightUnit,
} from "@/core/repositories/health-repository";
import {
  renameMediaItem,
  saveSessionMediaFile,
  softDeleteMediaItem,
} from "@/core/repositories/media-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import {
  AnalyticsLineGraph,
  TimePeriodSheet,
  formatTimePeriodLabel,
} from "@/features/analytics/UlvenikCharts";
import { MediaLightboxModal } from "@/features/sessions/SessionDetailsView";

export function HealthRecordsHubView({
  dogId,
  activeCategory,
}: {
  dogId: string;
  activeCategory: HealthCategory | null;
}) {
  const accountCtx = useActiveAccountContext();
  const accountWeightUnit: WeightUnit =
    accountCtx.account?.regional.weightUnit === "lb" ? "lb" : "kg";
  const dateFmt = accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY";
  const tzIana = accountCtx.account?.regional.timeZoneIana ?? "UTC";

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, records, mediaItems] = await Promise.all([
      db.dogs.get(dogId),
      db.healthRecords
        .where("dogId")
        .equals(dogId)
        .filter((r) => !r.isDeleted && !r.isArchived)
        .toArray(),
      db.mediaItems.where("dogId").equals(dogId).filter((m) => !m.isDeleted).toArray(),
    ]);
    return {
      dog: dog && !dog.isDeleted ? dog : null,
      records: [...records].sort((a, b) =>
        b.originalDate.localeCompare(a.originalDate),
      ),
      mediaItems: [...mediaItems].sort((a, b) =>
        b.originalDate.localeCompare(a.originalDate),
      ),
      todayYmd: new Date().toISOString().slice(0, 10),
    };
  }, [dogId]);

  const [weightUnit, setWeightUnit] = useState<WeightUnit>(() =>
    getDogHealthWeightUnit(dogId, accountWeightUnit),
  );
  const [chartRange, setChartRange] = useState<AnalyticsDateRange>("lifetime");
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);
  const [reproTab, setReproTab] = useState<
    "heat_cycle" | "mating_record" | "pregnancy_whelping" | "male_reproductive" | "spay_neuter"
  >("heat_cycle");
  const [bcsGuideOpen, setBcsGuideOpen] = useState(false);

  // Document Library actions
  const [previewDoc, setPreviewDoc] = useState<MediaItemRecord | null>(null);
  const [renameDoc, setRenameDoc] = useState<MediaItemRecord | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteDocTarget, setDeleteDocTarget] = useState<MediaItemRecord | null>(null);

  if (snapshot !== undefined && !snapshot.dog) {
    return (
      <Container preset="workspace" className="space-y-6">
        <EmptyState
          icon="dogs"
          title="Dog Not Found"
          description="Select an active dog to view Health Records."
          action={
            <Link
              href="/dogs"
              className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Back to Dogs
            </Link>
          }
        />
      </Container>
    );
  }

  const dog = snapshot?.dog ?? null;
  const allRecords = snapshot?.records ?? [];
  const allMedia = snapshot?.mediaItems ?? [];
  const documents = allMedia.filter(
    (m) => m.kind === "document" || m.linkedHealthIds.length > 0,
  );
  const todayYmd = snapshot?.todayYmd ?? "";

  // Main 12-Category Grid (6 rows x 2 cols per `v6 pp. 3, 10, 24`)
  if (!activeCategory) {
    return (
      <Container preset="workspace" className="space-y-6 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href={`/dogs/${dogId}?tab=health` as Route}
              aria-label="Back to Dog Health"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.back" size={18} />
            </Link>
            <div>
              <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
                Health Records
              </h1>
              {dog ? (
                <p className="mt-1 font-inter text-[13px] text-[var(--text-secondary)]">
                  {dog.name}
                </p>
              ) : null}
            </div>
          </div>

          <Link
            href={`/dogs/${dogId}/health/records/new` as Route}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[13px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <UlvenikIcon action="action.add" size={17} />
            <span>Add Health Record</span>
          </Link>
        </div>

        {/* Exact Empty State Rule (`v6 p. 24`): Show empty card while keeping 12-category grid visible */}
        {allRecords.length === 0 ? (
          <EmptyState
            icon="health"
            title="No Health Records Yet"
            description="Start building your dog's health history by adding their first record."
            action={
              <Link
                href={`/dogs/${dogId}/health/records/new` as Route}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
              >
                <UlvenikIcon action="action.add" size={18} />
                <span>Add Health Record</span>
              </Link>
            }
          />
        ) : null}

        {/* Exact 6 rows x 2 columns Canonical Health Categories (`v6 p. 3`) */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {CANONICAL_HEALTH_CATEGORIES.map((cat) => {
            const count =
              cat.category === "document"
                ? documents.length
                : allRecords.filter((r) => r.category === cat.category).length;

            return (
              <Link
                key={cat.category}
                href={`/dogs/${dogId}/health/records?category=${cat.category}` as Route}
                className="block"
              >
                <Card
                  interactive
                  padding="md"
                  className="flex h-full items-center justify-between gap-3"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]">
                      <UlvenikIcon
                        action={
                          cat.category === "weight" || cat.category === "body_condition"
                            ? "module.progress"
                            : cat.category === "document"
                              ? "action.recordSession"
                              : "module.health"
                        }
                        size={20}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                        {cat.label}
                      </p>
                      <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                        {count} {count === 1 ? "record" : "records"}
                      </p>
                    </div>
                  </div>
                  <UlvenikIcon
                    action="action.details"
                    size={16}
                    className="shrink-0 text-[var(--text-muted)]"
                  />
                </Card>
              </Link>
            );
          })}
        </div>
      </Container>
    );
  }

  // Category-specific View
  const meta = HEALTH_CATEGORY_MAP[activeCategory];
  const categoryRecords = allRecords.filter((r) => r.category === activeCategory);

  const refDate = todayYmd ? new Date(`${todayYmd}T12:00:00Z`) : new Date();
  const weightSeries =
    activeCategory === "weight"
      ? extractFilteredWeightSeries({
          dogId,
          healthRecords: allRecords,
          preferredWeightUnit: weightUnit,
          range: chartRange,
          now: refDate,
        })
      : [];
  const bcsSeries =
    activeCategory === "body_condition"
      ? extractFilteredBcsSeries({
          dogId,
          healthRecords: allRecords,
          range: chartRange,
          now: refDate,
        })
      : [];

  const handleUploadDocument = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    e.target.value = "";
    const ctx = {
      ownerUserId: accountCtx.ownerUserId,
      deviceId: accountCtx.deviceId,
    };
    const nowIso = new Date().toISOString();
    for (const file of files) {
      const kind = file.type.startsWith("video/")
        ? "video"
        : file.type.startsWith("image/")
          ? "photo"
          : "document";
      await saveSessionMediaFile({
        ctx,
        dogId,
        file,
        fileName: file.name,
        kind,
        originalDateIso: nowIso,
        title: file.name,
      });
    }
  };

  return (
    <Container preset="workspace" className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={`/dogs/${dogId}/health/records` as Route}
            aria-label="Back to Health Records"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>
          <div>
            <h1 className="font-barlow text-[26px] font-extrabold uppercase leading-none sm:text-[32px]">
              {meta.label}
            </h1>
            {dog ? (
              <p className="mt-1 font-inter text-[13px] text-[var(--text-secondary)]">
                {dog.name}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeCategory === "vaccination" ? (
            <Link
              href={`/dogs/${dogId}/health/records/new?category=vaccination&subType=titre_test` as Route}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium hover:border-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.add" size={16} />
              <span>Add Titre Test</span>
            </Link>
          ) : null}

          {activeCategory === "document" ? (
            <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[13px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]">
              <UlvenikIcon action="action.add" size={17} />
              <span>{meta.addLabel}</span>
              <input
                type="file"
                multiple
                accept=".pdf,.doc,.docx,image/*,video/*"
                onChange={handleUploadDocument}
                className="sr-only"
              />
            </label>
          ) : (
            <Link
              href={`/dogs/${dogId}/health/records/new?category=${activeCategory}` as Route}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[13px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
            >
              <UlvenikIcon action="action.add" size={17} />
              <span>{meta.addLabel}</span>
            </Link>
          )}
        </div>
      </div>

      {/* WEIGHT TRACKER SPECIALIZED HEADER & CHART */}
      {activeCategory === "weight" && categoryRecords.length > 0 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Weight unit"
              className="inline-flex rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] p-0.5"
            >
              {(["kg", "lb"] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => {
                    setWeightUnit(u);
                    setDogHealthWeightUnit(dogId, u);
                  }}
                  className={`rounded-[8px] px-3 py-1 font-inter text-[12px] font-medium ${
                    weightUnit === u
                      ? "bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPeriodSheetOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium"
            >
              <UlvenikIcon
                action="module.calendar"
                size={15}
                className="text-[var(--accent-mint)]"
              />
              <span>{formatTimePeriodLabel(chartRange)}</span>
            </button>
          </div>

          <AnalyticsLineGraph
            title="Weight Progression"
            subtitle={`Displayed in ${weightUnit} (original units preserved)`}
            points={weightSeries.map((pt) => ({
              key: pt.recordId,
              label: formatRegionalDate(pt.originalDate, dateFmt, tzIana).slice(0, 5),
              value: pt.displayValue,
              detail: `${pt.displayValue} ${pt.displayUnit} (${formatRegionalDate(
                pt.originalDate,
                dateFmt,
                tzIana,
              )})`,
            }))}
            unitLabel={weightUnit}
          />
        </div>
      ) : null}

      {/* BODY CONDITION CHART + 1-9 VISUAL GUIDE */}
      {activeCategory === "body_condition" ? (
        <div className="space-y-4">
          <Card padding="md" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
                9-Point Body Condition Guide (4–5 Ideal)
              </p>
              <button
                type="button"
                onClick={() => setBcsGuideOpen((p) => !p)}
                className="font-inter text-[12px] font-medium text-[var(--accent-mint)] hover:underline"
              >
                {bcsGuideOpen ? "Hide Guide" : "Show 1–9 Scale"}
              </button>
            </div>
            {bcsGuideOpen ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {BCS_SCORE_GUIDE.map((item) => (
                  <div
                    key={item.score}
                    className={`rounded-[10px] border p-2.5 font-inter text-[12px] ${
                      item.band === "Ideal"
                        ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <p className="font-semibold">
                      {item.score}/9 · {item.band}
                    </p>
                    <p className="mt-0.5 text-[var(--text-secondary)]">
                      {item.summary}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
          </Card>

          {categoryRecords.length > 0 ? (
            <>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setPeriodSheetOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium"
                >
                  <UlvenikIcon
                    action="module.calendar"
                    size={15}
                    className="text-[var(--accent-mint)]"
                  />
                  <span>{formatTimePeriodLabel(chartRange)}</span>
                </button>
              </div>
              <AnalyticsLineGraph
                title="Body Condition Progress (1–9)"
                points={bcsSeries.map((pt) => ({
                  key: pt.recordId,
                  label: formatRegionalDate(pt.originalDate, dateFmt, tzIana).slice(0, 5),
                  value: pt.score,
                  detail: `${pt.score} / 9`,
                }))}
                unitLabel="/9"
              />
            </>
          ) : null}
        </div>
      ) : null}

      {/* REPRODUCTIVE 5 INTERNAL AREAS SELECTOR */}
      {activeCategory === "reproductive" ? (
        <div className="flex flex-wrap gap-2">
          {REPRODUCTIVE_AREA_GROUPS.map((grp) => (
            <button
              key={grp.id}
              type="button"
              onClick={() => setReproTab(grp.id)}
              className={`min-h-[38px] rounded-[10px] border px-3.5 font-inter text-[13px] font-medium transition-colors ${
                reproTab === grp.id
                  ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {grp.label}
            </button>
          ))}
        </div>
      ) : null}

      {/* DOCUMENTS LIBRARY VIEW */}
      {activeCategory === "document" ? (
        documents.length === 0 ? (
          <EmptyState
            icon="health"
            title={meta.emptyTitle}
            description={meta.emptyDescription}
            action={
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]">
                <UlvenikIcon action="action.add" size={18} />
                <span>{meta.addLabel}</span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,image/*,video/*"
                  onChange={handleUploadDocument}
                  className="sr-only"
                />
              </label>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {documents.map((docItem) => (
              <Card
                key={docItem.id}
                padding="sm"
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => setPreviewDoc(docItem)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate font-inter text-[14px] font-semibold">
                    {docItem.title || docItem.fileName}
                  </p>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    {formatRegionalDate(docItem.originalDate, dateFmt, tzIana)} · Linked to{" "}
                    {docItem.linkedHealthIds.length}{" "}
                    {docItem.linkedHealthIds.length === 1 ? "record" : "records"}
                  </p>
                </button>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    className="min-h-[34px] px-2.5 py-1 text-[12px]"
                    onClick={() => {
                      setRenameDoc(docItem);
                      setRenameValue(docItem.title || docItem.fileName);
                    }}
                  >
                    Rename
                  </Button>
                  <Button
                    variant="danger"
                    className="min-h-[34px] px-2.5 py-1 text-[12px]"
                    onClick={() => setDeleteDocTarget(docItem)}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : (
        /* CATEGORY RECORD LISTS */
        (() => {
          const displayed =
            activeCategory === "reproductive"
              ? categoryRecords.filter((r) => {
                  const grp = REPRODUCTIVE_AREA_GROUPS.find((g) => g.id === reproTab);
                  return grp && r.reproductiveArea
                    ? grp.areas.includes(r.reproductiveArea)
                    : false;
                })
              : categoryRecords;

          if (displayed.length === 0) {
            return (
              <EmptyState
                icon="health"
                title={meta.emptyTitle}
                description={meta.emptyDescription}
                action={
                  <Link
                    href={`/dogs/${dogId}/health/records/new?category=${activeCategory}` as Route}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
                  >
                    <UlvenikIcon action="action.add" size={18} />
                    <span>{meta.addLabel}</span>
                  </Link>
                }
              />
            );
          }

          return (
            <div className="space-y-3">
              {displayed.map((rec: HealthRecord) => (
                <Card
                  key={rec.id}
                  interactive
                  padding="sm"
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <Link
                    href={`/dogs/${dogId}/health/records/${rec.id}` as Route}
                    className="min-w-0 flex-1"
                  >
                    <p className="truncate font-inter text-[15px] font-semibold">
                      {rec.title}
                    </p>
                    <p className="mt-0.5 truncate font-inter text-[12px] text-[var(--text-muted)]">
                      {formatRegionalDate(rec.originalDate, dateFmt, tzIana)}
                      {rec.category === "weight" && rec.numericValue
                        ? ` · ${rec.numericValue} ${rec.unit ?? "kg"}`
                        : ""}
                      {rec.category === "body_condition" && rec.bodyConditionScore
                        ? ` · ${rec.bodyConditionScore} / 9`
                        : ""}
                      {rec.details?.subType === "titre_test" ? " · Titre Test" : ""}
                      {rec.details?.conditionStatus
                        ? ` · ${rec.details.conditionStatus}`
                        : ""}
                      {rec.details?.injuryStatus ? ` · ${rec.details.injuryStatus}` : ""}
                      {rec.isActiveTreatment === true
                        ? " · Active"
                        : rec.isActiveTreatment === false
                          ? " · History"
                          : ""}
                    </p>
                  </Link>

                  <div className="flex shrink-0 items-center gap-2">
                    {rec.category === "medication" && rec.isActiveTreatment ? (
                      <>
                        <Button
                          variant="secondary"
                          className="min-h-[34px] px-2.5 py-1 text-[12px]"
                          onClick={() =>
                            void logMedicationDose(
                              {
                                ownerUserId: accountCtx.ownerUserId,
                                deviceId: accountCtx.deviceId,
                              },
                              rec.id,
                              "given",
                            )
                          }
                        >
                          Given
                        </Button>
                        <Button
                          variant="secondary"
                          className="min-h-[34px] px-2.5 py-1 text-[12px]"
                          onClick={() =>
                            void logMedicationDose(
                              {
                                ownerUserId: accountCtx.ownerUserId,
                                deviceId: accountCtx.deviceId,
                              },
                              rec.id,
                              "skipped",
                            )
                          }
                        >
                          Skipped
                        </Button>
                        <Button
                          variant="primary"
                          className="min-h-[34px] px-2.5 py-1 text-[12px]"
                          onClick={() =>
                            void completeHealthTreatmentCourse(
                              {
                                ownerUserId: accountCtx.ownerUserId,
                                deviceId: accountCtx.deviceId,
                              },
                              rec.id,
                            )
                          }
                        >
                          Complete
                        </Button>
                      </>
                    ) : null}

                    <Link
                      href={`/dogs/${dogId}/health/records/${rec.id}` as Route}
                      aria-label={`Open ${rec.title}`}
                      className="text-[var(--text-muted)]"
                    >
                      <UlvenikIcon action="action.details" size={16} />
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          );
        })()
      )}

      <TimePeriodSheet
        open={periodSheetOpen}
        onClose={() => setPeriodSheetOpen(false)}
        value={chartRange}
        onChange={setChartRange}
      />

      <MediaLightboxModal
        media={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />

      <ResponsiveModalOrSheet
        open={Boolean(renameDoc)}
        onClose={() => setRenameDoc(null)}
        title="Rename Document"
      >
        <div className="space-y-4">
          <input
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
          />
          <Button
            variant="primary"
            actionIcon="action.save"
            fullWidth
            onClick={async () => {
              if (!renameDoc) return;
              await renameMediaItem(
                {
                  ownerUserId: accountCtx.ownerUserId,
                  deviceId: accountCtx.deviceId,
                },
                renameDoc.id,
                renameValue,
              );
              setRenameDoc(null);
            }}
          >
            Save Name
          </Button>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={Boolean(deleteDocTarget)}
        onClose={() => setDeleteDocTarget(null)}
        title="Delete Document?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Delete &ldquo;{deleteDocTarget?.title || deleteDocTarget?.fileName}&rdquo; from this dog&apos;s document library?
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeleteDocTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (!deleteDocTarget) return;
                await softDeleteMediaItem(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  deleteDocTarget.id,
                );
                setDeleteDocTarget(null);
              }}
            >
              Delete Document
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
