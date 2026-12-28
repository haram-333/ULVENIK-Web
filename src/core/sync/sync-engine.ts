import type { Table } from "dexie";
import { isBackendAuthenticated, ulvenikApi } from "@/core/api/ulvenik-api";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  BaseEntityRecord,
  FormDraftRecord,
  SyncOutboxRecord,
  SyncPriority,
} from "@/core/db/schema";
import { computeRetryDelayMs, generateRecordId } from "./offline-engine";

export type EntityAction =
  | "create"
  | "update"
  | "archive"
  | "restore"
  | "soft_delete";

export interface WriteMetadataContext {
  readonly ownerUserId: string;
  readonly deviceId: string;
}

/**
 * Builds canonical Backend Part 1 & Part 3 audit/sync fields cleanly offline.
 */
export function createBaseFields(
  ctx: WriteMetadataContext,
  nowIso = new Date().toISOString(),
  id = generateRecordId(),
): BaseEntityRecord {
  return {
    id,
    ownerUserId: ctx.ownerUserId,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdByDeviceId: ctx.deviceId,
    lastModifiedByDeviceId: ctx.deviceId,
    syncStatus: "waiting_to_sync",
    version: 1,
    isArchived: false,
    isDeleted: false,
    deletedAt: null,
  };
}

/**
 * Atomically writes an entity into local IndexedDB AND appends an idempotent sync
 * operation to syncOutbox inside one Dexie transaction (Backend Part 3 Pages 1-2 & 8).
 */
export async function commitLocalEntityMutation<T extends BaseEntityRecord>(
  table: Table<T, string>,
  recordType: string,
  record: T,
  actionType: EntityAction,
  priority: SyncPriority = 1,
): Promise<T> {
  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();

  const bumped: T = {
    ...record,
    updatedAt: nowIso,
    version: actionType === "create" ? record.version : record.version + 1,
    syncStatus: "waiting_to_sync",
  };

  const outboxEntry: SyncOutboxRecord = {
    operationId: generateRecordId(),
    recordId: bumped.id,
    recordType,
    actionType,
    createdAt: nowIso,
    recordVersion: bumped.version,
    syncStatus: "waiting_to_sync",
    retryCount: 0,
    nextRetryAtMs: Date.now(),
    priority,
    payloadJson: JSON.stringify(bumped),
  };

  await db.transaction("rw", table, db.syncOutbox, async () => {
    await table.put(bumped);
    await db.syncOutbox.put(outboxEntry);
  });

  return bumped;
}

/**
 * Schedules next backoff retry on a failed outbox operation while preserving record safety.
 */
export function buildRetryOutboxState(
  item: SyncOutboxRecord,
  nowMs = Date.now(),
): SyncOutboxRecord {
  const nextRetry = item.retryCount + 1;
  return {
    ...item,
    retryCount: nextRetry,
    syncStatus: "retry_pending",
    nextRetryAtMs: nowMs + computeRetryDelayMs(nextRetry),
  };
}

export async function saveFormDraft(draft: Omit<FormDraftRecord, "updatedAt">): Promise<void> {
  const db = getUlvenikDb();
  await db.formDrafts.put({
    ...draft,
    updatedAt: new Date().toISOString(),
  });
}

export async function loadFormDraft(formKey: string): Promise<FormDraftRecord | undefined> {
  const db = getUlvenikDb();
  return db.formDrafts.get(formKey);
}

export async function clearFormDraft(formKey: string): Promise<void> {
  const db = getUlvenikDb();
  await db.formDrafts.delete(formKey);
}

/**
 * Pushes pending IndexedDB outbox mutations to `/sync/push` and pulls latest server state
 * whenever the user is authenticated with the live Render backend.
 */
export async function syncWithBackend(): Promise<{
  pushed: number;
  ok: boolean;
  error?: string;
}> {
  if (!isBackendAuthenticated()) {
    return { pushed: 0, ok: false, error: "Not signed in to cloud sync." };
  }
  const db = getUlvenikDb();
  const pending = await db.syncOutbox
    .where("syncStatus")
    .anyOf("waiting_to_sync", "retry_pending")
    .toArray();

  try {
    let pushed = 0;
    if (pending.length > 0) {
      const operations = pending.map((op) => ({
        operationId: op.operationId,
        entityType: op.recordType,
        recordId: op.recordId,
        actionType: op.actionType.toUpperCase(),
        baseVersion: op.recordVersion,
        payload: op.payloadJson
          ? (JSON.parse(op.payloadJson) as Record<string, unknown>)
          : {},
      }));
      await ulvenikApi.syncPush(operations);
      pushed = pending.length;
      for (const op of pending) {
        await db.syncOutbox.delete(op.operationId);
      }
    }
    await ulvenikApi.syncPull();
    return { pushed, ok: true };
  } catch (err) {
    for (const op of pending) {
      await db.syncOutbox.put(buildRetryOutboxState(op));
    }
    return {
      pushed: 0,
      ok: false,
      error: err instanceof Error ? err.message : "Cloud sync failed.",
    };
  }
}
