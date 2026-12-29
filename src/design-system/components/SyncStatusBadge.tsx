"use client";

import { useSyncExternalStore } from "react";
import { AnimatedText } from "../motion/MotionPrimitives";

/**
 * Sync status labels defined verbatim in Backend Architecture Part 3 (Page 10):
 * Synced ✓ | Syncing… | Waiting to Sync | Offline | Conflict Requires Attention
 */
export type SyncIndicatorState =
  | "synced"
  | "syncing"
  | "waiting_to_sync"
  | "offline"
  | "conflict_detected";

export interface SyncStatusBadgeProps {
  overrideState?: SyncIndicatorState;
  compactOnMobile?: boolean;
}

function subscribeOnlineStatus(callback: () => void): () => void {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

const getOnlineSnapshot = (): boolean => navigator.onLine;
const getOnlineServerSnapshot = (): boolean => true;

const LABELS: Record<SyncIndicatorState, string> = {
  synced: "Synced ✓",
  syncing: "Syncing…",
  waiting_to_sync: "Waiting to Sync",
  offline: "Offline",
  conflict_detected: "Conflict Requires Attention",
};

export function SyncStatusBadge({
  overrideState,
  compactOnMobile = false,
}: SyncStatusBadgeProps) {
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getOnlineServerSnapshot,
  );

  const state: SyncIndicatorState =
    overrideState ?? (isOnline ? "synced" : "offline");

  const dotClass =
    state === "offline" || state === "conflict_detected"
      ? "bg-[var(--bronze)]"
      : state === "syncing" || state === "waiting_to_sync"
        ? "bg-[var(--accent-primary)] animate-pulse"
        : "bg-[var(--accent-mint)]";

  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={LABELS[state]}
      title={LABELS[state]}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2.5 py-1 font-inter text-[11px] font-medium text-[var(--text-secondary)] transition-all duration-200 sm:px-3 sm:text-[12px]"
    >
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full transition-colors duration-200 ${dotClass}`} />
      <span className={compactOnMobile ? "hidden sm:inline" : ""}>
        <AnimatedText transitionKey={state}>
          {LABELS[state]}
        </AnimatedText>
      </span>
    </span>
  );
}
