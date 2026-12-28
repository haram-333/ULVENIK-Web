import type {
  HealthCategory,
  HealthRecord,
  HealthReminderRecord,
  ReproductiveArea,
  WeightUnit,
} from "@/core/db/schema";
import { filterByOriginalDateRange, type AnalyticsDateRange } from "./counting";
import { convertWeight } from "./units";

export interface HealthCategoryMeta {
  readonly category: HealthCategory;
  readonly label: string;
  readonly emptyTitle: string;
  readonly emptyDescription: string;
  readonly addLabel: string;
}

/**
 * Approved 12 Canonical Health Categories in exact 6-row x 2-column order
 * (`Health Frontend Review v6 pp. 3, 10, 24`).
 */
export const CANONICAL_HEALTH_CATEGORIES: readonly HealthCategoryMeta[] = [
  {
    category: "weight",
    label: "Weight",
    emptyTitle: "No Weight Records Yet",
    emptyDescription: "Add your dog's first weight to begin tracking changes over time.",
    addLabel: "Add Weight Record",
  },
  {
    category: "body_condition",
    label: "Body Condition",
    emptyTitle: "No Body Condition Records Yet",
    emptyDescription: "Record manual 1–9 body condition scores to track condition over time.",
    addLabel: "Add Body Condition Record",
  },
  {
    category: "medication",
    label: "Medications",
    emptyTitle: "No Medications Recorded Yet",
    emptyDescription: "Track active courses, prescribed details, and dose history.",
    addLabel: "Add Medication",
  },
  {
    category: "supplement",
    label: "Supplements",
    emptyTitle: "No Supplements Recorded Yet",
    emptyDescription: "Record daily or periodic supplements and brand preferences.",
    addLabel: "Add Supplement",
  },
  {
    category: "vaccination",
    label: "Vaccinations",
    emptyTitle: "No Vaccinations or Titre Tests Yet",
    emptyDescription: "Track vaccination records, upcoming boosters, and lab titre results.",
    addLabel: "Add Vaccination",
  },
  {
    category: "parasite_prevention",
    label: "Parasite Prevention",
    emptyTitle: "No Parasite Prevention Records Yet",
    emptyDescription: "Record flea, tick, and worming treatments with optional due reminders.",
    addLabel: "Add Treatment",
  },
  {
    category: "vet_visit",
    label: "Vet Visits",
    emptyTitle: "No Vet Visits Recorded Yet",
    emptyDescription: "Log upcoming appointments and past veterinary findings.",
    addLabel: "Add Vet Visit",
  },
  {
    category: "allergy_condition",
    label: "Allergies & Medical Conditions",
    emptyTitle: "No Allergies or Conditions Yet",
    emptyDescription: "Track food/environmental sensitivities and ongoing medical conditions.",
    addLabel: "Add Allergy or Condition",
  },
  {
    category: "injury_rehab",
    label: "Injuries & Rehabilitation",
    emptyTitle: "No Injuries or Rehab Records Yet",
    emptyDescription: "Record injuries and link rehabilitation sessions without duplicating S&C.",
    addLabel: "Add Injury or Rehab Record",
  },
  {
    category: "reproductive",
    label: "Reproductive Health",
    emptyTitle: "No Reproductive Records Yet",
    emptyDescription: "Log heat cycles, matings, pregnancies, whelping, or procedures.",
    addLabel: "Add Reproductive Record",
  },
  {
    category: "document",
    label: "Documents",
    emptyTitle: "No Health Documents Yet",
    emptyDescription: "Upload lab reports, certificates, or vet documents to link across records.",
    addLabel: "Upload Document",
  },
  {
    category: "other",
    label: "Other Records",
    emptyTitle: "No Other Records Yet",
    emptyDescription: "Create custom dated health records for anything outside standard categories.",
    addLabel: "Add Other Record",
  },
];

