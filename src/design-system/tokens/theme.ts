export type ThemePreference = "system" | "dark" | "light";
export type ResolvedTheme = "dark" | "light";
export type TextSizeScale = "small" | "standard" | "large" | "extraLarge";
export type TextDirection = "ltr" | "rtl";

/**
 * Exact responsive container max-widths defined across the 141 PDF responsive specs
 * and aligned with ULVENIK COMING SOON spacing rhythm (24px mobile / 48px tablet / 64px desktop).
 */
export const ULVENIK_CONTAINERS = {
  auth: "max-w-[640px]", // Log In, Create Account, Forgot Password, Change Email/Password
  settings: "max-w-[920px]", // Edit Profile, Regional Selectors, Export Data, Delete Account, 2FA
  units: "max-w-[1040px]", // Measurement Units (controls + live preview)
  billing: "max-w-[1200px]", // Billing History (master-detail 2-col)
  editorial: "max-w-[960px]", // Privacy Policy, Terms, About
  workspace: "max-w-[1600px]", // Main workspace canvas
  admin: "max-w-[1720px]", // Wide operational admin tables
} as const;

export const TEXT_SCALE_PX: Record<TextSizeScale, string> = {
  small: "14px",
  standard: "16px",
  large: "18px",
  extraLarge: "20px",
};

export interface AppearancePreferences {
  theme: ThemePreference;
  textSize: TextSizeScale;
  reduceMotion: boolean;
  hapticsEnabled: boolean;
}

export const DEFAULT_APPEARANCE: AppearancePreferences = {
  theme: "dark",
  textSize: "standard",
  reduceMotion: false,
  hapticsEnabled: true,
};
