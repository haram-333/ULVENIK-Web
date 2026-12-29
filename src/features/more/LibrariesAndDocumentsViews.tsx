"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { EquipmentRecord, RewardRecord } from "@/core/db/schema";
import { formatRegionalDate } from "@/core/domain/datetime";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveCustomItemCategory,
  archiveEquipmentItem,
  archiveRewardItem,
  softDeleteEquipmentItem,
  softDeleteRewardItem,
  upsertCustomItemCategory,
  upsertEquipmentItem,
  upsertRewardItem,
} from "@/core/repositories/libraries-support-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { useUlvenikTranslations } from "@/features/i18n/useTranslation";

interface UnifiedLibraryItem {
  readonly id: string;
  readonly name: string;
  readonly typeLabel: string | null;
  readonly notes: string | null;
  readonly isArchived: boolean;
}

/**
 * Shared User-Created Rewards & Equipment Manager (`/more/rewards`, `/more/equipment`).
 * - ZERO hardcoded sample items (e.g. Food, Toy, Tug, Scent Pad).
 * - Preserves historical session references safely on Archive or Soft Delete.
 * - Includes custom Type management (`db.customCategories`).
 */
export function CustomLibrariesView({
  scope,
}: {
  readonly scope: "reward" | "equipment";
}) {
  const accountCtx = useActiveAccountContext();
  const { dict } = useUlvenikTranslations();
  const isReward = scope === "reward";
  const singularLabel = isReward ? "Reward" : "Equipment";
  const title = isReward ? dict.rewardsTitle : dict.equipmentTitle;

  const [tab, setTab] = useState<"active" | "archived">("active");
  const [search, setSearch] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [typesModalOpen, setTypesModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<UnifiedLibraryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedLibraryItem | null>(null);

  const [itemName, setItemName] = useState("");
  const [itemType, setItemType] = useState("");
  const [itemNotes, setItemNotes] = useState("");
  const [inlineNewType, setInlineNewType] = useState("");
  const [typeDraftName, setTypeDraftName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const data = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [rawItems, categories, sessions] = await Promise.all([
      isReward
        ? db.rewards.filter((r) => !r.isDeleted).toArray()
        : db.equipment.filter((e) => !e.isDeleted).toArray(),
      db.customCategories
        .filter((c) => !c.isDeleted && !c.isArchived && c.scope === scope)
        .toArray(),
      db.sessions.filter((s) => !s.isDeleted).toArray(),
    ]);

    const usageCounts = new Map<string, number>();
    for (const s of sessions) {
      const ids = isReward ? s.rewardIds : s.equipmentIds;
      for (const id of ids) {
        usageCounts.set(id, (usageCounts.get(id) ?? 0) + 1);
      }
    }

    const items: UnifiedLibraryItem[] = rawItems
      .map((entry) => {
        if (isReward) {
          const r = entry as RewardRecord;
          return {
            id: r.id,
            name: r.name,
            typeLabel: r.rewardType || null,
            notes: r.notes ?? null,
            isArchived: r.isArchived,
          };
        }
        const e = entry as EquipmentRecord;
        return {
          id: e.id,
          name: e.name,
          typeLabel: e.equipmentType ?? null,
          notes: e.notes ?? null,
          isArchived: e.isArchived,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    return { items, categories, usageCounts };
  }, [scope, isReward]);

  const filteredItems = useMemo(() => {
    const list = data?.items ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((item) => {
      if (tab === "active" && item.isArchived) return false;
      if (tab === "archived" && !item.isArchived) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.typeLabel?.toLowerCase().includes(q) ?? false) ||
        (item.notes?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [data?.items, tab, search]);

  const activeCount = (data?.items ?? []).filter((i) => !i.isArchived).length;
  const archivedCount = (data?.items ?? []).filter((i) => i.isArchived).length;
  const categoryOptions = useMemo(() => {
    const names = new Set((data?.categories ?? []).map((c) => c.name));
    if (itemType.trim()) names.add(itemType.trim());
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [data?.categories, itemType]);

  const writeCtx = {
    ownerUserId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setItemName("");
    setItemType("");
    setItemNotes("");
    setInlineNewType("");
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditModal = (item: UnifiedLibraryItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemType(item.typeLabel ?? "");
    setItemNotes(item.notes ?? "");
    setInlineNewType("");
    setFormError(null);
    setEditorOpen(true);
  };

  const handleSaveItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      setFormError(`${singularLabel} name is required.`);
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      if (isReward) {
        await upsertRewardItem(writeCtx, {
          id: editingItem?.id,
          name: itemName,
          rewardType: itemType || null,
          notes: itemNotes || null,
        });
      } else {
        await upsertEquipmentItem(writeCtx, {
          id: editingItem?.id,
          name: itemName,
          equipmentType: itemType || null,
          notes: itemNotes || null,
        });
      }
      setEditorOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save item.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInlineType = async () => {
    if (!inlineNewType.trim()) return;
    const saved = await upsertCustomItemCategory(writeCtx, {
      scope,
      name: inlineNewType,
    });
    setItemType(saved.name);
    setInlineNewType("");
  };

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={APP_ROUTES.more}
            aria-label="Back to More"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] transition-colors hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>
          <div>
            <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-mint)]">
              {dict.groupTools}
            </p>
            <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
              {title}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            className="min-h-[38px] px-4 py-1.5 text-[13px]"
            onClick={() => setTypesModalOpen(true)}
          >
            Manage Types
          </Button>
          <Button
            type="button"
            className="min-h-[38px] px-4 py-1.5 text-[13px]"
            onClick={openCreateModal}
          >
            Add {singularLabel}
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("active")}
            className={`min-h-[38px] rounded-[10px] border px-3.5 font-inter text-[13px] font-medium ${
              tab === "active"
                ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
            }`}
          >
            Active ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setTab("archived")}
            className={`min-h-[38px] rounded-[10px] border px-3.5 font-inter text-[13px] font-medium ${
              tab === "archived"
                ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
            }`}
          >
            Archived ({archivedCount})
          </button>
        </div>

        <input
          type="search"
          aria-label={`Search ${title}`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${title.toLowerCase()}...`}
          className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none sm:w-[260px]"
        />
      </div>

      {/* Items List */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={isReward ? "rewards" : "equipment"}
          title={
            search.trim()
              ? `No matching ${title.toLowerCase()}`
              : tab === "archived"
                ? `No archived ${title.toLowerCase()}`
                : `No ${title.toLowerCase()} created yet`
          }
          description={
            search.trim()
              ? "Try another search keyword or clear the filter."
              : `Create custom ${title.toLowerCase()} items once and reuse them quickly across Training, S&C, and Sport sessions.`
          }
          action={
            tab === "active" && !search.trim() ? (
              <Button
                type="button"
                className="min-h-[38px] px-4 py-1.5 text-[13px]"
                onClick={openCreateModal}
              >
                Add {singularLabel}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const usedCount = data?.usageCounts.get(item.id) ?? 0;
            return (
              <Card
                key={item.id}
                padding="md"
                className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.02em]">
                      {item.name}
                    </p>
                    {item.typeLabel ? (
                      <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 font-inter text-[11px] font-medium text-[var(--accent-mint)]">
                        {item.typeLabel}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                    Used in {usedCount} session{usedCount === 1 ? "" : "s"}
                  </p>
                  {item.notes ? (
                    <p className="mt-1 font-inter text-[12px] text-[var(--text-secondary)]">
                      {item.notes}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    className="min-h-[36px] px-3.5 py-1.5 text-[12px]"
                    variant="secondary"
                    onClick={() => openEditModal(item)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    className="min-h-[36px] px-3.5 py-1.5 text-[12px]"
                    variant="secondary"
                    onClick={() =>
                      isReward
                        ? archiveRewardItem(writeCtx, item.id, !item.isArchived)
                        : archiveEquipmentItem(writeCtx, item.id, !item.isArchived)
                    }
                  >
                    {item.isArchived ? "Restore" : "Archive"}
                  </Button>
                  <Button
                    type="button"
                    className="min-h-[36px] px-3.5 py-1.5 text-[12px]"
                    variant="danger"
                    onClick={() => setDeleteTarget(item)}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Item Modal */}
      <ResponsiveModalOrSheet
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={
          editingItem
            ? `Edit ${singularLabel}`
            : `Add ${singularLabel}`
        }
      >
        <p className="mb-3 font-inter text-[13px] text-[var(--text-secondary)]">
          Available across Training, S&amp;C, and Sport session logs.
        </p>
        <form onSubmit={handleSaveItem} className="space-y-4 pt-1">
          {formError ? (
            <p className="font-inter text-[13px] text-[var(--status-danger)]">
              {formError}
            </p>
          ) : null}

          <div>
            <label
              htmlFor="library-item-name"
              className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Name *
            </label>
            <input
              id="library-item-name"
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder={isReward ? "e.g. Ball" : "e.g. Tracking Harness"}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="library-item-type"
              className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Type (Optional)
            </label>
            <select
              id="library-item-type"
              value={itemType}
              onChange={(e) => setItemType(e.target.value)}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
            >
              <option value="">None</option>
              {categoryOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>

            <div className="flex gap-2">
              <input
                type="text"
                aria-label="New type name"
                value={inlineNewType}
                onChange={(e) => setInlineNewType(e.target.value)}
                placeholder="Create custom type..."
                className="min-h-[40px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none"
              />
              <Button
                type="button"
                variant="secondary"
                className="min-h-[38px] px-3.5 py-1.5 text-[12px]"
                onClick={handleCreateInlineType}
              >
                Add Type
              </Button>
            </div>
          </div>

          <div>
            <label
              htmlFor="library-item-notes"
              className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Notes (Optional)
            </label>
            <textarea
              id="library-item-notes"
              rows={2}
              value={itemNotes}
              onChange={(e) => setItemNotes(e.target.value)}
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditorOpen(false)}
            >
              {dict.cancel}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving..." : `Save ${singularLabel}`}
            </Button>
          </div>
        </form>
      </ResponsiveModalOrSheet>

      {/* Manage Custom Types Modal */}
      <ResponsiveModalOrSheet
        open={typesModalOpen}
        onClose={() => setTypesModalOpen(false)}
        title={`Manage ${singularLabel} Types`}
      >
        <p className="mb-3 font-inter text-[13px] text-[var(--text-secondary)]">
          Create or archive optional grouping labels for your custom items.
        </p>
        <div className="space-y-4 pt-1">
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Type name"
              value={typeDraftName}
              onChange={(e) => setTypeDraftName(e.target.value)}
              placeholder="New type name"
              className="min-h-[42px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px] text-[var(--text-primary)]"
            />
            <Button
              type="button"
              className="min-h-[40px] px-4 py-1.5 text-[13px]"
              onClick={async () => {
                if (!typeDraftName.trim()) return;
                await upsertCustomItemCategory(writeCtx, {
                  scope,
                  name: typeDraftName,
                });
                setTypeDraftName("");
              }}
            >
              Add Type
            </Button>
          </div>

          {(data?.categories ?? []).length === 0 ? (
            <p className="font-inter text-[13px] text-[var(--text-muted)]">
              No custom types yet.
            </p>
          ) : (
            <div className="space-y-2">
              {(data?.categories ?? []).map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 py-2"
                >
                  <span className="font-inter text-[13px] font-medium">
                    {cat.name}
                  </span>
                  <Button
                    type="button"
                    className="min-h-[36px] px-3 py-1 text-[12px]"
                    variant="secondary"
                    onClick={() =>
                      archiveCustomItemCategory(writeCtx, cat.id, true)
                    }
                  >
                    Archive
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </ResponsiveModalOrSheet>

      {/* Delete Confirmation */}
      <ResponsiveModalOrSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.name ?? singularLabel}?`}
      >
        <p className="mb-3 font-inter text-[13px] text-[var(--text-secondary)]">
          {deleteTarget && (data?.usageCounts.get(deleteTarget.id) ?? 0) > 0
            ? `Used in ${data?.usageCounts.get(deleteTarget.id)} historical session(s). Historical session records remain intact, or you can Archive instead to keep it filterable.`
            : "This removes the item from your active picker list."}
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            {dict.cancel}
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              if (!deleteTarget) return;
              if (isReward) {
                await softDeleteRewardItem(writeCtx, deleteTarget.id);
              } else {
                await softDeleteEquipmentItem(writeCtx, deleteTarget.id);
              }
              setDeleteTarget(null);
            }}
          >
            Delete {singularLabel}
          </Button>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}

// ─── Certificates & Documents Hub (`/more/documents`) ─────────────────────────

export function CertificatesDocumentsView() {
  const accountCtx = useActiveAccountContext();
  const { dict } = useUlvenikTranslations();
  const [search, setSearch] = useState("");
  const [selectedDogId, setSelectedDogId] = useState<string>("all");

  const docsData = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [media, dogs] = await Promise.all([
      db.mediaItems
        .filter((m) => !m.isDeleted && !m.isArchived && m.kind === "document")
        .toArray(),
      db.dogs.filter((d) => !d.isDeleted).toArray(),
    ]);
    const dogMap = new Map(dogs.map((d) => [d.id, d]));
    return {
      documents: media.sort((a, b) =>
        b.originalDate.localeCompare(a.originalDate),
      ),
      dogs,
      dogMap,
    };
  }, []);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (docsData?.documents ?? []).filter((doc) => {
      if (selectedDogId !== "all" && doc.dogId !== selectedDogId) return false;
      if (!q) return true;
      const dogName = docsData?.dogMap.get(doc.dogId)?.name ?? "";
      return (
        (doc.title ?? doc.fileName).toLowerCase().includes(q) ||
        dogName.toLowerCase().includes(q) ||
        doc.mimeType.toLowerCase().includes(q)
      );
    });
  }, [docsData, search, selectedDogId]);

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <Link
          href={APP_ROUTES.more}
          aria-label="Back to More"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] transition-colors hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>
        <div>
          <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-mint)]">
            {dict.groupTools}
          </p>
          <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
            {dict.documentsTitle}
          </h1>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Search documents"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search certificates, contracts, or PDFs..."
          className="min-h-[42px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none"
        />
        <select
          aria-label="Filter by dog"
          value={selectedDogId}
          onChange={(e) => setSelectedDogId(e.target.value)}
          className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px] text-[var(--text-primary)]"
        >
          <option value="all">All Dogs</option>
          {(docsData?.dogs ?? []).map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      {filteredDocs.length === 0 ? (
        <EmptyState
          icon="health"
          title="No documents found"
          description="PDFs, vaccination certificates, registration papers, and contracts uploaded inside a dog's Media tab or Health records appear here automatically."
          action={
            <Link href={APP_ROUTES.dogs}>
              <Button className="min-h-[38px] px-4 py-1.5 text-[13px]">
                Open My Dogs
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filteredDocs.map((doc) => {
            const dog = docsData?.dogMap.get(doc.dogId);
            const kbSize = Math.max(1, Math.round((doc.sizeBytes ?? 0) / 1024));
            return (
              <Link
                key={doc.id}
                href={`/dogs/${doc.dogId}/media/${doc.id}` as Route}
                className="block"
              >
                <Card
                  interactive
                  padding="md"
                  className="flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-barlow text-[18px] font-bold uppercase tracking-[0.02em]">
                      {doc.title?.trim() || doc.fileName}
                    </p>
                    <p className="mt-0.5 font-inter text-[12px] text-[var(--text-secondary)]">
                      {dog?.name ?? "Dog Profile"} ·{" "}
                      {formatRegionalDate(
                        doc.originalDate,
                        accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY",
                        accountCtx.account?.regional.timeZoneIana || "UTC",
                      )}{" "}
                      · {kbSize} KB
                    </p>
                  </div>
                  <UlvenikIcon
                    action="action.details"
                    size={16}
                    className="shrink-0 text-[var(--text-muted)]"
                  />
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </Container>
  );
}
