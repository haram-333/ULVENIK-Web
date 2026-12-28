"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  HealthCategory,
  HealthRecord,
  HealthRecordDetails,
  HealthSeverity,
  NotificationTimingOption,
  ReminderRepeatRule,
  ReproductiveArea,
  WeightUnit,
} from "@/core/db/schema";
import {
  BCS_SCORE_GUIDE,
  CANONICAL_HEALTH_CATEGORIES,
  HEALTH_CATEGORY_MAP,
} from "@/core/domain/health";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { upsertHealthRecord } from "@/core/repositories/health-repository";
import { saveSessionMediaFile } from "@/core/repositories/media-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

/**
 * Unified Add / Edit Health Record Form across all 12 approved Health Categories
 * (`Health Frontend Review v6 pp. 4-5, 11-18, 25`).
 * Keeps each category's exact approved fields separate (e.g. Medications have Prescribed By
 * & Administration Method while Supplements strictly exclude both).
 */
export function HealthRecordFormView({
  dogId,
  initialCategory = "weight",
  initialSubType,
  initialReproductiveArea,
  initialDate,
  existingRecord,
}: {
  dogId: string;
  initialCategory?: HealthCategory;
  initialSubType?: string | null;
  initialReproductiveArea?: ReproductiveArea | null;
  initialDate?: string | null;
  existingRecord?: HealthRecord | null;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const defaultWeightUnit: WeightUnit =
    accountCtx.account?.regional.weightUnit === "lb" ? "lb" : "kg";

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, records, mediaItems] = await Promise.all([
      db.dogs.get(dogId),
      db.healthRecords.where("dogId").equals(dogId).filter((r) => !r.isDeleted).toArray(),
      db.mediaItems.where("dogId").equals(dogId).filter((m) => !m.isDeleted).toArray(),
    ]);
    return {
      dog,
      records,
      mediaItems,
      todayLocalIso: new Date().toISOString().slice(0, 16),
    };
  }, [dogId]);

  const [category, setCategory] = useState<HealthCategory>(
    existingRecord?.category ?? initialCategory,
  );
  const [title, setTitle] = useState<string>(existingRecord?.title ?? "");
  const [dateTimeLocal, setDateTimeLocal] = useState<string>(
    existingRecord?.originalDate?.slice(0, 16) ??
      (initialDate && /^\d{4}-\d{2}-\d{2}/.test(initialDate)
        ? `${initialDate.slice(0, 10)}T09:00`
        : ""),
  );
  const [notes, setNotes] = useState<string>(existingRecord?.notes ?? "");
  const [numericValue, setNumericValue] = useState<string>(
    existingRecord?.numericValue !== null && existingRecord?.numericValue !== undefined
      ? String(existingRecord.numericValue)
      : "",
  );
  const [weightUnit, setWeightUnit] = useState<WeightUnit>(
    existingRecord?.unit === "lb" || existingRecord?.unit === "kg"
      ? existingRecord.unit
      : defaultWeightUnit,
  );
  const [bcsScore, setBcsScore] = useState<number>(
    existingRecord?.bodyConditionScore ?? 5,
  );

  // Medication / Supplement / Vaccine / Parasite / Vet / Allergy / Injury / Reproductive details
  const d0 = existingRecord?.details ?? {};
  const [subType, setSubType] = useState<string>(
    d0.subType ??
      initialSubType ??
      (category === "allergy_condition"
        ? "allergy"
        : category === "injury_rehab"
          ? "injury"
          : ""),
  );
  const [isActiveTreatment, setIsActiveTreatment] = useState<boolean>(
    existingRecord?.isActiveTreatment ?? true,
  );
  const [prescribedBy, setPrescribedBy] = useState<string>(
    existingRecord?.prescribedBy ?? "",
  );
  const [adminMethod, setAdminMethod] = useState<string>(
    existingRecord?.administrationMethod ?? "",
  );
  const [dosage, setDosage] = useState<string>(d0.dosage ?? "");
  const [frequency, setFrequency] = useState<string>(d0.frequency ?? "");
  const [brand, setBrand] = useState<string>(d0.brand ?? "");
  const [purpose, setPurpose] = useState<string>(d0.purpose ?? "");
  const [endDateIso, setEndDateIso] = useState<string>(d0.endDateIso ?? "");
  const [nextDueIso, setNextDueIso] = useState<string>(d0.nextDueIso ?? "");
  const [vetPractice, setVetPractice] = useState<string>(d0.vetPractice ?? "");
  const [veterinarian, setVeterinarian] = useState<string>(d0.veterinarian ?? "");
  const [batchNumber, setBatchNumber] = useState<string>(d0.batchNumber ?? "");
  const [titreDiseases, setTitreDiseases] = useState<string>(d0.titreDiseases ?? "");
  const [titreResult, setTitreResult] = useState<string>(d0.titreResult ?? "");
  const [parasiteType, setParasiteType] = useState<"flea" | "tick" | "worming" | "other">(
    d0.parasiteType ?? "flea",
  );
  const [diagnosisFindings, setDiagnosisFindings] = useState<string>(
    d0.diagnosisFindings ?? "",
  );
  const [treatmentRecommendations, setTreatmentRecommendations] = useState<string>(
    d0.treatmentRecommendations ?? "",
  );
  const [followUpIso, setFollowUpIso] = useState<string>(d0.followUpIso ?? "");
  const [symptoms, setSymptoms] = useState<string>(d0.symptoms ?? "");
  const [severity, setSeverity] = useState<HealthSeverity | "">(d0.severity ?? "");
  const [vetConfirmed, setVetConfirmed] = useState<boolean>(Boolean(d0.vetConfirmed));
  const [managementPlan, setManagementPlan] = useState<string>(
    d0.managementPlan ?? "",
  );
  const [conditionStatus, setConditionStatus] = useState<"active" | "resolved">(
    d0.conditionStatus ?? "active",
  );
  const [bodyArea, setBodyArea] = useState<string>(d0.bodyArea ?? "");
  const [injuryStatus, setInjuryStatus] = useState<"active" | "recovering" | "resolved">(
    d0.injuryStatus ?? "active",
  );
  const [durationMinutes, setDurationMinutes] = useState<string>(
    d0.durationMinutes ? String(d0.durationMinutes) : "",
  );
  const [practitionerClinic, setPractitionerClinic] = useState<string>(
    d0.practitionerClinic ?? "",
  );
  const [linkedInjuryId, setLinkedInjuryId] = useState<string>(
    d0.linkedInjuryId ?? "",
  );
  const [linkedRecordId, setLinkedRecordId] = useState<string>(
    d0.linkedRecordId ?? "",
  );

  // Reproductive fields
  const [reproArea, setReproArea] = useState<ReproductiveArea>(
    existingRecord?.reproductiveArea ?? initialReproductiveArea ?? "heat_cycle",
  );
  const [heatEndDateIso, setHeatEndDateIso] = useState<string>(
    d0.heatEndDateIso ?? "",
  );
  const [dischargeBleeding, setDischargeBleeding] = useState<string>(
    d0.dischargeBleeding ?? "",
  );
  const [behaviours, setBehaviours] = useState<string>(d0.behaviours ?? "");
  const [standingHeatDates, setStandingHeatDates] = useState<string>(
    d0.standingHeatDates ?? "",
  );
  const [nextExpectedSeasonIso, setNextExpectedSeasonIso] = useState<string>(
    d0.nextExpectedSeasonIso ?? "",
  );
  const [matingType, setMatingType] = useState<"natural" | "artificial_insemination">(
    d0.matingType ?? "natural",
  );
  const [partnerNameBreed, setPartnerNameBreed] = useState<string>(
    d0.partnerNameBreed ?? "",
  );
  const [additionalMatingDates, setAdditionalMatingDates] = useState<string>(
    (d0.additionalMatingDates ?? []).join(", "),
  );
  const [linkedHeatCycleId, setLinkedHeatCycleId] = useState<string>(
    d0.linkedHeatCycleId ?? "",
  );
  const [linkedMatingId, setLinkedMatingId] = useState<string>(
    d0.linkedMatingId ?? "",
  );
  const [linkedPregnancyId, setLinkedPregnancyId] = useState<string>(
    d0.linkedPregnancyId ?? "",
  );
  const [confirmationDateIso, setConfirmationDateIso] = useState<string>(
    d0.confirmationDateIso ?? "",
  );
  const [confirmationMethod, setConfirmationMethod] = useState<string>(
    d0.confirmationMethod ?? "",
  );
  const [expectedDueDateIso, setExpectedDueDateIso] = useState<string>(
    d0.expectedDueDateIso ?? "",
  );
  const [pregnancyStatus, setPregnancyStatus] = useState<
    "suspected" | "confirmed" | "completed" | "unsuccessful"
  >(d0.pregnancyStatus ?? "suspected");
  const [totalPuppiesBorn, setTotalPuppiesBorn] = useState<string>(
    d0.totalPuppiesBorn !== undefined && d0.totalPuppiesBorn !== null
      ? String(d0.totalPuppiesBorn)
      : "",
  );
  const [maleCount, setMaleCount] = useState<string>(
    d0.maleCount !== undefined && d0.maleCount !== null ? String(d0.maleCount) : "",
  );
  const [femaleCount, setFemaleCount] = useState<string>(
    d0.femaleCount !== undefined && d0.femaleCount !== null
      ? String(d0.femaleCount)
      : "",
  );
  const [liveBirths, setLiveBirths] = useState<string>(
    d0.liveBirths !== undefined && d0.liveBirths !== null ? String(d0.liveBirths) : "",
  );
  const [stillbirths, setStillbirths] = useState<string>(
    d0.stillbirths !== undefined && d0.stillbirths !== null ? String(d0.stillbirths) : "",
  );
  const [complications, setComplications] = useState<string>(d0.complications ?? "");
  const [fertilityTestResults, setFertilityTestResults] = useState<string>(
    d0.fertilityTestResults ?? "",
  );
  const [pregnancyConfirmed, setPregnancyConfirmed] = useState<"yes" | "no" | "unknown">(
    d0.pregnancyConfirmed ?? "unknown",
  );
  const [litterOutcome, setLitterOutcome] = useState<string>(d0.litterOutcome ?? "");
  const [procedureType, setProcedureType] = useState<string>(d0.procedureType ?? "");
  const [recoveryNotes, setRecoveryNotes] = useState<string>(d0.recoveryNotes ?? "");

  // Attachments & Shared Library Documents
  const [mediaIds, setMediaIds] = useState<string[]>(
    existingRecord?.mediaIds ? [...existingRecord.mediaIds] : [],
  );
  const [docLibraryOpen, setDocLibraryOpen] = useState(false);

  // Reminder toggle & timing
  const [reminderEnabled, setReminderEnabled] = useState<boolean>(
    Boolean(d0.reminderEnabled),
  );
  const [reminderRepeat, setReminderRepeat] = useState<ReminderRepeatRule>("none");
  const [reminderTiming, setReminderTiming] = useState<NotificationTimingOption>(
    d0.reminderLeadOption ?? "1_day_before",
  );

  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveDateLocal = dateTimeLocal || snapshot?.todayLocalIso || "";
  const dogMedia = snapshot?.mediaItems ?? [];
  const existingRecords = (snapshot?.records ?? []).filter(
    (r) => !r.isArchived && r.id !== existingRecord?.id,
  );
  const injuries = existingRecords.filter(
    (r) => r.category === "injury_rehab" && r.details?.subType !== "rehab",
  );
  const heatCycles = existingRecords.filter(
    (r) => r.category === "reproductive" && r.reproductiveArea === "heat_cycle",
  );
  const matings = existingRecords.filter(
    (r) => r.category === "reproductive" && r.reproductiveArea === "mating_record",
  );
  const pregnancies = existingRecords.filter(
    (r) => r.category === "reproductive" && r.reproductiveArea === "pregnancy_record",
  );

  const handleBack = () => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    router.push(
      (existingRecord
        ? `/dogs/${dogId}/health/records/${existingRecord.id}`
        : `/dogs/${dogId}/health/records?category=${category}`) as Route,
    );
  };

  const handleFileAttach = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    e.target.value = "";
    const ctx = {
      ownerUserId: accountCtx.ownerUserId,
      deviceId: accountCtx.deviceId,
    };
    const iso = effectiveDateLocal
      ? new Date(effectiveDateLocal).toISOString()
      : new Date().toISOString();

    const added: string[] = [];
    for (const file of files) {
      const kind = file.type.startsWith("video/")
        ? "video"
        : file.type.startsWith("image/")
          ? "photo"
          : "document";
      const saved = await saveSessionMediaFile({
        ctx,
        dogId,
        file,
        fileName: file.name,
        kind,
        originalDateIso: iso,
        title: file.name,
      });
      added.push(saved.id);
    }
    setMediaIds((prev) => Array.from(new Set([...prev, ...added])));
    setDirty(true);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;

    const parsedDate = new Date(effectiveDateLocal);
    const originalDate = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    let resolvedTitle = title.trim();
    if (category === "weight") {
      const n = Number(numericValue);
      if (!numericValue.trim() || Number.isNaN(n) || n <= 0) {
        setError("Please enter a valid positive weight.");
        return;
      }
      resolvedTitle = resolvedTitle || `Weight (${n} ${weightUnit})`;
    } else if (category === "body_condition") {
      resolvedTitle = resolvedTitle || `Body Condition (${bcsScore} / 9)`;
    } else if (category === "reproductive") {
      if (reproArea === "whelping_record" && !totalPuppiesBorn.trim()) {
        setError("Please enter the total number of puppies born.");
        return;
      }
      resolvedTitle =
        resolvedTitle ||
        (reproArea === "heat_cycle"
          ? "Heat Cycle"
          : reproArea === "mating_record"
            ? "Mating Record"
            : reproArea === "pregnancy_record"
              ? "Pregnancy Record"
              : reproArea === "whelping_record"
                ? "Whelping Record"
                : reproArea === "male_reproductive"
                  ? "Male Breeding Record"
                  : "Spay / Neuter Procedure");
    } else if (category === "vaccination" && subType === "titre_test") {
      if (!titreDiseases.trim()) {
        setError("Please enter the disease(s) tested.");
        return;
      }
      resolvedTitle = resolvedTitle || `Titre Test · ${titreDiseases.trim()}`;
    } else if (!resolvedTitle) {
      setError("Please enter a title or name for this record.");
      return;
    }

    const details: HealthRecordDetails = {
      subType: subType || null,
      nextDueIso: nextDueIso || null,
      endDateIso: endDateIso || null,
      dosage: dosage.trim() || null,
      frequency: frequency.trim() || null,
      brand: brand.trim() || null,
      purpose: purpose.trim() || null,
      vetPractice: vetPractice.trim() || null,
      veterinarian: veterinarian.trim() || null,
      batchNumber: batchNumber.trim() || null,
      titreDiseases: titreDiseases.trim() || null,
      titreResult: titreResult.trim() || null,
      parasiteType: category === "parasite_prevention" ? parasiteType : null,
      diagnosisFindings: diagnosisFindings.trim() || null,
      treatmentRecommendations: treatmentRecommendations.trim() || null,
      followUpIso: followUpIso || null,
      symptoms: symptoms.trim() || null,
      severity: severity || null,
      vetConfirmed,
      managementPlan: managementPlan.trim() || null,
      conditionStatus: category === "allergy_condition" ? conditionStatus : null,
      bodyArea: bodyArea.trim() || null,
      injuryStatus:
        category === "injury_rehab" && subType !== "rehab" ? injuryStatus : null,
      durationMinutes: durationMinutes.trim() ? Number(durationMinutes) : null,
      practitionerClinic: practitionerClinic.trim() || null,
      linkedInjuryId: linkedInjuryId || null,
      linkedRecordId: linkedRecordId || null,
      heatEndDateIso: heatEndDateIso || null,
      dischargeBleeding: dischargeBleeding.trim() || null,
      behaviours: behaviours.trim() || null,
      standingHeatDates: standingHeatDates.trim() || null,
      nextExpectedSeasonIso: nextExpectedSeasonIso || null,
      matingType:
        category === "reproductive" &&
        (reproArea === "mating_record" || reproArea === "male_reproductive")
          ? matingType
          : null,
      partnerNameBreed: partnerNameBreed.trim() || null,
      additionalMatingDates: additionalMatingDates
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      linkedHeatCycleId: linkedHeatCycleId || null,
      linkedMatingId: linkedMatingId || null,
      linkedPregnancyId: linkedPregnancyId || null,
      confirmationDateIso: confirmationDateIso || null,
      confirmationMethod: confirmationMethod.trim() || null,
      expectedDueDateIso: expectedDueDateIso || null,
      pregnancyStatus:
        category === "reproductive" && reproArea === "pregnancy_record"
          ? pregnancyStatus
          : null,
      totalPuppiesBorn: totalPuppiesBorn.trim() ? Number(totalPuppiesBorn) : null,
      maleCount: maleCount.trim() ? Number(maleCount) : null,
      femaleCount: femaleCount.trim() ? Number(femaleCount) : null,
      liveBirths: liveBirths.trim() ? Number(liveBirths) : null,
      stillbirths: stillbirths.trim() ? Number(stillbirths) : null,
      complications: complications.trim() || null,
      fertilityTestResults: fertilityTestResults.trim() || null,
      pregnancyConfirmed:
        category === "reproductive" && reproArea === "male_reproductive"
          ? pregnancyConfirmed
          : null,
      litterOutcome: litterOutcome.trim() || null,
      procedureType: procedureType.trim() || null,
      recoveryNotes: recoveryNotes.trim() || null,
      reminderEnabled,
      reminderLeadOption: reminderTiming,
    };

    const reminderDueCandidate =
      nextDueIso ||
      followUpIso ||
      nextExpectedSeasonIso ||
      expectedDueDateIso ||
      originalDate;

    setSaving(true);
    setError(null);
    try {
      const saved = await upsertHealthRecord(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          id: existingRecord?.id,
          dogId,
          category,
          originalDate,
          title: resolvedTitle,
          notes,
          numericValue: category === "weight" ? Number(numericValue) : null,
          unit: category === "weight" ? weightUnit : null,
          bodyConditionScore: category === "body_condition" ? bcsScore : null,
          prescribedBy: category === "medication" ? prescribedBy : null,
          administrationMethod:
            category === "medication" || category === "parasite_prevention"
              ? adminMethod
              : null,
          isActiveTreatment:
            category === "medication" || category === "supplement"
              ? isActiveTreatment
              : null,
          reproductiveArea: category === "reproductive" ? reproArea : null,
          mediaIds,
          details,
          createOrSyncReminder: reminderEnabled
            ? {
                enabled: true,
                dueAtIso:
                  reminderDueCandidate.length === 10
                    ? `${reminderDueCandidate}T09:00:00.000Z`
                    : new Date(reminderDueCandidate).toISOString(),
                repeatRule: reminderRepeat,
                notificationTiming: reminderTiming,
              }
            : undefined,
        },
      );

      router.replace(`/dogs/${dogId}/health/records/${saved.id}` as Route);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save health record.",
      );
    } finally {
      setSaving(false);
    }
  };

  const catMeta = HEALTH_CATEGORY_MAP[category];

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      {/* Header: Cancel top-left, Centered Title, NO duplicate top-right Save */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium"
        >
          Cancel
        </button>
        <h1 className="truncate font-barlow text-[24px] font-extrabold uppercase leading-none sm:text-[30px]">
          {existingRecord ? `Edit ${catMeta.label}` : `Add ${catMeta.label}`}
        </h1>
        <span className="w-[70px]" aria-hidden="true" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <Card padding="lg" className="space-y-4">
          {!existingRecord ? (
            <div className="space-y-1.5">
              <label
                htmlFor="health-cat"
                className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
              >
                Category
              </label>
              <select
                id="health-cat"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as HealthCategory);
                  setSubType("");
                  setDirty(true);
                }}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
              >
                {CANONICAL_HEALTH_CATEGORIES.map((c) => (
                  <option key={c.category} value={c.category}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {/* Weight */}
          {category === "weight" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="weight-val"
                  className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
                >
                  Weight Value
                </label>
                <div className="flex gap-2">
                  <input
                    id="weight-val"
                    type="number"
                    step="0.1"
                    min={0.1}
                    value={numericValue}
                    onChange={(e) => {
                      setNumericValue(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="e.g. 28.5"
                    className="min-h-[46px] flex-1 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[15px]"
                  />
                  <select
                    aria-label="Weight unit"
                    value={weightUnit}
                    onChange={(e) => {
                      setWeightUnit(e.target.value as WeightUnit);
                      setDirty(true);
                    }}
                    className="min-h-[46px] rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                  >
                    <option value="kg">kg</option>
                    <option value="lb">lb</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="health-title-opt"
                  className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
                >
                  Label (Optional)
                </label>
                <input
                  id="health-title-opt"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="e.g. Morning weigh-in"
                  className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[15px]"
                />
              </div>
            </div>
          ) : category === "body_condition" ? (
            /* Body Condition Score 1-9 + Visual Guide (`v6 p. 11`) */
            <div className="space-y-3">
              <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
                Select Body Condition Score (1–9 · Under Ideal 1–3, Ideal 4–5, Over Ideal 6–9)
              </label>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-9">
                {BCS_SCORE_GUIDE.map((item) => {
                  const selected = bcsScore === item.score;
                  return (
                    <button
                      key={item.score}
                      type="button"
                      onClick={() => {
                        setBcsScore(item.score);
                        setDirty(true);
                      }}
                      className={`flex min-h-[44px] flex-col items-center justify-center rounded-[10px] border font-inter text-[13px] font-semibold transition-colors ${
                        selected
                          ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                          : item.band === "Ideal"
                            ? "border-[var(--accent-moss)]/50 bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <span>{item.score}</span>
                      {item.band === "Ideal" ? (
                        <span className="text-[9px] uppercase tracking-wide opacity-80">
                          Ideal
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <p className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-inter text-[12px] text-[var(--text-secondary)]">
                Score {bcsScore} / 9 ({BCS_SCORE_GUIDE[bcsScore - 1]?.band}):{" "}
                {BCS_SCORE_GUIDE[bcsScore - 1]?.summary}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label
                htmlFor="health-title"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                {category === "vet_visit"
                  ? "Reason for Visit"
                  : category === "injury_rehab" && subType === "rehab"
                    ? "Rehabilitation Activity"
                    : category === "medication"
                      ? "Medication Name"
                      : category === "supplement"
                        ? "Supplement Name"
                        : category === "vaccination"
                          ? subType === "titre_test"
                            ? "Titre Record Title (Optional)"
                            : "Vaccine Name"
                          : category === "parasite_prevention"
                            ? "Treatment Name"
                            : category === "reproductive"
                              ? "Record Title (Optional)"
                              : "Record Title"}
              </label>
              <input
                id="health-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setDirty(true);
                  if (error) setError(null);
                }}
                placeholder="Enter name or title"
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
              />
            </div>
          )}

          {/* Editable Historical / Future Date & Time */}
          <div className="space-y-1.5">
            <label
              htmlFor="health-date"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Date &amp; Time (Historical dates supported)
            </label>
            <input
              id="health-date"
              type="datetime-local"
              value={effectiveDateLocal}
              onChange={(e) => {
                setDateTimeLocal(e.target.value);
                setDirty(true);
              }}
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[15px]"
            />
          </div>

          {/* Medications (Active + Prescribed By + Administration Method) OR Supplements (NO Prescribed By/Admin Method) */}
          {category === "medication" || category === "supplement" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    {category === "medication" ? "Dosage" : "Dosage / Amount"}
                  </label>
                  <input
                    type="text"
                    value={dosage}
                    onChange={(e) => {
                      setDosage(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="e.g. 50 mg"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    Frequency
                  </label>
                  <input
                    type="text"
                    value={frequency}
                    onChange={(e) => {
                      setFrequency(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="e.g. Twice daily"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
              </div>

              {category === "medication" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                      Administration Method
                    </label>
                    <input
                      type="text"
                      value={adminMethod}
                      onChange={(e) => {
                        setAdminMethod(e.target.value);
                        setDirty(true);
                      }}
                      placeholder="e.g. Oral"
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                      Prescribed By
                    </label>
                    <input
                      type="text"
                      value={prescribedBy}
                      onChange={(e) => {
                        setPrescribedBy(e.target.value);
                        setDirty(true);
                      }}
                      placeholder="Veterinarian or practice"
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                      Brand (Optional)
                    </label>
                    <input
                      type="text"
                      value={brand}
                      onChange={(e) => {
                        setBrand(e.target.value);
                        setDirty(true);
                      }}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                      Purpose (Optional)
                    </label>
                    <input
                      type="text"
                      value={purpose}
                      onChange={(e) => {
                        setPurpose(e.target.value);
                        setDirty(true);
                      }}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    End Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={endDateIso.slice(0, 10)}
                    onChange={(e) => {
                      setEndDateIso(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex cursor-pointer items-center gap-2.5 font-inter text-[13px]">
                    <input
                      type="checkbox"
                      checked={isActiveTreatment}
                      onChange={(e) => {
                        setIsActiveTreatment(e.target.checked);
                        setDirty(true);
                      }}
                      className="h-4 w-4 accent-[var(--accent-primary)]"
                    />
                    <span>Currently Active</span>
                  </label>
                </div>
              </div>
            </div>
          ) : null}

          {/* Vaccinations & Nested Titre Test Records (`v6 p. 13`) */}
          {category === "vaccination" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSubType("vaccine");
                    setDirty(true);
                  }}
                  className={`min-h-[40px] rounded-[10px] border font-inter text-[13px] font-medium ${
                    subType !== "titre_test"
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  Vaccination Record
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubType("titre_test");
                    setDirty(true);
                  }}
                  className={`min-h-[40px] rounded-[10px] border font-inter text-[13px] font-medium ${
                    subType === "titre_test"
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  Titre Test Record
                </button>
              </div>

              {subType === "titre_test" ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                      Diseases Tested
                    </label>
                    <input
                      type="text"
                      value={titreDiseases}
                      onChange={(e) => {
                        setTitreDiseases(e.target.value);
                        setDirty(true);
                      }}
                      placeholder="e.g. Distemper, Parvovirus, Adenovirus"
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                        Lab Result (As Supplied)
                      </label>
                      <input
                        type="text"
                        value={titreResult}
                        onChange={(e) => {
                          setTitreResult(e.target.value);
                          setDirty(true);
                        }}
                        className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                        Lab / Veterinary Practice
                      </label>
                      <input
                        type="text"
                        value={vetPractice}
                        onChange={(e) => {
                          setVetPractice(e.target.value);
                          setDirty(true);
                        }}
                        className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                      Veterinary Practice (Optional)
                    </label>
                    <input
                      type="text"
                      value={vetPractice}
                      onChange={(e) => {
                        setVetPractice(e.target.value);
                        setDirty(true);
                      }}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                      Batch / Lot Number (Optional)
                    </label>
                    <input
                      type="text"
                      value={batchNumber}
                      onChange={(e) => {
                        setBatchNumber(e.target.value);
                        setDirty(true);
                      }}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                  {subType === "titre_test"
                    ? "Next Test Date (Optional)"
                    : "Next Due Date (Optional)"}
                </label>
                <input
                  type="date"
                  value={nextDueIso.slice(0, 10)}
                  onChange={(e) => {
                    setNextDueIso(e.target.value);
                    setDirty(true);
                  }}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                />
              </div>
            </div>
          ) : null}

          {/* Parasite Prevention (`v6 p. 13`) */}
          {category === "parasite_prevention" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    Treatment Type
                  </label>
                  <select
                    value={parasiteType}
                    onChange={(e) => {
                      setParasiteType(
                        e.target.value as "flea" | "tick" | "worming" | "other",
                      );
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  >
                    <option value="flea">Flea</option>
                    <option value="tick">Tick</option>
                    <option value="worming">Worming</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    Product / Brand (Optional)
                  </label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => {
                      setBrand(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    Dosage / Amount
                  </label>
                  <input
                    type="text"
                    value={dosage}
                    onChange={(e) => {
                      setDosage(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    Next Due Date (User-Entered Optional)
                  </label>
                  <input
                    type="date"
                    value={nextDueIso.slice(0, 10)}
                    onChange={(e) => {
                      setNextDueIso(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
              </div>
            </div>
          ) : null}

          {/* Vet Visits (`v6 p. 14`) */}
          {category === "vet_visit" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    Veterinary Practice
                  </label>
                  <input
                    type="text"
                    value={vetPractice}
                    onChange={(e) => {
                      setVetPractice(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    Veterinarian
                  </label>
                  <input
                    type="text"
                    value={veterinarian}
                    onChange={(e) => {
                      setVeterinarian(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                  Diagnosis / Findings
                </label>
                <textarea
                  rows={2}
                  value={diagnosisFindings}
                  onChange={(e) => {
                    setDiagnosisFindings(e.target.value);
                    setDirty(true);
                  }}
                  className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 text-[14px]"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    Treatment / Recommendations
                  </label>
                  <input
                    type="text"
                    value={treatmentRecommendations}
                    onChange={(e) => {
                      setTreatmentRecommendations(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    Follow-up Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={followUpIso.slice(0, 10)}
                    onChange={(e) => {
                      setFollowUpIso(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
              </div>
            </div>
          ) : null}

          {/* Allergies & Medical Conditions (`v6 p. 14`) */}
          {category === "allergy_condition" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSubType("allergy");
                    setDirty(true);
                  }}
                  className={`min-h-[40px] rounded-[10px] border font-inter text-[13px] font-medium ${
                    subType !== "condition"
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  Allergy / Sensitivity
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubType("condition");
                    setDirty(true);
                  }}
                  className={`min-h-[40px] rounded-[10px] border font-inter text-[13px] font-medium ${
                    subType === "condition"
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  Medical Condition
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    Severity (Optional)
                  </label>
                  <select
                    value={severity}
                    onChange={(e) => {
                      setSeverity(e.target.value as HealthSeverity | "");
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  >
                    <option value="">Not specified</option>
                    <option value="mild">Mild</option>
                    <option value="moderate">Moderate</option>
                    <option value="severe">Severe</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                    Status
                  </label>
                  <select
                    value={conditionStatus}
                    onChange={(e) => {
                      setConditionStatus(e.target.value as "active" | "resolved");
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  >
                    <option value="active">Active</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              </div>
              <input
                type="text"
                value={symptoms}
                onChange={(e) => {
                  setSymptoms(e.target.value);
                  setDirty(true);
                }}
                placeholder="Symptoms / Reactions (optional)"
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
              />
              <input
                type="text"
                value={managementPlan}
                onChange={(e) => {
                  setManagementPlan(e.target.value);
                  setDirty(true);
                }}
                placeholder="Treatment / Management plan (optional)"
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
              />
              <label className="flex cursor-pointer items-center gap-2.5 font-inter text-[13px]">
                <input
                  type="checkbox"
                  checked={vetConfirmed}
                  onChange={(e) => {
                    setVetConfirmed(e.target.checked);
                    setDirty(true);
                  }}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
                <span>Confirmed by veterinarian</span>
              </label>
            </div>
          ) : null}

          {/* Injuries & Rehabilitation (`v6 p. 15`) */}
          {category === "injury_rehab" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSubType("injury");
                    setDirty(true);
                  }}
                  className={`min-h-[40px] rounded-[10px] border font-inter text-[13px] font-medium ${
                    subType !== "rehab"
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  Injury Record
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubType("rehab");
                    setDirty(true);
                  }}
                  className={`min-h-[40px] rounded-[10px] border font-inter text-[13px] font-medium ${
                    subType === "rehab"
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  Rehabilitation Session
                </button>
              </div>

              {subType === "rehab" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                      Linked Injury (Optional)
                    </label>
                    <select
                      value={linkedInjuryId}
                      onChange={(e) => {
                        setLinkedInjuryId(e.target.value);
                        setDirty(true);
                      }}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                    >
                      <option value="">None</option>
                      {injuries.map((inj) => (
                        <option key={inj.id} value={inj.id}>
                          {inj.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                      Duration (minutes)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={durationMinutes}
                      onChange={(e) => {
                        setDurationMinutes(e.target.value);
                        setDirty(true);
                      }}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                    />
                  </div>
                  <input
                    type="text"
                    value={practitionerClinic}
                    onChange={(e) => {
                      setPractitionerClinic(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Practitioner / Clinic"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="date"
                    value={followUpIso.slice(0, 10)}
                    onChange={(e) => {
                      setFollowUpIso(e.target.value);
                      setDirty(true);
                    }}
                    aria-label="Next appointment date"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <input
                    type="text"
                    value={bodyArea}
                    onChange={(e) => {
                      setBodyArea(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Body area"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <select
                    value={severity}
                    onChange={(e) => {
                      setSeverity(e.target.value as HealthSeverity | "");
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  >
                    <option value="">Severity (Optional)</option>
                    <option value="mild">Mild</option>
                    <option value="moderate">Moderate</option>
                    <option value="severe">Severe</option>
                  </select>
                  <select
                    value={injuryStatus}
                    onChange={(e) => {
                      setInjuryStatus(
                        e.target.value as "active" | "recovering" | "resolved",
                      );
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  >
                    <option value="active">Active</option>
                    <option value="recovering">Recovering</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              )}
            </div>
          ) : null}

          {/* Reproductive Health (All 5 Approved Internal Areas; Zero Automatic Fertility Prediction) */}
          {category === "reproductive" ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                  Reproductive Area
                </label>
                <select
                  value={reproArea}
                  onChange={(e) => {
                    setReproArea(e.target.value as ReproductiveArea);
                    setDirty(true);
                  }}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                >
                  <option value="heat_cycle">Heat Cycles</option>
                  <option value="mating_record">Mating Records</option>
                  <option value="pregnancy_record">Pregnancy Records</option>
                  <option value="whelping_record">Whelping Records (Per Litter)</option>
                  <option value="male_reproductive">Male Reproductive Records</option>
                  <option value="spay_neuter">Spaying &amp; Neutering</option>
                </select>
              </div>

              {reproArea === "heat_cycle" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] text-[var(--text-secondary)]">
                      Cycle End Date (Optional)
                    </label>
                    <input
                      type="date"
                      value={heatEndDateIso.slice(0, 10)}
                      onChange={(e) => {
                        setHeatEndDateIso(e.target.value);
                        setDirty(true);
                      }}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] text-[var(--text-secondary)]">
                      Next Expected Season (User-Entered Optional)
                    </label>
                    <input
                      type="date"
                      value={nextExpectedSeasonIso.slice(0, 10)}
                      onChange={(e) => {
                        setNextExpectedSeasonIso(e.target.value);
                        setDirty(true);
                      }}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                    />
                  </div>
                  <input
                    type="text"
                    value={dischargeBleeding}
                    onChange={(e) => {
                      setDischargeBleeding(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Discharge / bleeding observations"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="text"
                    value={standingHeatDates}
                    onChange={(e) => {
                      setStandingHeatDates(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Standing heat dates"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="text"
                    value={behaviours}
                    onChange={(e) => {
                      setBehaviours(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Behaviours (e.g. flagging, nesting, appetite changes)"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px] sm:col-span-2"
                  />
                </div>
              ) : null}

              {reproArea === "mating_record" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <select
                    value={matingType}
                    onChange={(e) => {
                      setMatingType(
                        e.target.value as "natural" | "artificial_insemination",
                      );
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  >
                    <option value="natural">Natural Mating</option>
                    <option value="artificial_insemination">
                      Artificial Insemination (AI)
                    </option>
                  </select>
                  <input
                    type="text"
                    value={partnerNameBreed}
                    onChange={(e) => {
                      setPartnerNameBreed(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Partner dog name / breed"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <select
                    value={linkedHeatCycleId}
                    onChange={(e) => {
                      setLinkedHeatCycleId(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  >
                    <option value="">Linked Heat Cycle (Optional)</option>
                    {heatCycles.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.title} ({h.originalDate.slice(0, 10)})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={additionalMatingDates}
                    onChange={(e) => {
                      setAdditionalMatingDates(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Additional mating dates (comma-separated)"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
              ) : null}

              {reproArea === "pregnancy_record" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <select
                    value={linkedMatingId}
                    onChange={(e) => {
                      setLinkedMatingId(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  >
                    <option value="">Linked Mating Record (Optional)</option>
                    {matings.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} ({m.originalDate.slice(0, 10)})
                      </option>
                    ))}
                  </select>
                  <select
                    value={pregnancyStatus}
                    onChange={(e) => {
                      setPregnancyStatus(
                        e.target.value as
                          | "suspected"
                          | "confirmed"
                          | "completed"
                          | "unsuccessful",
                      );
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  >
                    <option value="suspected">Suspected</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="completed">Completed</option>
                    <option value="unsuccessful">Unsuccessful</option>
                  </select>
                  <input
                    type="date"
                    value={confirmationDateIso.slice(0, 10)}
                    onChange={(e) => {
                      setConfirmationDateIso(e.target.value);
                      setDirty(true);
                    }}
                    aria-label="Confirmation date"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="date"
                    value={expectedDueDateIso.slice(0, 10)}
                    onChange={(e) => {
                      setExpectedDueDateIso(e.target.value);
                      setDirty(true);
                    }}
                    aria-label="User-entered expected due date"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="text"
                    value={confirmationMethod}
                    onChange={(e) => {
                      setConfirmationMethod(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Confirmation method (e.g. Ultrasound)"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px] sm:col-span-2"
                  />
                </div>
              ) : null}

              {reproArea === "whelping_record" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <select
                    value={linkedPregnancyId}
                    onChange={(e) => {
                      setLinkedPregnancyId(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px] sm:col-span-3"
                  >
                    <option value="">Linked Pregnancy (Optional)</option>
                    {pregnancies.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={totalPuppiesBorn}
                    onChange={(e) => {
                      setTotalPuppiesBorn(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Total puppies born (req)"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="number"
                    min={0}
                    value={maleCount}
                    onChange={(e) => {
                      setMaleCount(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Males (optional)"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="number"
                    min={0}
                    value={femaleCount}
                    onChange={(e) => {
                      setFemaleCount(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Females (optional)"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="number"
                    min={0}
                    value={liveBirths}
                    onChange={(e) => {
                      setLiveBirths(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Live births"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="number"
                    min={0}
                    value={stillbirths}
                    onChange={(e) => {
                      setStillbirths(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Stillbirths"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="text"
                    value={complications}
                    onChange={(e) => {
                      setComplications(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Complications / vet aid"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
              ) : null}

              {reproArea === "male_reproductive" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <input
                    type="text"
                    value={partnerNameBreed}
                    onChange={(e) => {
                      setPartnerNameBreed(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Dam name & breed"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <select
                    value={pregnancyConfirmed}
                    onChange={(e) => {
                      setPregnancyConfirmed(e.target.value as "yes" | "no" | "unknown");
                      setDirty(true);
                    }}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  >
                    <option value="unknown">Pregnancy: Unknown</option>
                    <option value="yes">Pregnancy: Confirmed</option>
                    <option value="no">Pregnancy: Not Confirmed</option>
                  </select>
                  <input
                    type="text"
                    value={fertilityTestResults}
                    onChange={(e) => {
                      setFertilityTestResults(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Semen / fertility test results"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="text"
                    value={litterOutcome}
                    onChange={(e) => {
                      setLitterOutcome(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Litter outcome (optional)"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                </div>
              ) : null}

              {reproArea === "spay_neuter" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <input
                    type="text"
                    value={procedureType}
                    onChange={(e) => {
                      setProcedureType(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Procedure type (Spay / Neuter)"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="text"
                    value={vetPractice}
                    onChange={(e) => {
                      setVetPractice(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Veterinary practice"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
                  />
                  <input
                    type="text"
                    value={recoveryNotes}
                    onChange={(e) => {
                      setRecoveryNotes(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Recovery notes"
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px] sm:col-span-2"
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Notes (shared) */}
          <div className="space-y-1.5">
            <label
              htmlFor="health-notes"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Notes (Optional)
            </label>
            <textarea
              id="health-notes"
              rows={3}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setDirty(true);
              }}
              placeholder="Add clinical details, observations, or reminders..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[14px]"
            />
          </div>

          {/* Link Existing Health Record */}
          {category === "other" && existingRecords.length > 0 ? (
            <div className="space-y-1.5">
              <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                Link Existing Health Record (Optional)
              </label>
              <select
                value={linkedRecordId}
                onChange={(e) => {
                  setLinkedRecordId(e.target.value);
                  setDirty(true);
                }}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
              >
                <option value="">None</option>
                {existingRecords.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {/* Documents / Photos / Videos (Single-copy linking without duplicating) */}
          <div className="space-y-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
              Documents &amp; Attachments ({mediaIds.length} linked)
            </p>
            <div className="flex flex-wrap gap-2.5">
              <label className="inline-flex min-h-[40px] cursor-pointer items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium hover:border-[var(--accent-moss)]">
                <span>Upload File / Document</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*,.pdf,.doc,.docx,.txt"
                  onChange={handleFileAttach}
                  className="sr-only"
                />
              </label>
              <Button
                variant="secondary"
                className="min-h-[40px]"
                onClick={() => setDocLibraryOpen(true)}
              >
                Link Existing File
              </Button>
            </div>
          </div>

          {/* Optional Reminder Toggle */}
          <div className="space-y-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
                Create / Sync Health Reminder
              </span>
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => {
                  setReminderEnabled(e.target.checked);
                  setDirty(true);
                }}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>

            {reminderEnabled ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  aria-label="Repeat frequency"
                  value={reminderRepeat}
                  onChange={(e) => {
                    setReminderRepeat(e.target.value as ReminderRepeatRule);
                    setDirty(true);
                  }}
                  className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[13px]"
                >
                  <option value="none">Repeat: None</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="custom">Custom</option>
                </select>
                <select
                  aria-label="Notification timing"
                  value={reminderTiming}
                  onChange={(e) => {
                    setReminderTiming(e.target.value as NotificationTimingOption);
                    setDirty(true);
                  }}
                  className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[13px]"
                >
                  <option value="at_time">At scheduled time</option>
                  <option value="1_hour_before">1 hour before</option>
                  <option value="1_day_before">1 day before</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
            ) : null}
          </div>
        </Card>

        {error ? (
          <p className="font-inter text-[13px] text-[var(--danger-text)]">{error}</p>
        ) : null}

        <Button
          type="submit"
          variant="primary"
          actionIcon="action.save"
          fullWidth
          disabled={saving}
        >
          {saving
            ? "Saving…"
            : existingRecord
              ? "Save Changes"
              : "Save Record"}
        </Button>
      </form>

      {/* Link Existing Dog Document / Photo Sheet */}
      <ResponsiveModalOrSheet
        open={docLibraryOpen}
        onClose={() => setDocLibraryOpen(false)}
        title="Link Existing File"
      >
        <div className="space-y-3">
          {dogMedia.length === 0 ? (
            <p className="font-inter text-[13px] text-[var(--text-muted)]">
              No uploaded files for this dog yet.
            </p>
          ) : (
            <div className="max-h-[48vh] space-y-2 overflow-y-auto">
              {dogMedia.map((m) => {
                const checked = mediaIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setMediaIds((prev) =>
                        checked ? prev.filter((id) => id !== m.id) : [...prev, m.id],
                      );
                      setDirty(true);
                    }}
                    className={`flex min-h-[46px] w-full items-center justify-between gap-3 rounded-[12px] border px-4 text-left ${
                      checked
                        ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <span className="truncate font-inter text-[13px] font-medium">
                      {m.title || m.fileName}
                    </span>
                    {checked ? (
                      <UlvenikIcon
                        action="action.completed"
                        size={17}
                        className="text-[var(--accent-mint)]"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
          <Button variant="primary" fullWidth onClick={() => setDocLibraryOpen(false)}>
            Done
          </Button>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title="Unsaved Changes"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Discard your unsaved changes to this health record?
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDiscardOpen(false)}>
              Keep Editing
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                router.push(
                  (existingRecord
                    ? `/dogs/${dogId}/health/records/${existingRecord.id}`
                    : `/dogs/${dogId}/health/records?category=${category}`) as Route,
                )
              }
            >
              Discard Changes
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
