"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import {
  computeAutomaticMediaCollections,
  filterAndSortDogMedia,
} from "@/core/domain/media";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  createPersonalMediaCollection,
  deletePersonalMediaCollection,
  removeMediaFromPersonalCollection,
} from "@/core/repositories/media-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { BulkMediaControls, MediaThumbnailTile } from "./MediaGridShared";

function useDogMediaBundle(dogId: string) {
  return useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [
      dog,
      mediaItems,
      sessions,
      skills,
      exercises,
      scActivities,
      sports,
      healthRecords,
      competitions,
      personalCollections,
    ] = await Promise.all([
      db.dogs.get(dogId),
      db.mediaItems
        .where("dogId")
        .equals(dogId)
        .filter((m) => !m.isDeleted)
        .toArray(),
      db.sessions
        .where("dogId")
        .equals(dogId)
        .filter((s) => !s.isDeleted)
        .toArray(),
      db.skills
        .where("dogId")
        .equals(dogId)
        .filter((s) => !s.isDeleted)
        .toArray(),
      db.exercises
        .where("dogId")
        .equals(dogId)
        .filter((e) => !e.isDeleted)
        .toArray(),
      db.scActivities
        .where("dogId")
        .equals(dogId)
        .filter((a) => !a.isDeleted)
        .toArray(),
      db.sports.filter((sp) => !sp.isDeleted).toArray(),
      db.healthRecords
        .where("dogId")
        .equals(dogId)
        .filter((h) => !h.isDeleted)
        .toArray(),
      db.competitions
        .where("dogId")
        .equals(dogId)
        .filter((c) => !c.isDeleted)
        .toArray(),
      db.mediaCollections
        .where("dogId")
        .equals(dogId)
        .filter((c) => !c.isDeleted)
        .toArray(),
    ]);
    return {
      dog,
      mediaItems,
      sessions,
      skills,
      exercises,
      scActivities,
      sports,
      healthRecords,
      competitions,
      personalCollections: personalCollections.sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    };
  }, [dogId]);
}

