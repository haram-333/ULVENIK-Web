"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";
import type { MediaCollectionRecord, MediaItemRecord } from "@/core/db/schema";
import type {
  AutomaticMediaCollection,
  MediaSortOption,
  MediaSourceFilter,
} from "@/core/domain/media";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  addMediaToPersonalCollections,
  createPersonalMediaCollection,
  deleteMediaItemsWithLinks,
  getMediaBlobForItem,
  toggleMediaFavourite,
  useMediaObjectUrl,
} from "@/core/repositories/media-repository";
import { Button } from "@/design-system/components/Button";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

export function MediaThumbnailTile({
  item,
  dogId,
  viewerHref,
  selectMode,
  selected,
  onToggleSelect,
  onLongPressSelect,
}: {
  readonly item: MediaItemRecord;
  readonly dogId: string;
  readonly viewerHref: string;
  readonly selectMode: boolean;
  readonly selected: boolean;
  readonly onToggleSelect: (id: string) => void;
  readonly onLongPressSelect: (id: string) => void;
}) {
  const accountCtx = useActiveAccountContext();
  const objectUrl = useMediaObjectUrl(item.id);
  const timerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);

  const startLongPress = () => {
    longPressedRef.current = false;
    timerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      onLongPressSelect(item.id);
    }, 450);
  };

  const cancelLongPress = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const label = item.title?.trim() || item.fileName;
  const ext = (item.fileName.split(".").pop() || "PDF").toUpperCase().slice(0, 5);

  const innerContent = (
    <div
      className={`group relative aspect-square w-full overflow-hidden rounded-[12px] border bg-[var(--bg-section)] transition-all duration-200 ease-out active:scale-[0.97] ${
        selected
          ? "border-2 border-[var(--accent-mint)]"
          : "border-[var(--border-hairline)] hover:border-[var(--accent-moss)]"
      }`}
    >
      {item.kind === "photo" && objectUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={objectUrl}
          alt={label}
          className="ulv-fade-in h-full w-full object-cover transition-transform duration-250 ease-out group-hover:scale-[1.03]"
        />
      ) : item.kind === "video" ? (
        <div className="relative flex h-full w-full items-center justify-center bg-[#121614]">
          {objectUrl ? (
            <video
              src={objectUrl}
              muted
              preload="metadata"
              playsInline
              className="h-full w-full object-cover opacity-85"
            />
          ) : null}
          <div className="absolute flex h-10 w-10 items-center justify-center rounded-full bg-black/65 text-[#F5F5F5]">
            <UlvenikIcon action="action.play" size={18} />
          </div>
        </div>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[var(--bg-elevated)] p-2 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] font-barlow text-[13px] font-bold tracking-wider text-[var(--accent-mint)]">
            {ext}
          </div>
          <p className="line-clamp-2 w-full px-1 font-inter text-[11px] font-medium text-[var(--text-secondary)]">
            {label}
          </p>
        </div>
      )}

      {/* Top-right Heart / Selection indicator */}
      {selectMode ? (
        <span
          aria-hidden
          className={`absolute end-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border text-[12px] font-bold ${
            selected
              ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-white"
              : "border-white/60 bg-black/55 text-transparent"
          }`}
        >
          ✓
        </span>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void toggleMediaFavourite(
              {
                ownerUserId: accountCtx.ownerUserId,
                deviceId: accountCtx.deviceId,
              },
              item.id,
            );
          }}
          aria-label={item.isFavourite ? "Unfavourite media" : "Favourite media"}
          className={`absolute end-1.5 top-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/45 backdrop-blur-sm transition-colors ${
            item.isFavourite
              ? "text-[var(--accent-primary)]"
              : "text-[#C9C9C9] hover:text-white"
          }`}
        >
          <UlvenikIcon
            action={item.isFavourite ? "state.favouriteFilled" : "state.favourite"}
            size={15}
          />
        </button>
      )}
    </div>
  );

  if (selectMode) {
    return (
      <button
        type="button"
        onClick={() => onToggleSelect(item.id)}
        aria-pressed={selected}
        aria-label={`Select ${label}`}
        className="w-full text-left"
      >
        {innerContent}
      </button>
    );
  }

  return (
    <Link
      href={(viewerHref || `/dogs/${dogId}/media/${item.id}`) as Route}
      onPointerDown={startLongPress}
      onPointerUp={cancelLongPress}
      onPointerLeave={cancelLongPress}
      onClick={(e) => {
        if (longPressedRef.current) {
          e.preventDefault();
          longPressedRef.current = false;
        }
      }}
      className="block w-full"
    >
      {innerContent}
    </Link>
  );
}