export const HEALTH_CATEGORY_MAP = Object.fromEntries(
  CANONICAL_HEALTH_CATEGORIES.map((c) => [c.category, c]),
) as Record<HealthCategory, HealthCategoryMeta>;

export const BCS_SCORE_GUIDE: ReadonlyArray<{
  readonly score: number;
  readonly band: "Under Ideal" | "Ideal" | "Over Ideal";
  readonly summary: string;
}> = [
  { score: 1, band: "Under Ideal", summary: "Emaciated — ribs, spine and pelvic bones prominently visible; no discernible fat." },
  { score: 2, band: "Under Ideal", summary: "Very thin — bony prominences easily seen with minimal muscle mass." },
  { score: 3, band: "Under Ideal", summary: "Thin — ribs easily palpated and faintly visible with pronounced waist." },
  { score: 4, band: "Ideal", summary: "Ideal (Lean) — ribs easily felt under minimal fat; clear waist from above." },
  { score: 5, band: "Ideal", summary: "Ideal — ribs palpated without excess fat; smooth waist and abdominal tuck." },
  { score: 6, band: "Over Ideal", summary: "Slightly overweight — ribs felt under moderate fat cover; waist discernible." },
  { score: 7, band: "Over Ideal", summary: "Overweight — ribs difficult to feel; noticeable fat deposits over spine and tail." },
  { score: 8, band: "Over Ideal", summary: "Obese — ribs cannot be felt under heavy fat layer; absent waist." },
  { score: 9, band: "Over Ideal", summary: "Severely obese — massive fat deposits over thorax, spine, neck and limbs." },
];

export const REPRODUCTIVE_AREA_GROUPS: ReadonlyArray<{
  readonly id: "heat_cycle" | "mating_record" | "pregnancy_whelping" | "male_reproductive" | "spay_neuter";
  readonly label: string;
  readonly areas: readonly ReproductiveArea[];
}> = [
  { id: "heat_cycle", label: "Heat Cycles", areas: ["heat_cycle"] },
  { id: "mating_record", label: "Mating Records", areas: ["mating_record"] },
  {
    id: "pregnancy_whelping",
    label: "Pregnancy & Whelping",
    areas: ["pregnancy_record", "whelping_record"],
  },
  { id: "male_reproductive", label: "Male Reproductive", areas: ["male_reproductive"] },
  { id: "spay_neuter", label: "Spaying & Neutering", areas: ["spay_neuter"] },
];

export interface UpcomingHealthEventItem {
  readonly id: string;
  readonly kind: "vet_appointment" | "reminder";
  readonly title: string;
  readonly subtitle: string;
  readonly dueAtIso: string;
  readonly hrefRecordId?: string | null;
  readonly reminderId?: string | null;
}

export interface WeightTrendPoint {
  readonly recordId: string;
  readonly originalDate: string;
  readonly recordedValue: number;
  readonly recordedUnit: WeightUnit;
  readonly displayValue: number;
  readonly displayUnit: WeightUnit;
  readonly title: string;
}

export interface DogHealthOverviewBundle {
  readonly totalActiveRecords: number;
  readonly pendingRemindersCount: number;
  readonly currentWeightDisplay: string | null;
  readonly weightDeltaDisplay: string | null;
  readonly latestBcsScore: number | null;
  readonly weightPreviewPoints: readonly WeightTrendPoint[];
  readonly upcomingHealthEvents: readonly UpcomingHealthEventItem[]; // Max 3 soonest, deduplicated
}

/**
 * Pure selector for Dog > Health Tab Overview (`Health Frontend Review v6 pp. 1, 7-9, 20, 22, 23`).
 * Strictly enforces:
 * - Zero fake weights, BCS, or upcoming appointments.
 * - Zero duplicate entries when an appointment already has a linked reminder.
 * - Maximum of 3 upcoming events sorted soonest first.
 */
