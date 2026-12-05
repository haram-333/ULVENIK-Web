import type {
  DateFormatPattern,
  MeasurementSystemMode,
  RegionalPreferences,
  TimeFormatMode,
  WeekStartDay,
} from "@/core/db/schema";

export interface CountryOption {
  readonly code: string;
  readonly name: string;
  readonly defaultDateFormat: DateFormatPattern;
  readonly defaultTimeFormat: TimeFormatMode;
  readonly defaultWeekStart: WeekStartDay;
  readonly defaultSystem: "metric" | "imperial";
}

export const SUPPORTED_COUNTRIES: readonly CountryOption[] = [
  { code: "AU", name: "Australia", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "12h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "AT", name: "Austria", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "BE", name: "Belgium", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "BR", name: "Brazil", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "sunday", defaultSystem: "metric" },
  { code: "CA", name: "Canada", defaultDateFormat: "YYYY-MM-DD", defaultTimeFormat: "12h", defaultWeekStart: "sunday", defaultSystem: "metric" },
  { code: "CZ", name: "Czechia", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "DK", name: "Denmark", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "EG", name: "Egypt", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "12h", defaultWeekStart: "sunday", defaultSystem: "metric" },
  { code: "FI", name: "Finland", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "FR", name: "France", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "DE", name: "Germany", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "IN", name: "India", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "12h", defaultWeekStart: "sunday", defaultSystem: "metric" },
  { code: "IE", name: "Ireland", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "IT", name: "Italy", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "JP", name: "Japan", defaultDateFormat: "YYYY-MM-DD", defaultTimeFormat: "24h", defaultWeekStart: "sunday", defaultSystem: "metric" },
  { code: "MX", name: "Mexico", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "12h", defaultWeekStart: "sunday", defaultSystem: "metric" },
  { code: "NL", name: "Netherlands", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "NZ", name: "New Zealand", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "12h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "NO", name: "Norway", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "PK", name: "Pakistan", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "12h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "PL", name: "Poland", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "PT", name: "Portugal", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "SA", name: "Saudi Arabia", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "12h", defaultWeekStart: "sunday", defaultSystem: "metric" },
  { code: "ZA", name: "South Africa", defaultDateFormat: "YYYY-MM-DD", defaultTimeFormat: "24h", defaultWeekStart: "sunday", defaultSystem: "metric" },
  { code: "KR", name: "South Korea", defaultDateFormat: "YYYY-MM-DD", defaultTimeFormat: "12h", defaultWeekStart: "sunday", defaultSystem: "metric" },
  { code: "ES", name: "Spain", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "SE", name: "Sweden", defaultDateFormat: "YYYY-MM-DD", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "CH", name: "Switzerland", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "AE", name: "United Arab Emirates", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "12h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "GB", name: "United Kingdom", defaultDateFormat: "DD/MM/YYYY", defaultTimeFormat: "24h", defaultWeekStart: "monday", defaultSystem: "metric" },
  { code: "US", name: "United States", defaultDateFormat: "MM/DD/YYYY", defaultTimeFormat: "12h", defaultWeekStart: "sunday", defaultSystem: "imperial" },
];

export interface LanguageOption {
  readonly code: string;
  readonly translationKey: "en" | "de" | "es" | "fr" | "sv" | "ar";
  readonly nativeName: string;
  readonly englishName: string;
  readonly isRtl: boolean;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: "en-GB", translationKey: "en", nativeName: "English (UK)", englishName: "English (United Kingdom)", isRtl: false },
  { code: "en-US", translationKey: "en", nativeName: "English (US)", englishName: "English (United States)", isRtl: false },
  { code: "de", translationKey: "de", nativeName: "Deutsch", englishName: "German", isRtl: false },
  { code: "es", translationKey: "es", nativeName: "Español", englishName: "Spanish", isRtl: false },
  { code: "fr", translationKey: "fr", nativeName: "Français", englishName: "French", isRtl: false },
  { code: "sv", translationKey: "sv", nativeName: "Svenska", englishName: "Swedish", isRtl: false },
  { code: "ar", translationKey: "ar", nativeName: "العربية", englishName: "Arabic", isRtl: true },
];

export function resolveLanguageOption(code?: string | null): LanguageOption {
  if (!code) return SUPPORTED_LANGUAGES[0];
  const exact = SUPPORTED_LANGUAGES.find(
    (l) => l.code.toLowerCase() === code.toLowerCase(),
  );
  if (exact) return exact;
  const prefix = code.split("-")[0]?.toLowerCase();
  return (
    SUPPORTED_LANGUAGES.find((l) => l.translationKey === prefix) ??
    SUPPORTED_LANGUAGES[0]
  );
}

const FALLBACK_TIMEZONES = [
  "UTC",
  "Europe/London",
  "Europe/Dublin",
  "Europe/Berlin",
  "Europe/Madrid",
  "Europe/Paris",
  "Europe/Stockholm",
  "Europe/Zurich",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Sao_Paulo",
  "Asia/Dubai",
  "Asia/Karachi",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Australia/Sydney",
  "Pacific/Auckland",
] as const;

export function getSupportedTimeZones(): readonly string[] {
  try {
    const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] })
      .supportedValuesOf;
    if (typeof fn === "function") {
      const list = fn("timeZone");
      if (Array.isArray(list) && list.length > 0) {
        return list;
      }
    }
  } catch {
    // Fallback list below
  }
  return FALLBACK_TIMEZONES;
}

