"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import {
  computeMediaStorageStats,
  filterAndSortDogMedia,
  formatStorageBytes,
  type MediaTabKind,
} from "@/core/domain/media";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { BulkMediaControls, MediaThumbnailTile } from "./MediaGridShared";

export function MediaFavouritesView({ dogId }: { readonly dogId: string }) {
  const [tabKind, setTabKind] = useState<MediaTabKind>("all");
  const [query, setQuery] = useState("");
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const bundle = useLiveQuery(async () => {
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
      db.sessions.where("dogId").equals(dogId).filter((s) => !s.isDeleted).toArray(),
      db.skills.where("dogId").equals(dogId).filter((s) => !s.isDeleted).toArray(),
      db.exercises.where("dogId").equals(dogId).filter((e) => !e.isDeleted).toArray(),
      db.scActivities.where("dogId").equals(dogId).filter((a) => !a.isDeleted).toArray(),
      db.sports.filter((sp) => !sp.isDeleted).toArray(),
      db.healthRecords.where("dogId").equals(dogId).filter((h) => !h.isDeleted).toArray(),
      db.competitions.where("dogId").equals(dogId).filter((c) => !c.isDeleted).toArray(),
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
      personalCollections,
    };
  }, [dogId]);

  const totalFavouritesCount = useMemo(
    () => (bundle?.mediaItems ?? []).filter((m) => m.isFavourite).length,
    [bundle],
  );

  const filtered = useMemo(() => {
    if (!bundle) return { items: [] };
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
      tabKind,
      query,
      favouritesOnly: true,
      sortBy: "newest",
    });
  }, [bundle, dogId, tabKind, query]);

  if (!bundle) {
    return (
      <Container preset="workspace" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">Loading…</p>
      </Container>
    );
  }

  const galleryIdsParam = filtered.items.map((m) => m.id).join(",");
  const selectedItems = filtered.items.filter((m) => selectedIds.includes(m.id));

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/dogs/${dogId}?tab=media` as Route}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Media Library
        </Link>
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
      </div>

      <SectionHeader
        eyebrow={bundle.dog?.name ?? "Dog Profile"}
        title="Favourites"
        subtitle="Quick access to favourited photos, videos, and documents."
      />

      {totalFavouritesCount > 0 ? (
        <>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search favourites…"
            className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px]"
          />

          <div className="flex flex-wrap gap-1.5">
            {(["all", "photo", "video", "document"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTabKind(t)}
                className={`min-h-[36px] rounded-[10px] px-3.5 font-inter text-[13px] font-medium ${
                  tabKind === t
                    ? "bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-section)]"
                }`}
              >
                {t === "all"
                  ? "All"
                  : t === "photo"
                    ? "Photos"
                    : t === "video"
                      ? "Videos"
                      : "Documents"}
              </button>
            ))}
          </div>
        </>
      ) : null}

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

      {totalFavouritesCount === 0 ? (
        <EmptyState
          icon="favourite"
          title="No Favourites Yet"
          description="Tap the heart on any photo, video or document to save it to Favourites."
          action={
            <Link href={`/dogs/${dogId}?tab=media` as Route}>
              <Button>Go to Media Library</Button>
            </Link>
          }
        />
      ) : filtered.items.length === 0 ? (
        <EmptyState
          icon="search"
          title="No Matching Favourites"
          description="Clear your search or switch file type tabs to see saved favourites."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQuery("");
                setTabKind("all");
              }}
            >
              Clear Search & Filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {filtered.items.map((item) => (
            <MediaThumbnailTile
              key={item.id}
              item={item}
              dogId={dogId}
              viewerHref={`/dogs/${dogId}/media/${item.id}${
                galleryIdsParam ? `?list=${encodeURIComponent(galleryIdsParam)}` : ""
              }`}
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
          ))}
        </div>
      )}
    </Container>
  );
}

export function MediaStorageView({ dogId }: { readonly dogId: string }) {
  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, allMedia] = await Promise.all([
      db.dogs.get(dogId),
      db.mediaItems.filter((m) => !m.isDeleted).toArray(),
    ]);
    return { dog, allMedia };
  }, [dogId]);

  if (!bundle) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Calculating media storage…
        </p>
      </Container>
    );
  }

  const dogStats = computeMediaStorageStats(bundle.allMedia, dogId);
  const totalStats = computeMediaStorageStats(bundle.allMedia, null);

  return (
    <Container preset="settings" className="space-y-6">
      <Link
        href={`/dogs/${dogId}?tab=media` as Route}
        className="inline-block font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        ← Back to Media Library
      </Link>

      <SectionHeader
        eyebrow={bundle.dog?.name ?? "Dog Profile"}
        title="Media Storage"
        subtitle="Factual local storage used by stored photos, videos, and documents."
      />

      <Card className="space-y-2">
        <p className="font-inter text-[12px] text-[var(--text-muted)]">
          {bundle.dog?.name ?? "This Dog"} · Total Media Used
        </p>
        <p className="font-barlow text-[36px] font-bold leading-none text-[var(--text-primary)]">
          {formatStorageBytes(dogStats.totalBytes)}
        </p>
        <p className="font-inter text-[13px] text-[var(--text-secondary)]">
          {dogStats.totalCount} stored file{dogStats.totalCount === 1 ? "" : "s"}
        </p>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card padding="sm" className="space-y-1">
          <p className="font-inter text-[12px] text-[var(--text-muted)]">Photos</p>
          <p className="font-barlow text-[24px] font-bold text-[var(--text-primary)]">
            {formatStorageBytes(dogStats.photoBytes)}
          </p>
          <p className="font-inter text-[12px] text-[var(--text-secondary)]">
            {dogStats.photoCount} item{dogStats.photoCount === 1 ? "" : "s"}
          </p>
        </Card>
        <Card padding="sm" className="space-y-1">
          <p className="font-inter text-[12px] text-[var(--text-muted)]">Videos</p>
          <p className="font-barlow text-[24px] font-bold text-[var(--text-primary)]">
            {formatStorageBytes(dogStats.videoBytes)}
          </p>
          <p className="font-inter text-[12px] text-[var(--text-secondary)]">
            {dogStats.videoCount} item{dogStats.videoCount === 1 ? "" : "s"}
          </p>
        </Card>
        <Card padding="sm" className="space-y-1">
          <p className="font-inter text-[12px] text-[var(--text-muted)]">Documents</p>
          <p className="font-barlow text-[24px] font-bold text-[var(--text-primary)]">
            {formatStorageBytes(dogStats.documentBytes)}
          </p>
          <p className="font-inter text-[12px] text-[var(--text-secondary)]">
            {dogStats.documentCount} item{dogStats.documentCount === 1 ? "" : "s"}
          </p>
        </Card>
      </div>

      <Card padding="sm" className="space-y-1">
        <p className="font-inter text-[12px] text-[var(--text-muted)]">
          Across All Dogs
        </p>
        <p className="font-inter text-[14px] font-semibold text-[var(--text-primary)]">
          {formatStorageBytes(totalStats.totalBytes)} ({totalStats.totalCount} total files)
        </p>
      </Card>
    </Container>
  );
}
