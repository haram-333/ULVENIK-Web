"use client";

import { useRef, useSyncExternalStore } from "react";
import { useSlidingIndicator } from "../motion/MotionPrimitives";
import { useUlvenikTheme } from "../providers/ThemeProvider";
import type { ThemePreference } from "../tokens/theme";

const emptySubscribe = () => () => {};
const getMountedClient = () => true;
const getMountedServer = () => false;

const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
  { value: "system", label: "Auto" },
];

export interface ThemeSwitchPillProps {
  showSystem?: boolean;
  className?: string;
}

/**
 * Accessible live theme selector with sliding active indicator across Welcome,
 * Log In, Create Account, Legal pages, and Appearance settings.
 */
export function ThemeSwitchPill({
  showSystem = false,
  className = "",
}: ThemeSwitchPillProps) {
  const { preferences, setTheme } = useUlvenikTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    getMountedClient,
    getMountedServer,
  );
  const options = showSystem ? THEME_OPTIONS : THEME_OPTIONS.slice(0, 2);
  const groupRef = useRef<HTMLDivElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);

  const activeValue = !mounted
    ? ""
    : !showSystem && preferences.theme === "system"
      ? "dark"
      : preferences.theme;

  useSlidingIndicator(groupRef, indicatorRef, activeValue, [showSystem, mounted]);

  return (
    <div
      ref={groupRef}
      role="group"
      aria-label="Theme"
      className={`relative inline-flex shrink-0 items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] p-0.5 ${className}`}
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        className="ulv-sliding-indicator pointer-events-none absolute inset-y-0.5 start-0 rounded-[8px] bg-[var(--accent-primary)] opacity-0 shadow-xs"
      />
      {options.map((opt) => {
        const active = mounted && activeValue === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            data-sliding-item={opt.value}
            aria-pressed={active}
            onClick={() => setTheme(opt.value)}
            className={`relative z-10 min-h-[34px] cursor-pointer rounded-[8px] px-2.5 py-1 font-inter text-[12px] font-medium transition-colors duration-200 active:scale-[0.95] ${
              active
                ? "text-[var(--text-on-accent)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
