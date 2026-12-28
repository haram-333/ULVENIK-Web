import { isBackendAuthenticated, ulvenikApi } from "@/core/api/ulvenik-api";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  EquipmentRecord,
  HelpArticleFeedbackRecord,
  RewardRecord,
  SupportSubmissionKind,
  SupportSubmissionRecord,
  UserCustomCategoryRecord,
} from "@/core/db/schema";
import { APP_BUILD_INFO } from "@/core/config/app-build";
import { generateRecordId } from "@/core/sync/offline-engine";
import {
  commitLocalEntityMutation,
  createBaseFields,
  type WriteMetadataContext,
} from "@/core/sync/sync-engine";
import { validateEmailAddress } from "@/core/domain/auth";

export async function upsertCustomItemCategory(
  ctx: WriteMetadataContext,
  params: {
    readonly id?: string;
    readonly scope: "reward" | "equipment";
    readonly name: string;
  },
): Promise<UserCustomCategoryRecord> {
  const db = getUlvenikDb();
  const cleanName = params.name.trim();
  if (!cleanName) throw new Error("Type name is required.");

  const existingSame = await db.customCategories
    .where("ownerUserId")
    .equals(ctx.ownerUserId)
    .filter(
      (c) =>
        !c.isDeleted &&
        c.scope === params.scope &&
        c.name.trim().toLowerCase() === cleanName.toLowerCase(),
    )
    .first();

  if (existingSame && existingSame.id !== params.id) {
    if (existingSame.isArchived) {
      return commitLocalEntityMutation(
        db.customCategories,
        "custom_category",
        { ...existingSame, isArchived: false, lastModifiedByDeviceId: ctx.deviceId },
        "restore",
        2,
      );
    }
    return existingSame;
  }

  const prev = params.id ? await db.customCategories.get(params.id) : undefined;
  const nowIso = new Date().toISOString();
  const record: UserCustomCategoryRecord = prev
    ? {
        ...prev,
        name: cleanName,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        scope: params.scope,
        name: cleanName,
      };

  return commitLocalEntityMutation(
    db.customCategories,
    "custom_category",
    record,
    prev ? "update" : "create",
    2,
  );
}

