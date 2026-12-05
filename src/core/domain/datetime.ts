import type { DateFormatPattern, TimeFormatMode } from "@/core/db/schema";

/**
 * Formats an ISO timestamp using historical-date IANA Time Zone & regional Date/Time pattern.
 */
export function formatRegionalDate(
  isoDate: string,
  pattern: DateFormatPattern,
  timeZoneIana: string,
): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timeZoneIana,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";

  if (pattern === "MM/DD/YYYY") return `${month}/${day}/${year}`;
  if (pattern === "YYYY-MM-DD") return `${year}-${month}-${day}`;
  return `${day}/${month}/${year}`;
}

export function formatRegionalTime(
  isoDate: string,
  mode: TimeFormatMode,
  timeZoneIana: string,
): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timeZoneIana,
    hour: "2-digit",
    minute: "2-digit",
    hour12: mode === "12h",
  }).format(date);
}

/**
 * Resolves exact Timeline section header grouping (Today, Yesterday, or Month Year)
 * respecting user's IANA time zone.
 */
export function getTimelineSectionHeader(
  isoDate: string,
  timeZoneIana: string,
  now = new Date(),
  locale = "en-GB",
): string {
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return "Unknown Date";

  const ymdFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZoneIana,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const targetDay = ymdFmt.format(target);
  const todayDay = ymdFmt.format(now);
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayDay = ymdFmt.format(yesterday);

  if (targetDay === todayDay) return "Today";
  if (targetDay === yesterdayDay) return "Yesterday";

  return new Intl.DateTimeFormat(locale, {
    timeZone: timeZoneIana,
    month: "long",
    year: "numeric",
  }).format(target);
}

/**
 * Formats dog age without forcing "1 Yr" when user explicitly specifies another age or DOB.
 */
export function formatDogAgeLabel(
  dateOfBirthIso?: string | null,
  ageYearsOverride?: number | null,
  now = new Date(),
): string {
  if (typeof ageYearsOverride === "number" && ageYearsOverride >= 0) {
    const rounded = Math.floor(ageYearsOverride);
    return `${rounded} ${rounded === 1 ? "year" : "years"}`;
  }
  if (!dateOfBirthIso) return "Age not set";

  const dob = new Date(dateOfBirthIso);
  if (Number.isNaN(dob.getTime())) return "Age not set";

  let years = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
    years -= 1;
  }

  if (years <= 0) {
    const totalMonths = Math.max(
      1,
      (now.getUTCFullYear() - dob.getUTCFullYear()) * 12 + monthDiff,
    );
    return `${totalMonths} ${totalMonths === 1 ? "month" : "months"}`;
  }

  return `${years} ${years === 1 ? "year" : "years"}`;
}

/**
 * Formats actual recorded seconds into concise duration string without padding zeroes.
 */
export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
}