export function computeDogHealthOverview(params: {
  readonly dogId: string;
  readonly healthRecords: readonly HealthRecord[];
  readonly healthReminders: readonly HealthReminderRecord[];
  readonly preferredWeightUnit: WeightUnit;
  readonly now?: Date;
}): DogHealthOverviewBundle {
  const now = params.now ?? new Date();
  const nowMs = now.getTime();

  const activeRecords = params.healthRecords.filter(
    (r) => r.dogId === params.dogId && !r.isDeleted && !r.isArchived,
  );
  const activeReminders = params.healthReminders.filter(
    (r) => r.dogId === params.dogId && !r.isDeleted && !r.isArchived,
  );

  // Weight sorting newest first by originalDate
  const weightRecords = activeRecords
    .filter(
      (r) =>
        r.category === "weight" &&
        typeof r.numericValue === "number" &&
        r.numericValue > 0,
    )
    .sort((a, b) => b.originalDate.localeCompare(a.originalDate));

  let currentWeightDisplay: string | null = null;
  let weightDeltaDisplay: string | null = null;

  if (weightRecords.length > 0) {
    const latest = weightRecords[0];
    const latestUnit: WeightUnit = latest.unit === "lb" ? "lb" : "kg";
    const latestInPref = convertWeight(
      latest.numericValue!,
      latestUnit,
      params.preferredWeightUnit,
    );
    currentWeightDisplay = `${Number(latestInPref.toFixed(1))} ${params.preferredWeightUnit}`;

    if (weightRecords.length > 1) {
      const prev = weightRecords[1];
      const prevUnit: WeightUnit = prev.unit === "lb" ? "lb" : "kg";
      const prevInPref = convertWeight(
        prev.numericValue!,
        prevUnit,
        params.preferredWeightUnit,
      );
      const diff = Number((latestInPref - prevInPref).toFixed(1));
      const sign = diff > 0 ? "+" : "";
      weightDeltaDisplay = `${sign}${diff} ${params.preferredWeightUnit} since previous`;
    }
  }

  // Body Condition Score (latest manual integer 1-9)
  const bcsRecords = activeRecords
    .filter(
      (r) =>
        r.category === "body_condition" &&
        typeof r.bodyConditionScore === "number" &&
        r.bodyConditionScore >= 1 &&
        r.bodyConditionScore <= 9,
    )
    .sort((a, b) => b.originalDate.localeCompare(a.originalDate));

  const latestBcsScore = bcsRecords[0]?.bodyConditionScore ?? null;

  // Chronological Weight trend points (ascending by originalDate)
  const weightPreviewPoints: WeightTrendPoint[] = [...weightRecords]
    .reverse()
    .map((r) => {
      const recUnit: WeightUnit = r.unit === "lb" ? "lb" : "kg";
      const conv = convertWeight(
        r.numericValue!,
        recUnit,
        params.preferredWeightUnit,
      );
      return {
        recordId: r.id,
        originalDate: r.originalDate,
        recordedValue: r.numericValue!,
        recordedUnit: recUnit,
        displayValue: Number(conv.toFixed(1)),
        displayUnit: params.preferredWeightUnit,
        title: r.title,
      };
    });

  // Combined Upcoming Health (Pending Future Reminders + Upcoming Vet Visits w/o duplicate reminder links)
  const pendingFutureReminders = activeReminders.filter((rem) => {
    if (rem.actionStatus !== "pending") return false;
    const ts = new Date(rem.dueAtIso).getTime();
    return !Number.isNaN(ts) && ts >= nowMs - 86_400_000;
  });

  const linkedReminderRecordIds = new Set(
    pendingFutureReminders
      .map((r) => r.linkedHealthRecordId)
      .filter((id): id is string => Boolean(id)),
  );

  const futureVetAppointments = activeRecords.filter((rec) => {
    if (rec.category !== "vet_visit") return false;
    if (linkedReminderRecordIds.has(rec.id)) return false;
    if (rec.details?.diagnosisFindings?.trim()) return false;
    const ts = new Date(rec.originalDate).getTime();
    return !Number.isNaN(ts) && ts > nowMs;
  });

  const combinedUpcoming: UpcomingHealthEventItem[] = [
    ...pendingFutureReminders.map((rem) => ({
      id: `rem-${rem.id}`,
      kind: (rem.category === "vet_visit" ? "vet_appointment" : "reminder") as
        | "vet_appointment"
        | "reminder",
      title: rem.title,
      subtitle:
        rem.category === "custom"
          ? "Health Reminder"
          : rem.category === "titre_test"
            ? "Titre Test"
            : (HEALTH_CATEGORY_MAP[rem.category]?.label ?? "Health Reminder"),
      dueAtIso: rem.dueAtIso,
      hrefRecordId: rem.linkedHealthRecordId ?? null,
      reminderId: rem.id,
    })),
    ...futureVetAppointments.map((vet) => ({
      id: `vet-${vet.id}`,
      kind: "vet_appointment" as const,
      title: vet.title,
      subtitle: vet.details?.vetPractice?.trim()
        ? `Vet Appointment · ${vet.details.vetPractice.trim()}`
        : "Vet Appointment",
      dueAtIso: vet.originalDate,
      hrefRecordId: vet.id,
      reminderId: null,
    })),
  ].sort((a, b) => a.dueAtIso.localeCompare(b.dueAtIso));

  return {
    totalActiveRecords: activeRecords.length,
    pendingRemindersCount: pendingFutureReminders.length,
    currentWeightDisplay,
    weightDeltaDisplay,
    latestBcsScore,
    weightPreviewPoints,
    upcomingHealthEvents: combinedUpcoming.slice(0, 3),
  };
}

