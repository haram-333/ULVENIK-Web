"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_APPEARANCE,
  TEXT_SCALE_PX,
  type AppearancePreferences,
  type ResolvedTheme,
  type TextDirection,
  type TextSizeScale,
  type ThemePreference,
} from "../tokens/theme";

const STORAGE_KEY = "ulvenik.appearance.v1";

interface ThemeContextValue {
  preferences: AppearancePreferences;
  resolvedTheme: ResolvedTheme;
  direction: TextDirection;
  setTheme: (theme: ThemePreference) => void;
  setTextSize: (textSize: TextSizeScale) => void;
  setReduceMotion: (reduce: boolean) => void;
  setDirection: (dir: TextDirection) => void;
  resetAppearance: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function resolveSystemDark(): boolean {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<AppearancePreferences>(() => {
    if (typeof window === "undefined") return DEFAULT_APPEARANCE;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_APPEARANCE, ...JSON.parse(saved) };
      }
    } catch {
      // Ignore storage read errors in restricted private contexts
    }
    return DEFAULT_APPEARANCE;
  });

  const [systemDark, setSystemDark] = useState<boolean>(true);
  const [direction, setDirection] = useState<TextDirection>("ltr");

  useEffect(() => {
    setSystemDark(resolveSystemDark());
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (ev: MediaQueryListEvent) => setSystemDark(ev.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  const resolvedTheme: ResolvedTheme =
    preferences.theme === "system"
      ? systemDark
        ? "dark"
        : "light"
      : preferences.theme;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("theme-dark", "theme-light");
    root.classList.add(resolvedTheme === "light" ? "theme-light" : "theme-dark");
    root.dataset.theme = resolvedTheme;
    root.dataset.reduceMotion = String(preferences.reduceMotion);
    root.style.fontSize = TEXT_SCALE_PX[preferences.textSize];
    root.dir = direction;

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage quota / privacy mode write errors
    }
  }, [preferences, resolvedTheme, direction]);

  const setTheme = useCallback(
    (theme: ThemePreference) =>
      setPreferences((prev) => ({ ...prev, theme })),
    [],
  );

  const setTextSize = useCallback(
    (textSize: TextSizeScale) =>
      setPreferences((prev) => ({ ...prev, textSize })),
    [],
  );

  const setReduceMotion = useCallback(
    (reduceMotion: boolean) =>
      setPreferences((prev) => ({ ...prev, reduceMotion })),
    [],
  );

  const resetAppearance = useCallback(
    () => setPreferences(DEFAULT_APPEARANCE),
    [],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      preferences,
      resolvedTheme,
      direction,
      setTheme,
      setTextSize,
      setReduceMotion,
      setDirection,
      resetAppearance,
    }),
    [
      preferences,
      resolvedTheme,
      direction,
      setTheme,
      setTextSize,
      setReduceMotion,
      resetAppearance,
    ],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useUlvenikTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useUlvenikTheme must be used inside ThemeProvider");
  }
  return ctx;
}
