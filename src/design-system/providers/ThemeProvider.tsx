"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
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
const DIR_STORAGE_KEY = "ulvenik.dir.v1";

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

const listeners = new Set<() => void>();
let cachedRawPrefs: string | null | undefined;
let cachedParsedPrefs: AppearancePreferences = DEFAULT_APPEARANCE;

function emitChange(): void {
  cachedRawPrefs = undefined;
  listeners.forEach((fn) => fn());
}

function subscribeStorage(callback: () => void): () => void {
  listeners.add(callback);
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === STORAGE_KEY || ev.key === DIR_STORAGE_KEY || ev.key === null) {
      cachedRawPrefs = undefined;
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getAppearanceClientSnapshot(): AppearancePreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRawPrefs) return cachedParsedPrefs;
    cachedRawPrefs = raw;
    if (!raw) {
      cachedParsedPrefs = DEFAULT_APPEARANCE;
      return cachedParsedPrefs;
    }
    cachedParsedPrefs = { ...DEFAULT_APPEARANCE, ...JSON.parse(raw) };
    return cachedParsedPrefs;
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

const getAppearanceServerSnapshot = (): AppearancePreferences => DEFAULT_APPEARANCE;

function getDirClientSnapshot(): TextDirection {
  try {
    return window.localStorage.getItem(DIR_STORAGE_KEY) === "rtl" ? "rtl" : "ltr";
  } catch {
    return "ltr";
  }
}

const getDirServerSnapshot = (): TextDirection => "ltr";

function subscribeSystemDark(callback: () => void): () => void {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

const getSystemDarkSnapshot = (): boolean =>
  window.matchMedia("(prefers-color-scheme: dark)").matches;

const getSystemDarkServerSnapshot = (): boolean => true;

let themeTransitionTimer: number | null = null;

function triggerSmoothThemeFade(): void {
  if (typeof window === "undefined") return;
  const root = document.documentElement;
  if (root.dataset.reduceMotion === "true") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  root.classList.add("ulv-theme-transitioning");
  if (themeTransitionTimer !== null) {
    window.clearTimeout(themeTransitionTimer);
  }
  themeTransitionTimer = window.setTimeout(() => {
    root.classList.remove("ulv-theme-transitioning");
    themeTransitionTimer = null;
  }, 270);
}

function writePreferences(next: AppearancePreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or restricted private context errors
  }
  emitChange();
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const preferences = useSyncExternalStore(
    subscribeStorage,
    getAppearanceClientSnapshot,
    getAppearanceServerSnapshot,
  );
  const direction = useSyncExternalStore(
    subscribeStorage,
    getDirClientSnapshot,
    getDirServerSnapshot,
  );
  const systemDark = useSyncExternalStore(
    subscribeSystemDark,
    getSystemDarkSnapshot,
    getSystemDarkServerSnapshot,
  );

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
  }, [preferences, resolvedTheme, direction]);

  const setTheme = useCallback((theme: ThemePreference) => {
    triggerSmoothThemeFade();
    writePreferences({ ...getAppearanceClientSnapshot(), theme });
  }, []);

  const setTextSize = useCallback((textSize: TextSizeScale) => {
    writePreferences({ ...getAppearanceClientSnapshot(), textSize });
  }, []);

  const setReduceMotion = useCallback((reduceMotion: boolean) => {
    writePreferences({ ...getAppearanceClientSnapshot(), reduceMotion });
  }, []);

  const setDirection = useCallback((dir: TextDirection) => {
    try {
      window.localStorage.setItem(DIR_STORAGE_KEY, dir);
    } catch {
      // Ignore storage write errors
    }
    emitChange();
  }, []);

  const resetAppearance = useCallback(() => {
    triggerSmoothThemeFade();
    writePreferences(DEFAULT_APPEARANCE);
  }, []);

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
      setDirection,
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