export function MediaFilterModal({
  open,
  onClose,
  dateStartYmd,
  dateEndYmd,
  sourceFilter,
  sortBy,
  collectionIdFilter,
  favouritesOnly,
  personalCollections,
  autoCollections,
  onApply,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly dateStartYmd: string;
  readonly dateEndYmd: string;
  readonly sourceFilter: MediaSourceFilter;
  readonly sortBy: MediaSortOption;
  readonly collectionIdFilter: string;
  readonly favouritesOnly: boolean;
  readonly personalCollections: readonly MediaCollectionRecord[];
  readonly autoCollections: readonly AutomaticMediaCollection[];
  readonly onApply: (next: {
    readonly dateStartYmd: string;
    readonly dateEndYmd: string;
    readonly sourceFilter: MediaSourceFilter;
    readonly sortBy: MediaSortOption;
    readonly collectionIdFilter: string;
    readonly favouritesOnly: boolean;
  }) => void;
}) {
  const accountCtx = useActiveAccountContext();
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const [draftStart, setDraftStart] = useState(dateStartYmd);
  const [draftEnd, setDraftEnd] = useState(dateEndYmd);
  const [draftSource, setDraftSource] = useState<MediaSourceFilter>(sourceFilter);
  const [draftSort, setDraftSort] = useState<MediaSortOption>(sortBy);
  const [draftCol, setDraftCol] = useState(collectionIdFilter);
  const [draftFav, setDraftFav] = useState(favouritesOnly);

  return (
    <ResponsiveModalOrSheet open={open} onClose={onClose} title="Filter Media">
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block font-inter text-[12px] text-[var(--text-muted)]">
              Start Date
            </label>
            <input
              type="date"
              value={draftStart}
              onChange={(e) => setDraftStart(e.target.value)}
              className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
            />
          </div>
          <div className="space-y-1">
            <label className="block font-inter text-[12px] text-[var(--text-muted)]">
              End Date
            </label>
            <input
              type="date"
              value={draftEnd}
              onChange={(e) => setDraftEnd(e.target.value)}
              className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block font-inter text-[12px] text-[var(--text-muted)]">
            Source
          </label>
          <select
            value={draftSource}
            onChange={(e) => setDraftSource(e.target.value as MediaSourceFilter)}
            className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
          >
            <option value="all">All Sources</option>
            <option value="training">Training</option>
            <option value="sc">S&amp;C</option>
            <option value="health">Health</option>
            {sportEnabled ? <option value="sport">Sport</option> : null}
            <option value="direct">Direct Upload</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className="block font-inter text-[12px] text-[var(--text-muted)]">
            Sort by
          </label>
          <select
            value={draftSort}
            onChange={(e) => setDraftSort(e.target.value as MediaSortOption)}
            className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="recently_added">Recently Added</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className="block font-inter text-[12px] text-[var(--text-muted)]">
            Collection
          </label>
          <select
            value={draftCol}
            onChange={(e) => setDraftCol(e.target.value)}
            className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
          >
            <option value="all">All Collections</option>
            {personalCollections.map((c) => (
              <option key={c.id} value={c.id}>
                Personal · {c.name}
              </option>
            ))}
            {autoCollections.map((c) => (
              <option key={c.id} value={c.id}>
                Auto · {c.name} ({c.count})
              </option>
            ))}
          </select>
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3">
          <span className="font-inter text-[14px] text-[var(--text-primary)]">
            Favourites only
          </span>
          <input
            type="checkbox"
            checked={draftFav}
            onChange={(e) => setDraftFav(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent-primary)]"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setDraftStart("");
              setDraftEnd("");
              setDraftSource("all");
              setDraftSort("newest");
              setDraftCol("all");
              setDraftFav(false);
            }}
          >
            Clear
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                onApply({
                  dateStartYmd: draftStart,
                  dateEndYmd: draftEnd,
                  sourceFilter: draftSource,
                  sortBy: draftSort,
                  collectionIdFilter: draftCol,
                  favouritesOnly: draftFav,
                });
                onClose();
              }}
            >
              Apply
            </Button>
          </div>
        </div>
      </div>
    </ResponsiveModalOrSheet>
  );
}

