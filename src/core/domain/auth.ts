/**
 * Authentication Validation, Password Strength & Session Types
 * (Create Account, Log In, Forgot Password, Create New Password PDFs).
 */

export type PasswordStrengthLevel =
  | "very_weak"
  | "weak"
  | "fair"
  | "strong"
  | "excellent";

export interface PasswordValidationReport {
  readonly minLength: boolean;
  readonly hasUppercase: boolean;
  readonly hasLowercase: boolean;
  readonly hasNumber: boolean;
  readonly hasSpecialChar: boolean;
  readonly withinMaxLength: boolean;
  readonly isValid: boolean;
  readonly passedCount: number;
  readonly level: PasswordStrengthLevel;
  readonly label: string;
}

export function validateEmailAddress(raw: string): {
  normalized: string;
  valid: boolean;
  error?: string;
} {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) {
    return { normalized, valid: false, error: "Please enter your email address." };
  }
  if (!normalized.includes("@")) {
    return { normalized, valid: false, error: 'Email address must include "@".' };
  }
  const parts = normalized.split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1] || !parts[1].includes(".")) {
    return { normalized, valid: false, error: "Enter a valid email address." };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(normalized)) {
    return { normalized, valid: false, error: "Enter a valid email address." };
  }
  return { normalized, valid: true };
}

export function evaluatePasswordRules(password: string): PasswordValidationReport {
  const minLength = password.length >= 8;
  const withinMaxLength = password.length <= 128;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecialChar = /[^A-Za-z0-9]/.test(password);

  const checks = [
    minLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasSpecialChar,
  ];
  const passedCount = checks.filter(Boolean).length;
  const isValid = passedCount === 5 && withinMaxLength;

  let level: PasswordStrengthLevel = "very_weak";
  let label = "Very Weak";

  if (password.length >= 12 && isValid) {
    level = "excellent";
    label = "Excellent";
  } else if (isValid) {
    level = "strong";
    label = "Strong";
  } else if (passedCount >= 3) {
    level = "fair";
    label = "Fair";
  } else if (passedCount >= 2 || password.length >= 5) {
    level = "weak";
    label = "Weak";
  }

  return {
    minLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasSpecialChar,
    withinMaxLength,
    isValid,
    passedCount,
    level,
    label,
  };
}

export interface LocalSessionInfo {
  readonly accountId: string;
  readonly displayName: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly biometricEnabled: boolean;
  readonly biometricOffered: boolean;
  readonly onboardingCompleted: boolean;
  readonly signedInAtIso: string;
  readonly provider: "email" | "apple" | "google";
}

export const SESSION_STORAGE_KEY = "ulvenik.session.v1";

export function readLocalSession(): LocalSessionInfo | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalSessionInfo) : null;
  } catch {
    return null;
  }
}

export function writeLocalSession(session: LocalSessionInfo): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage write restriction errors
  }
}

export function clearLocalSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function detectBiometricPromptTitle(): string {
  if (typeof navigator === "undefined") return "Enable Biometric Unlock?";
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad/.test(ua)) return "Enable Face ID?";
  if (/macintosh|mac os/.test(ua)) return "Enable Touch ID?";
  return "Enable Fingerprint?";
}