export async function archiveCustomItemCategory(
  ctx: WriteMetadataContext,
  categoryId: string,
  archived = true,
): Promise<void> {
  const db = getUlvenikDb();
  const prev = await db.customCategories.get(categoryId);
  if (!prev || prev.isDeleted) return;
  await commitLocalEntityMutation(
    db.customCategories,
    "custom_category",
    {
      ...prev,
      isArchived: archived,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    archived ? "archive" : "restore",
    2,
  );
}

export async function upsertRewardItem(
  ctx: WriteMetadataContext,
  input: {
    readonly id?: string;
    readonly name: string;
    readonly rewardType?: string | null;
    readonly notes?: string | null;
  },
): Promise<RewardRecord> {
  const db = getUlvenikDb();
  const cleanName = input.name.trim();
  if (!cleanName) throw new Error("Reward name is required.");

  const existing = input.id ? await db.rewards.get(input.id) : undefined;
  const nowIso = new Date().toISOString();
  const record: RewardRecord = existing
    ? {
        ...existing,
        name: cleanName,
        rewardType: input.rewardType?.trim() || "",
        notes: input.notes?.trim() || null,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        name: cleanName,
        rewardType: input.rewardType?.trim() || "",
        notes: input.notes?.trim() || null,
      };

  return commitLocalEntityMutation(
    db.rewards,
    "reward",
    record,
    existing ? "update" : "create",
    2,
  );
}

export async function archiveRewardItem(
  ctx: WriteMetadataContext,
  rewardId: string,
  archived = true,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.rewards.get(rewardId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.rewards,
    "reward",
    {
      ...existing,
      isArchived: archived,
      archivedAtIso: archived ? new Date().toISOString() : null,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    archived ? "archive" : "restore",
    2,
  );
}

export async function softDeleteRewardItem(
  ctx: WriteMetadataContext,
  rewardId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.rewards.get(rewardId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.rewards,
    "reward",
    {
      ...existing,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "soft_delete",
    2,
  );
}

export async function upsertEquipmentItem(
  ctx: WriteMetadataContext,
  input: {
    readonly id?: string;
    readonly name: string;
    readonly equipmentType?: string | null;
    readonly notes?: string | null;
  },
): Promise<EquipmentRecord> {
  const db = getUlvenikDb();
  const cleanName = input.name.trim();
  if (!cleanName) throw new Error("Equipment name is required.");

  const existing = input.id ? await db.equipment.get(input.id) : undefined;
  const nowIso = new Date().toISOString();
  const record: EquipmentRecord = existing
    ? {
        ...existing,
        name: cleanName,
        equipmentType: input.equipmentType?.trim() || null,
        notes: input.notes?.trim() || null,
        lastModifiedByDeviceId: ctx.deviceId,
      }
    : {
        ...createBaseFields(ctx, nowIso),
        name: cleanName,
        equipmentType: input.equipmentType?.trim() || null,
        iconKey: "equipment",
        colorHex: "#2F5D50",
        notes: input.notes?.trim() || null,
      };

  return commitLocalEntityMutation(
    db.equipment,
    "equipment",
    record,
    existing ? "update" : "create",
    2,
  );
}

export async function archiveEquipmentItem(
  ctx: WriteMetadataContext,
  equipmentId: string,
  archived = true,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.equipment.get(equipmentId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.equipment,
    "equipment",
    {
      ...existing,
      isArchived: archived,
      archivedAtIso: archived ? new Date().toISOString() : null,
      lastModifiedByDeviceId: ctx.deviceId,
    },
    archived ? "archive" : "restore",
    2,
  );
}

export async function softDeleteEquipmentItem(
  ctx: WriteMetadataContext,
  equipmentId: string,
): Promise<void> {
  const db = getUlvenikDb();
  const existing = await db.equipment.get(equipmentId);
  if (!existing || existing.isDeleted) return;
  await commitLocalEntityMutation(
    db.equipment,
    "equipment",
    {
      ...existing,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      lastModifiedByDeviceId: ctx.deviceId,
    },
    "soft_delete",
    2,
  );
}

/**
 * Inspects real runtime device/browser values cleanly without hardcoded Apple/Android samples
 * and never reads sensitive user records, notes, passwords, or setup keys.
 */
export function collectSafeDeviceDetailsPreview(languageCode: string): string {
  if (typeof window === "undefined") {
    return `App ${APP_BUILD_INFO.version} (${APP_BUILD_INFO.buildNumber})`;
  }
  const viewport = `${window.innerWidth}x${window.innerHeight}`;
  const platform = navigator.platform || "Unknown platform";
  return [
    `App: ${APP_BUILD_INFO.appName} ${APP_BUILD_INFO.version} (${APP_BUILD_INFO.buildNumber})`,
    `Platform: ${platform}`,
    `App Viewport: ${viewport}`,
    `Language: ${languageCode}`,
  ].join(" · ");
}

export async function submitSupportOrFeatureEntry(
  ctx: WriteMetadataContext,
  input: {
    readonly kind: SupportSubmissionKind;
    readonly category: string;
    readonly title: string;
    readonly message: string;
    readonly stepsToReproduce?: string | null;
    readonly replyEmail?: string | null;
    readonly includeDeviceDetails: boolean;
    readonly deviceDetailsSummary?: string | null;
    readonly attachmentNames?: readonly string[];
  },
): Promise<SupportSubmissionRecord> {
  const cleanTitle = input.title.trim();
  const cleanMsg = input.message.trim();
  if (!cleanTitle) throw new Error("Please enter a subject or title.");
  if (!cleanMsg) throw new Error("Please provide a description.");

  if (input.kind === "contact_support") {
    const emailRes = validateEmailAddress(input.replyEmail ?? "");
    if (!emailRes.valid) {
      throw new Error(emailRes.error ?? "Please enter a valid reply email.");
    }
  }

  const db = getUlvenikDb();
  const nowIso = new Date().toISOString();
  const record: SupportSubmissionRecord = {
    ...createBaseFields(ctx, nowIso, generateRecordId()),
    kind: input.kind,
    category: input.category,
    title: cleanTitle,
    message: cleanMsg,
    stepsToReproduce: input.stepsToReproduce?.trim() || null,
    replyEmail: input.replyEmail?.trim() || null,
    includeDeviceDetails: Boolean(input.includeDeviceDetails),
    deviceDetailsSummary: input.includeDeviceDetails
      ? input.deviceDetailsSummary ?? null
      : null,
    attachmentNames: [...(input.attachmentNames ?? [])],
    status: "received",
    submittedAtIso: nowIso,
  };

  const saved = await commitLocalEntityMutation(
    db.supportSubmissions,
    "support_submission",
    record,
    "create",
    2,
  );

  if (isBackendAuthenticated()) {
    try {
      await ulvenikApi.submitSupportTicket({
        category: input.category,
        subject: cleanTitle,
        description: cleanMsg,
        contactEmail: input.replyEmail?.trim() || undefined,
        diagnostics: input.includeDeviceDetails
          ? { summary: input.deviceDetailsSummary ?? "", kind: input.kind }
          : undefined,
      });
    } catch {
      // Outbox retains local submission if offline or server unreachable
    }
  }

  return saved;
}

export async function setHelpArticleHelpfulFeedback(params: {
  readonly articleId: string;
  readonly ownerUserId: string;
  readonly helpful: boolean;
}): Promise<void> {
  const db = getUlvenikDb();
  const item: HelpArticleFeedbackRecord = {
    articleId: params.articleId,
    ownerUserId: params.ownerUserId,
    helpful: params.helpful,
    updatedAtIso: new Date().toISOString(),
  };
  await db.helpFeedback.put(item);
}
