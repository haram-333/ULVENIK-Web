export type ThemePreference = "system" | "dark" | "light";
export type ResolvedTheme = "dark" | "light";
export type TextSizeScale = "small" | "standard" | "large" | "extraLarge";
export type TextDirection = "ltr" | "rtl";

/**
 * Exact responsive container max-widths defined across the 141 PDF responsive specs
 * and aligned with ULVENIK COMING SOON spacing rhythm (24px mobile / 48px tablet / 64px desktop).
 */
export const ULVENIK_CONTAINERS = {
  auth: "max-w-[480px]", // Log In, Create Account, Forgot Password, Change Email/Password
  settings: "max-w-[700px]", // Edit Profile, Regional Selectors, Export Data, Delete Account, 2FA
  units: "max-w-[800px]", // Measurement Units (controls + live preview)
  billing: "max-w-[1000px]", // Billing History (master-detail 2-col)
  editorial: "max-w-3xl", // Privacy Policy, Terms, About (matches ULVENIK COMING SOON app/privacy)
  workspace: "max-w-[1360px]", // Main workspace canvas
  admin: "max-w-[1480px]", // Wide operational admin tables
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
