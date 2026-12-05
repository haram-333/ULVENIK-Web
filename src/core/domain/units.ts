import type {
  DistanceUnit,
  TemperatureUnit,
  WeightUnit,
} from "@/core/db/schema";

const LB_PER_KG = 2.20462262185;
const M_PER_KM = 1000;
const M_PER_MI = 1609.344;

export function convertWeight(
  value: number,
  from: WeightUnit,
  to: WeightUnit,
): number {
  if (from === to) return value;
  return from === "kg" ? value * LB_PER_KG : value / LB_PER_KG;
}

export function formatWeightDisplay(
  recordedValue: number,
  recordedUnit: WeightUnit,
  targetUnit: WeightUnit,
  decimals = 1,
): string {
  const converted = convertWeight(recordedValue, recordedUnit, targetUnit);
  const rounded = Number(converted.toFixed(decimals));
  return `${rounded} ${targetUnit}`;
}

export function convertDistance(
  value: number,
  from: DistanceUnit,
  to: DistanceUnit,
): number {
  if (from === to) return value;
  const meters =
    from === "km" ? value * M_PER_KM : from === "mi" ? value * M_PER_MI : value;

  if (to === "km") return meters / M_PER_KM;
  if (to === "mi") return meters / M_PER_MI;
  return meters;
}

export function formatDistanceDisplay(
  recordedValue: number,
  recordedUnit: DistanceUnit,
  targetUnit: DistanceUnit,
  decimals = 2,
): string {
  const converted = convertDistance(recordedValue, recordedUnit, targetUnit);
  const rounded = Number(converted.toFixed(decimals));
  return `${rounded} ${targetUnit}`;
}

export function convertTemperature(
  value: number,
  from: TemperatureUnit,
  to: TemperatureUnit,
): number {
  if (from === to) return value;
  return from === "c" ? (value * 9) / 5 + 32 : ((value - 32) * 5) / 9;
}

/**
 * Prevents mixing unlike measurement units inside S&C Progress Analytics series.
 * If every sample shares compatible distance/weight units, normalizes to the target unit;
 * if non-convertible custom strings ever appear, keeps only exact unit matches.
 */
export function normalizeSCProgressSeries(
  points: ReadonlyArray<{
    readonly dateIso: string;
    readonly value: number;
    readonly unit?: WeightUnit | DistanceUnit | null;
  }>,
  kind: "weight" | "distance" | "scalar",
  displayUnit?: WeightUnit | DistanceUnit,
): ReadonlyArray<{ readonly dateIso: string; readonly value: number; readonly unitLabel: string }> {
  return points.map((pt) => {
    if (kind === "weight" && pt.unit && displayUnit) {
      return {
        dateIso: pt.dateIso,
        value: Number(
          convertWeight(
            pt.value,
            pt.unit as WeightUnit,
            displayUnit as WeightUnit,
          ).toFixed(2),
        ),
        unitLabel: displayUnit,
      };
    }
    if (kind === "distance" && pt.unit && displayUnit) {
      return {
        dateIso: pt.dateIso,
        value: Number(
          convertDistance(
            pt.value,
            pt.unit as DistanceUnit,
            displayUnit as DistanceUnit,
          ).toFixed(2),
        ),
        unitLabel: displayUnit,
      };
    }
    return {
      dateIso: pt.dateIso,
      value: pt.value,
      unitLabel: pt.unit ?? "",
    };
  });
}