export function BulkMediaControls({
  dogId,
  selectedItems,
  personalCollections,
  onClearSelection,
}: {
  readonly dogId: string;
  readonly selectedItems: readonly MediaItemRecord[];
  readonly personalCollections: readonly MediaCollectionRecord[];
  readonly onClearSelection: () => void;
}) {
  const accountCtx = useActiveAccountContext();
  const [colOpen, setColOpen] = useState(false);
  const [selectedCols, setSelectedCols] = useState<string[]>([]);
  const [newColName, setNewColName] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [working, setWorking] = useState(false);

  if (selectedItems.length === 0) return null;

  const linkedItemCount = selectedItems.filter(
    (m) =>
      m.linkedSessionIds.length > 0 ||
      m.linkedHealthIds.length > 0 ||
      m.linkedCompetitionIds.length > 0,
  ).length;

  const ctx = {
    ownerUserId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
  };

  const handleBulkDownload = async () => {
    for (const item of selectedItems) {
      const blob = await getMediaBlobForItem(item.id);
      if (!blob) continue;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = item.fileName;
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--accent-mint)]/50 bg-[var(--bg-section)] px-4 py-3">
        <p className="font-inter text-[13px] font-semibold text-[var(--text-primary)]">
          {selectedItems.length} selected
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            className="min-h-[36px] px-3 py-1.5 text-[12px]"
            onClick={() => {
              setSelectedCols([]);
              setNewColName("");
              setColOpen(true);
            }}
          >
            Add to Collection
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="min-h-[36px] px-3 py-1.5 text-[12px]"
            onClick={handleBulkDownload}
          >
            Download
          </Button>
          <Button
            type="button"
            variant="danger"
            className="min-h-[36px] px-3 py-1.5 text-[12px]"
            onClick={() => setDeleteOpen(true)}
          >
            Delete
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="min-h-[36px] px-3 py-1.5 text-[12px]"
            onClick={onClearSelection}
          >
            Cancel
          </Button>
        </div>
      </div>

      {/* Add Selected Items to Personal Collections */}
      <ResponsiveModalOrSheet
        open={colOpen}
        onClose={() => setColOpen(false)}
        title="Add to Collection"
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="New personal collection name..."
              className="min-h-[40px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!newColName.trim()}
              onClick={async () => {
                const created = await createPersonalMediaCollection(
                  ctx,
                  dogId,
                  newColName,
                );
                setSelectedCols((prev) => [...prev, created.id]);
                setNewColName("");
              }}
            >
              Create
            </Button>
          </div>

          <div className="max-h-[260px] space-y-2 overflow-y-auto">
            {personalCollections.map((col) => {
              const checked = selectedCols.includes(col.id);
              return (
                <label
                  key={col.id}
                  className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5"
                >
                  <span className="font-inter text-[13px] text-[var(--text-primary)]">
                    {col.name}
                  </span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedCols((prev) =>
                        prev.includes(col.id)
                          ? prev.filter((x) => x !== col.id)
                          : [...prev, col.id],
                      )
                    }
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                  />
                </label>
              );
            })}
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setColOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={selectedCols.length === 0 || working}
              onClick={async () => {
                setWorking(true);
                await addMediaToPersonalCollections(
                  ctx,
                  selectedItems.map((m) => m.id),
                  selectedCols,
                );
                setWorking(false);
                setColOpen(false);
                onClearSelection();
              }}
            >
              Apply ({selectedCols.length})
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      {/* Bulk Delete Warning */}
      <ResponsiveModalOrSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Delete ${selectedItems.length} Media Item${
          selectedItems.length === 1 ? "" : "s"
        }?`}
      >
        <div className="space-y-4">
          <p className="font-inter text-[14px] text-[var(--text-secondary)]">
            {linkedItemCount > 0
              ? `Warning: ${linkedItemCount} of the selected files are attached to existing Training, S&C, Health, or Sport records. Deleting them removes those attachments everywhere.`
              : "These selected files will be permanently removed from your dog's Media Library."}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={working}
              onClick={async () => {
                setWorking(true);
                await deleteMediaItemsWithLinks(
                  ctx,
                  selectedItems.map((m) => m.id),
                );
                setWorking(false);
                setDeleteOpen(false);
                onClearSelection();
              }}
            >
              Delete Media
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </>
  );
}