export function MediaCollectionsHubView({ dogId }: { readonly dogId: string }) {
  const accountCtx = useActiveAccountContext();
  const bundle = useDogMediaBundle(dogId);
  const [createOpen, setCreateOpen] = useState(false);
  const [colName, setColName] = useState("");
  const [colDesc, setColDesc] = useState("");
  const [saving, setSaving] = useState(false);

  const autoCollections = useMemo(() => {
    if (!bundle) return [];
    return computeAutomaticMediaCollections({
      dogId,
      mediaItems: bundle.mediaItems,
      sessions: bundle.sessions,
      skills: bundle.skills,
      exercises: bundle.exercises,
      scActivities: bundle.scActivities,
      sports: bundle.sports,
      healthRecords: bundle.healthRecords,
      competitions: bundle.competitions,
    });
  }, [bundle, dogId]);

  if (!bundle) {
    return (
      <Container preset="workspace" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading collections…
        </p>
      </Container>
    );
  }

  const personalWithCounts = bundle.personalCollections.map((col) => ({
    col,
    count: bundle.mediaItems.filter((m) => m.collectionIds.includes(col.id)).length,
  }));

  const hasAny = personalWithCounts.length > 0 || autoCollections.length > 0;

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/dogs/${dogId}?tab=media` as Route}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Media Library
        </Link>
        <Button type="button" actionIcon="action.add" onClick={() => setCreateOpen(true)}>
          New Collection
        </Button>
      </div>

      <SectionHeader
        eyebrow={bundle.dog?.name ?? "Dog Profile"}
        title="Collections"
        subtitle="Organise the same files using Personal collections or automatic collections derived from your dog's linked skills, exercises, activities, and health records."
      />

      {!hasAny ? (
        <EmptyState
          icon="card_view"
          title="No Collections Yet"
          description="Create a personal collection or link photos, videos, and documents to records to populate automatic collections."
          action={
            <Button actionIcon="action.add" onClick={() => setCreateOpen(true)}>
              New Collection
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <section className="space-y-3">
            <h3 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
              Personal Collections ({personalWithCounts.length})
            </h3>
            {personalWithCounts.length === 0 ? (
              <Card padding="sm">
                <p className="font-inter text-[13px] text-[var(--text-muted)]">
                  No personal collections created yet.
                </p>
              </Card>
            ) : (
              <div className="space-y-2">
                {personalWithCounts.map(({ col, count }) => (
                  <Link
                    key={col.id}
                    href={`/dogs/${dogId}/media/collections/${encodeURIComponent(col.id)}` as Route}
                    className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 py-3 transition-colors hover:border-[var(--accent-moss)]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                          {col.name}
                        </p>
                        <span className="rounded-[6px] border border-[var(--accent-moss)]/50 bg-[var(--accent-primary)]/15 px-2 py-0.5 font-inter text-[11px] font-medium text-[var(--accent-mint)]">
                          Personal
                        </span>
                      </div>
                      {col.description ? (
                        <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                          {col.description}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-inter text-[13px] text-[var(--text-secondary)]">
                        {count}
                      </span>
                      <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {autoCollections.length > 0 ? (
            <section className="space-y-3">
              <h3 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                Automatic Collections ({autoCollections.length})
              </h3>
              <div className="space-y-2">
                {autoCollections.map((ac) => (
                  <Link
                    key={ac.id}
                    href={`/dogs/${dogId}/media/collections/${encodeURIComponent(ac.id)}` as Route}
                    className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 py-3 transition-colors hover:border-[var(--accent-moss)]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <p className="truncate font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                        {ac.name}
                      </p>
                      <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 font-inter text-[11px] text-[var(--text-muted)]">
                        Automatic
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-inter text-[13px] text-[var(--text-secondary)]">
                        {ac.count}
                      </span>
                      <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}

      <ResponsiveModalOrSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Personal Collection"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] text-[var(--text-secondary)]">
              Collection Name
            </label>
            <input
              type="text"
              value={colName}
              onChange={(e) => setColName(e.target.value)}
              placeholder="e.g. Trail Highlights"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] text-[var(--text-secondary)]">
              Description (Optional)
            </label>
            <input
              type="text"
              value={colDesc}
              onChange={(e) => setColDesc(e.target.value)}
              placeholder="Optional note"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!colName.trim() || saving}
              onClick={async () => {
                setSaving(true);
                await createPersonalMediaCollection(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  dogId,
                  colName,
                  colDesc,
                );
                setColName("");
                setColDesc("");
                setSaving(false);
                setCreateOpen(false);
              }}
            >
              Create Collection
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}

export function MediaCollectionDetailView({
  dogId,
  collectionId,
}: {
  readonly dogId: string;
  readonly collectionId: string;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const bundle = useDogMediaBundle(dogId);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [deleteCollectionOpen, setDeleteCollectionOpen] = useState(false);

  const decodedId = decodeURIComponent(collectionId);

  const filtered = useMemo(() => {
    if (!bundle) {
      return { items: [], autoCollections: [] };
    }
    return filterAndSortDogMedia({
      dogId,
      mediaItems: bundle.mediaItems,
      sessions: bundle.sessions,
      skills: bundle.skills,
      exercises: bundle.exercises,
      scActivities: bundle.scActivities,
      sports: bundle.sports,
      healthRecords: bundle.healthRecords,
      competitions: bundle.competitions,
      personalCollections: bundle.personalCollections,
      collectionIdFilter: decodedId,
      query,
      sortBy: "newest",
    });
  }, [bundle, dogId, decodedId, query]);

  if (!bundle) {
    return (
      <Container preset="workspace" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">Loading…</p>
      </Container>
    );
  }

  const personal = bundle.personalCollections.find((c) => c.id === decodedId);
  const automatic = filtered.autoCollections.find((c) => c.id === decodedId);

  if (!personal && !automatic) {
    return (
      <Container preset="settings">
        <EmptyState
          icon="card_view"
          title="Collection Unavailable"
          description="This collection may have been deleted or no longer contains linked items."
          action={
            <Link href={`/dogs/${dogId}/media/collections` as Route}>
              <Button>Back to Collections</Button>
            </Link>
          }
        />
      </Container>
    );
  }

  const galleryIdsParam = filtered.items.map((m) => m.id).join(",");
  const selectedItems = filtered.items.filter((m) => selectedIds.includes(m.id));
  const ctx = {
    ownerUserId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
  };

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/dogs/${dogId}/media/collections` as Route}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Collections
        </Link>
        <div className="flex flex-wrap gap-2">
          {filtered.items.length > 0 ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setSelectMode((v) => !v);
                setSelectedIds([]);
              }}
            >
              {selectMode ? "Done" : "Select"}
            </Button>
          ) : null}
          {personal ? (
            <Button
              type="button"
              variant="ghost"
              className="text-[#E06C6C]"
              onClick={() => setDeleteCollectionOpen(true)}
            >
              Delete Collection
            </Button>
          ) : null}
        </div>
      </div>

      <SectionHeader
        eyebrow={personal ? "Personal Collection" : "Automatic Collection"}
        title={personal?.name ?? automatic?.name ?? "Collection"}
        subtitle={`${filtered.items.length} file${filtered.items.length === 1 ? "" : "s"}`}
      />

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search within collection…"
        className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px]"
      />

      {selectMode ? (
        <BulkMediaControls
          dogId={dogId}
          selectedItems={selectedItems}
          personalCollections={bundle.personalCollections}
          onClearSelection={() => {
            setSelectMode(false);
            setSelectedIds([]);
          }}
        />
      ) : null}

      {filtered.items.length === 0 ? (
        <EmptyState
          icon="card_view"
          title="No Matching Media"
          description="No media items currently belong to this collection."
        />
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {filtered.items.map((item) => (
            <div key={item.id} className="space-y-1">
              <MediaThumbnailTile
                item={item}
                dogId={dogId}
                viewerHref={`/dogs/${dogId}/media/${item.id}?${[
                  galleryIdsParam ? `list=${encodeURIComponent(galleryIdsParam)}` : "",
                  personal ? `collectionId=${encodeURIComponent(personal.id)}` : "",
                ]
                  .filter(Boolean)
                  .join("&")}`}
                selectMode={selectMode}
                selected={selectedIds.includes(item.id)}
                onToggleSelect={(id) =>
                  setSelectedIds((prev) =>
                    prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
                  )
                }
                onLongPressSelect={(id) => {
                  setSelectMode(true);
                  setSelectedIds([id]);
                }}
              />
              {personal && !selectMode ? (
                <button
                  type="button"
                  onClick={() => removeMediaFromPersonalCollection(ctx, item.id, personal.id)}
                  className="block w-full text-center font-inter text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Remove from collection
                </button>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {personal ? (
        <ResponsiveModalOrSheet
          open={deleteCollectionOpen}
          onClose={() => setDeleteCollectionOpen(false)}
          title="Delete collection?"
        >
          <div className="space-y-4">
            <p className="font-inter text-[14px] text-[var(--text-secondary)]">
              This will remove the collection, but all files will remain in your Media Library.
            </p>
            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDeleteCollectionOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={async () => {
                  await deletePersonalMediaCollection(ctx, personal.id);
                  setDeleteCollectionOpen(false);
                  router.replace(`/dogs/${dogId}/media/collections` as Route);
                }}
              >
                Delete Collection
              </Button>
            </div>
          </div>
        </ResponsiveModalOrSheet>
      ) : null}
    </Container>
  );
}
