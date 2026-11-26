"use client";

import { useEffect, useState } from "react";

export type NetworkBadgeState = "online_synced" | "syncing" | "offline_local";

export interface SyncStatusBadgeProps {
  overrideState?: NetworkBadgeState;
}

/**
 * Live connectivity indicator respecting offline-first local writes vs synced online mode.
 * Pure UI component with zero downward imports into core domain stores.
 */
export function SyncStatusBadge({ overrideState }: SyncStatusBadgeProps) {
  const [status, setStatus] = useState<NetworkBadgeState>("online_synced");

  useEffect(() => {
    const syncInitial = () =>
      setStatus(navigator.onLine ? "online_synced" : "offline_local");
    syncInitial();

    const goOnline = () => setStatus("online_synced");
    const goOffline = () => setStatus("offline_local");

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const effectiveStatus = overrideState ?? status;
  const isOffline = effectiveStatus === "offline_local";
  const isSyncing = effectiveStatus === "syncing";

  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 py-1 font-inter text-[12px] font-medium text-[var(--text-secondary)]"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${
          isOffline
            ? "bg-[var(--bronze)]"
            : isSyncing
              ? "bg-[var(--accent-primary)] animate-pulse"
              : "bg-[var(--accent-mint)]"
        }`}
      />
      <span>
        {isOffline
          ? "Offline Ready"
          : isSyncing
            ? "Syncing…"
            : "Local + Sync Ready"}
      </span>
    </span>
  );
}
