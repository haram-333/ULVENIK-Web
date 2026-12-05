import { describe, expect, it } from "vitest";
import { APP_BUILD_INFO, APP_RELEASE_NOTES, OPEN_SOURCE_LICENCES } from "../core/config/app-build";
import type { RegionalPreferences } from "../core/db/schema";
import {
  computeTimezoneOffsetLabel,
  detectMeasurementSystem,
  getLocaleDefaultsForCountry,
  resolveLanguageOption,
} from "../core/domain/regional";
import {
  convertDistance,
  convertTemperature,
  convertWeight,
} from "../core/domain/units";
import { getTranslationsForLanguage } from "../core/i18n/translations";

describe("Phase 9 — Regionalization, Translation, Units & Build Info", () => {
  it("computes DST-aware UTC offsets for Europe/London across winter and summer", () => {
    const winter = computeTimezoneOffsetLabel(
      "Europe/London",
      new Date("2026-01-15T12:00:00Z"),
    );
    const summer = computeTimezoneOffsetLabel(
      "Europe/London",
      new Date("2026-07-15T12:00:00Z"),
    );

    expect(winter).toBe("UTC +00:00");
    expect(summer).toBe("UTC +01:00");
  });

  it("keeps Language independent while providing country locale defaults", () => {
    const uk = getLocaleDefaultsForCountry("GB");
    const us = getLocaleDefaultsForCountry("US");

    expect(uk.dateFormat).toBe("DD/MM/YYYY");
    expect(uk.timeFormat).toBe("24h");
    expect(uk.weekStartsOn).toBe("monday");
    expect(uk.measurementSystem).toBe("metric");

    expect(us.dateFormat).toBe("MM/DD/YYYY");
    expect(us.timeFormat).toBe("12h");
    expect(us.weekStartsOn).toBe("sunday");
    expect(us.measurementSystem).toBe("imperial");
    expect(uk.languageCode).toBeUndefined();
    expect(us.languageCode).toBeUndefined();
  });

  it("detects Metric, Imperial, and mixed Custom unit systems cleanly without mutating stored values", () => {
    const metric: RegionalPreferences = {
      countryCode: "GB",
      languageCode: "en-GB",
      dateFormat: "DD/MM/YYYY",
      timeFormat: "24h",
      timeZoneIana: "Europe/London",
      weightUnit: "kg",
      distanceUnit: "km",
      bodyUnit: "cm",
      shortDistanceUnit: "m",
      volumeUnit: "ml",
      temperatureUnit: "c",
    };
    const imperial: RegionalPreferences = {
      ...metric,
      weightUnit: "lb",
      distanceUnit: "mi",
      bodyUnit: "in",
      shortDistanceUnit: "ft",
      volumeUnit: "fl_oz",
      temperatureUnit: "f",
    };
    const mixed: RegionalPreferences = {
      ...metric,
      weightUnit: "lb",
    };

    expect(detectMeasurementSystem(metric)).toBe("metric");
    expect(detectMeasurementSystem(imperial)).toBe("imperial");
    expect(detectMeasurementSystem(mixed)).toBe("custom");
    expect(convertWeight(28, "kg", "lb")).toBeCloseTo(61.73, 1);
    expect(convertDistance(5, "km", "mi")).toBeCloseTo(3.107, 2);
    expect(convertTemperature(20, "c", "f")).toBe(68);
  });

  it("resolves translations cleanly and marks Arabic as RTL while preserving workspace keys", () => {
    const de = getTranslationsForLanguage("de");
    const ar = getTranslationsForLanguage("ar");
    const arMeta = resolveLanguageOption("ar");

    expect(de.dict.navMore).toBe("Mehr");
    expect(ar.isRtl).toBe(true);
    expect(arMeta.isRtl).toBe(true);
    expect(ar.dict.navHome).not.toBe("Home");
  });

  it("exposes single-source app version consistency across About, What's New & Licences", () => {
    expect(APP_BUILD_INFO.tagline).toBe("Train. Record. Progress.");
    expect(APP_RELEASE_NOTES[0]?.version).toBe(APP_BUILD_INFO.version);
    expect(OPEN_SOURCE_LICENCES.length).toBeGreaterThanOrEqual(4);
    expect(OPEN_SOURCE_LICENCES.some((l) => l.id === "next")).toBe(true);
  });
});