/**
 * Computes DST-accurate UTC offset label for a specific IANA zone AT a reference instant
 * (so Europe/London returns UTC+00:00 in winter and UTC+01:00 in summer automatically).
 */
export function computeTimezoneOffsetLabel(
  timeZoneIana: string,
  referenceDate = new Date(),
): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZoneIana,
      timeZoneName: "shortOffset",
    }).formatToParts(referenceDate);
    const tzPart = parts.find((p) => p.type === "timeZoneName")?.value;
    if (tzPart) {
      if (
        tzPart === "GMT" ||
        tzPart === "UTC" ||
        tzPart === "GMT+0" ||
        tzPart === "GMT-0"
      ) {
        return "UTC +00:00";
      }
      const match = tzPart.match(/^GMT([+-])(\d{1,2})(?::?(\d{2}))?$/);
      if (match) {
        const sign = match[1];
        const hours = match[2].padStart(2, "0");
        const mins = (match[3] ?? "00").padStart(2, "0");
        return `UTC ${sign}${hours}:${mins}`;
      }
      return tzPart.replace("GMT", "UTC ");
    }
  } catch {
    // Fallback safely
  }
  return "UTC";
}

export function detectMeasurementSystem(
  regional: RegionalPreferences,
): MeasurementSystemMode {
  const w = regional.weightUnit;
  const d = regional.distanceUnit;
  const b = regional.bodyUnit ?? "cm";
  const sd = regional.shortDistanceUnit ?? "m";
  const v = regional.volumeUnit ?? "ml";
  const t = regional.temperatureUnit;

  const isMetric =
    w === "kg" && d === "km" && b === "cm" && sd === "m" && v === "ml" && t === "c";
  if (isMetric) return "metric";

  const isImperial =
    w === "lb" && d === "mi" && b === "in" && sd === "ft" && v === "fl_oz" && t === "f";
  if (isImperial) return "imperial";

  return "custom";
}

export function getLocaleDefaultsForCountry(
  countryCode: string,
): Partial<RegionalPreferences> {
  const c =
    SUPPORTED_COUNTRIES.find((item) => item.code === countryCode) ??
    SUPPORTED_COUNTRIES.find((item) => item.code === "GB")!;
  const isImp = c.defaultSystem === "imperial";
  return {
    countryCode: c.code,
    dateFormat: c.defaultDateFormat,
    timeFormat: c.defaultTimeFormat,
    weekStartsOn: c.defaultWeekStart,
    measurementSystem: c.defaultSystem,
    weightUnit: isImp ? "lb" : "kg",
    distanceUnit: isImp ? "mi" : "km",
    temperatureUnit: isImp ? "f" : "c",
    bodyUnit: isImp ? "in" : "cm",
    shortDistanceUnit: isImp ? "ft" : "m",
    volumeUnit: isImp ? "fl_oz" : "ml",
  };
}
