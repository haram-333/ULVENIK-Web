import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import {
  registerAccountLocally,
  signInWithEmailLocally,
} from "@/core/auth/local-auth-service";
import {
  detectBiometricPromptTitle,
  evaluatePasswordRules,
  validateEmailAddress,
} from "@/core/domain/auth";

describe("Phase 2 Authentication & Validation Rules", () => {
  it("validates email formatting and normalizes whitespace/casing", () => {
    expect(validateEmailAddress("")).toMatchObject({ valid: false });
    expect(validateEmailAddress("invalidemail.com")).toMatchObject({ valid: false });
    expect(validateEmailAddress("user@domain")).toMatchObject({ valid: false });
    expect(validateEmailAddress("  Handler@Ulvenik.COM ")).toEqual({
      normalized: "handler@ulvenik.com",
      valid: true,
    });
  });

  it("evaluates all 5 mandatory password rules and 5 strength segments", () => {
    const weak = evaluatePasswordRules("abc");
    expect(weak.isValid).toBe(false);
    expect(weak.minLength).toBe(false);

    const missingSpecial = evaluatePasswordRules("Abcdef12");
    expect(missingSpecial.isValid).toBe(false);
    expect(missingSpecial.hasSpecialChar).toBe(false);
    expect(missingSpecial.passedCount).toBe(4);

    const strong = evaluatePasswordRules("Ulvenik@26");
    expect(strong.isValid).toBe(true);
    expect(strong.level).toBe("strong");
    expect(strong.label).toBe("Strong");

    const excellent = evaluatePasswordRules("UlvenikJourney!2026");
    expect(excellent.isValid).toBe(true);
    expect(excellent.level).toBe("excellent");
    expect(excellent.label).toBe("Excellent");
  });

  it("creates local accounts offline without duplicate emails and verifies sign-in", async () => {
    const reg = await registerAccountLocally({
      fullName: "Sarah Handler",
      email: "sarah@example.com",
      password: "WolfPack!2026",
    });
    expect(reg.ok).toBe(true);

    const dup = await registerAccountLocally({
      fullName: "Sarah Duplicate",
      email: "SARAH@example.com",
      password: "WolfPack!2026",
    });
    expect(dup.ok).toBe(false);

    const badLogin = await signInWithEmailLocally({
      email: "sarah@example.com",
      password: "WrongPassword!1",
    });
    expect(badLogin.ok).toBe(false);

    const goodLogin = await signInWithEmailLocally({
      email: "sarah@example.com",
      password: "WolfPack!2026",
    });
    expect(goodLogin.ok).toBe(true);
  });

  it("provides a clean biometric prompt heading without crashing in Node", () => {
    expect(detectBiometricPromptTitle()).toContain("Enable ");
  });
});
