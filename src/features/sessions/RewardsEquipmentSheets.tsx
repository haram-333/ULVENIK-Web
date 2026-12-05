"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useState, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { EquipmentRecord, RewardRecord } from "@/core/db/schema";
import {
  upsertCustomItemCategory,
  upsertEquipmentItem,
  upsertRewardItem,
} from "@/core/repositories/libraries-support-repository";
import type { WriteMetadataContext } from "@/core/sync/sync-engine";
import { Button } from "@/design-system/components/Button";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

/**
 * Shared Optional Session-Wide Rewards & Equipment Multi-Select + Inline Custom Creator
 * (`ULVENIK_More_Frontend_Review` Pages 35-36):
 * - Rewards always use `rewards` icon; Equipment always uses `equipment` cone icon.
 * - Zero hardcoded Food/Toy defaults; supports custom Type creation inline without losing text.
 */
export function MultiItemSelectionSheet({
  open,
  onClose,
  kind,
  items,
  selectedIds,
  onChangeSelectedIds,
  writeCtx,
}: {
  open: boolean;
  onClose: () => void;
  kind: "rewards" | "equipment";
  items: readonly (RewardRecord | EquipmentRecord)[];
  selectedIds: readonly string[];
  onChangeSelectedIds: (nextIds: string[]) => void;
  writeCtx: WriteMetadataContext;
}) {
  const [newName, setNewName] = useState("");
  const [selectedType, setSelectedType] = useState("");
  const [newTypeName, setNewTypeName] = useState("");
  const [addingTypeOpen, setAddingTypeOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [adding, setAdding] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const isRewards = kind === "rewards";
  const scope = isRewards ? "reward" : "equipment";
  const title = isRewards ? "Rewards" : "Equipment";
  const actionIcon = isRewards ? "module.rewards" : "module.equipment";

  const customTypes = useLiveQuery(async () => {
    return getUlvenikDb()
      .customCategories.where("ownerUserId")
      .equals(writeCtx.ownerUserId)
      .filter((c) => !c.isDeleted && !c.isArchived && c.scope === scope)
      .toArray();
  }, [writeCtx.ownerUserId, scope]);

  const toggleId = (id: string) => {
    if (selectedIds.includes(id)) {
      onChangeSelectedIds(selectedIds.filter((x) => x !== id));
    } else {
      onChangeSelectedIds([...selectedIds, id]);
    }
  };

  const handleCreateCustomType = async () => {
    const clean = newTypeName.trim();
    if (!clean) {
      setInlineError("Enter a type name.");
      return;
    }
    setInlineError(null);
    const created = await upsertCustomItemCategory(writeCtx, {
      scope,
      name: clean,
    });
    setSelectedType(created.name);
    setNewTypeName("");
    setAddingTypeOpen(false);
  };

  const handleAddNew = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newName.trim() || adding) return;
    setAdding(true);
    setInlineError(null);
    try {
      const created = isRewards
        ? await upsertRewardItem(writeCtx, {
            name: newName.trim(),
            rewardType: selectedType || "",
            notes: notes.trim() || null,
          })
        : await upsertEquipmentItem(writeCtx, {
            name: newName.trim(),
            equipmentType: selectedType || null,
            notes: notes.trim() || null,
          });
      onChangeSelectedIds([...selectedIds, created.id]);
      setNewName("");
      setSelectedType("");
      setNotes("");
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : "Could not save item.");
    } finally {
      setAdding(false);
    }
  };

  const activeItems = items.filter((i) => !i.isDeleted && !i.isArchived);
  const typeChoices = Array.from(
    new Set((customTypes ?? []).map((t) => t.name)),
  ).sort((a, b) => a.localeCompare(b));

  return (
    <ResponsiveModalOrSheet open={open} onClose={onClose} title={title}>
      <div className="space-y-5">
        <form
          onSubmit={handleAddNew}
          className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5"
        >
          <p className="font-inter text-[12px] text-[var(--text-muted)]">
            {isRewards
              ? "Save rewards to reuse in Training and S&C sessions."
              : "Save equipment to reuse in Training and S&C sessions."}
          </p>

          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={
              isRewards ? "Enter a reward name" : "Enter an equipment name"
            }
            aria-label={isRewards ? "Reward name" : "Equipment name"}
            className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              aria-label="Type (optional)"
              className="min-h-[38px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2.5 font-inter text-[12px] text-[var(--text-primary)]"
            >
              <option value="">Type (optional)</option>
              {typeChoices.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAddingTypeOpen((v) => !v)}
              className="min-h-[38px] px-3 text-[12px]"
            >
              Add type
            </Button>
          </div>

          {addingTypeOpen ? (
            <div className="flex gap-2">
              <input
                type="text"
                value={newTypeName}
                onChange={(e) => setNewTypeName(e.target.value)}
                placeholder="Enter a type name"
                className="min-h-[38px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={handleCreateCustomType}
                className="min-h-[38px] px-3 text-[12px]"
              >
                Add type
              </Button>
            </div>
          ) : null}

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              isRewards
                ? "Add notes about this reward (optional)"
                : "Add notes about this equipment (optional)"
            }
            className="min-h-[38px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[12px]"
          />

          {inlineError ? (
            <p className="font-inter text-[12px] text-[var(--danger-text)]">
              {inlineError}
            </p>
          ) : null}

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              actionIcon="action.add"
              disabled={adding || !newName.trim()}
            >
              {isRewards ? "Save reward" : "Save equipment"}
            </Button>
          </div>
        </form>

        {activeItems.length === 0 ? (
          <p className="py-4 text-center font-inter text-[13px] text-[var(--text-muted)]">
            {isRewards
              ? "No saved rewards yet. Add one above."
              : "No saved equipment yet. Add one above."}
          </p>
        ) : (
          <div className="max-h-[45vh] space-y-2 overflow-y-auto pe-1">
            {activeItems.map((item) => {
              const checked = selectedIds.includes(item.id);
              const subType =
                "rewardType" in item
                  ? item.rewardType
                  : "equipmentType" in item
                    ? item.equipmentType
                    : "";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleId(item.id)}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[12px] border px-4 text-left transition-colors ${
                    checked
                      ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-moss)]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <UlvenikIcon
                      action={actionIcon}
                      size={18}
                      className="shrink-0 text-[var(--accent-mint)]"
                    />
                    <div className="min-w-0">
                      <span className="block truncate font-inter text-[14px] font-medium text-[var(--text-primary)]">
                        {item.name}
                      </span>
                      {subType ? (
                        <span className="block truncate font-inter text-[11px] text-[var(--text-muted)]">
                          {subType}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {checked ? (
                    <UlvenikIcon
                      action="action.completed"
                      size={18}
                      className="shrink-0 text-[var(--accent-mint)]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex justify-end">
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </ResponsiveModalOrSheet>
  );
}
