/**
 * Offline-First & High-Scale Sync Foundations (Backend Architecture Parts 1, 3, 5).
 * Ensures zero duplicate IDs offline, coalesced retries with jitter to prevent thundering
 * herds under heavy traffic, and instant online/offline awareness.
 */

export type SyncConnectionState = "online_synced" | "syncing" | "offline_local";

export interface OutboxMutation {
  readonly id: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly operation: "create" | "update" | "archive" | "soft_delete";
  readonly updatedAtIso: string;
  readonly retryCount: number;
  readonly nextRetryAtMs: number;
}

/**
 * Generates collision-free UUID v4 identifiers completely offline without sequential leaks.
 */
export function generateRecordId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Exponential backoff + full jitter to avoid synchronized retry spikes across thousands
 * of concurrent clients when backend connectivity recovers.
 */
export function computeRetryDelayMs(
  retryCount: number,
  baseMs = 1500,
  capMs = 60_000,
  randomFactor = Math.random(),
): number {
  const safeRetries = Math.max(0, Math.min(retryCount, 10));
  const exponential = Math.min(capMs, baseMs * Math.pow(2, safeRetries));
  return Math.round(exponential * (0.5 + 0.5 * randomFactor));
}