export function extractFilteredWeightSeries(params: {
  readonly dogId: string;
  readonly healthRecords: readonly HealthRecord[];
  readonly preferredWeightUnit: WeightUnit;
  readonly range: AnalyticsDateRange;
  readonly now?: Date;
}): WeightTrendPoint[] {
  const activeWeight = params.healthRecords.filter(
    (r) =>
      r.dogId === params.dogId &&
      !r.isDeleted &&
      !r.isArchived &&
      r.category === "weight" &&
      typeof r.numericValue === "number" &&
      r.numericValue > 0,
  );
  const ranged = filterByOriginalDateRange(
    activeWeight,
    params.range,
    params.now ?? new Date(),
  );
  return [...ranged]
    .sort((a, b) => a.originalDate.localeCompare(b.originalDate))
    .map((r) => {
      const recUnit: WeightUnit = r.unit === "lb" ? "lb" : "kg";
      const val = convertWeight(
        r.numericValue!,
        recUnit,
        params.preferredWeightUnit,
      );
      return {
        recordId: r.id,
        originalDate: r.originalDate,
        recordedValue: r.numericValue!,
        recordedUnit: recUnit,
        displayValue: Number(val.toFixed(1)),
        displayUnit: params.preferredWeightUnit,
        title: r.title,
      };
    });
}

export function extractFilteredBcsSeries(params: {
  readonly dogId: string;
  readonly healthRecords: readonly HealthRecord[];
  readonly range: AnalyticsDateRange;
  readonly now?: Date;
}): ReadonlyArray<{
  readonly recordId: string;
  readonly originalDate: string;
  readonly score: number;
  readonly title: string;
}> {
  const activeBcs = params.healthRecords.filter(
    (r) =>
      r.dogId === params.dogId &&
      !r.isDeleted &&
      !r.isArchived &&
      r.category === "body_condition" &&
      typeof r.bodyConditionScore === "number",
  );
  const ranged = filterByOriginalDateRange(
    activeBcs,
    params.range,
    params.now ?? new Date(),
  );
  return [...ranged]
    .sort((a, b) => a.originalDate.localeCompare(b.originalDate))
    .map((r) => ({
      recordId: r.id,
      originalDate: r.originalDate,
      score: r.bodyConditionScore!,
      title: r.title,
    }));
}
