import type { Table } from "dexie";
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
