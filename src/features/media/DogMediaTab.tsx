"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { DogRecord, MediaItemRecord } from "@/core/db/schema";
import {
  filterAndSortDogMedia,
  type MediaSortOption,
  type MediaSourceFilter,
  type MediaTabKind,
} from "@/core/domain/media";
import { Button } from "@/design-system/components/Button";
import { EmptyState } from "@/design-system/components/EmptyState";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import {
  AnimatedSwap,
  useSlidingIndicator,
} from "@/design-system/motion/MotionPrimitives";
import {
  BulkMediaControls,
  MediaFilterModal,
  MediaThumbnailTile,
} from "./MediaGridShared";

const FILE_TYPE_TABS: readonly { readonly id: MediaTabKind; readonly label: string }[] =
  [
    { id: "all", label: "All" },
    { id: "photo", label: "Photos" },
    { id: "video", label: "Videos" },
    { id: "document", label: "Documents" },
  ];

const EMPTY_BY_TAB: Record<
  MediaTabKind,
  { readonly title: string; readonly description: string }
> = {
  all: {
    title: "No Media Yet",
    description:
      "Add your first photo, video or document to start building your dog's media library.",
  },
  photo: {
    title: "No Photos Yet",
    description: "Photos uploaded directly or attached to records will appear here.",
  },
  video: {
    title: "No Videos Yet",
    description: "Videos uploaded directly or attached to records will appear here.",
  },
  document: {
    title: "No Documents Yet",
    description: "PDFs and documents attached to records will appear here.",
  },
};

export function DogMediaTab({
  dog,
}: {
  readonly dog: DogRecord;
  readonly mediaItems?: readonly MediaItemRecord[];
}) {
  const [tabKind, setTabKind] = useState<MediaTabKind>("all");
  const [query, setQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);

  const [dateStartYmd, setDateStartYmd] = useState("");
  const [dateEndYmd, setDateEndYmd] = useState("");
  const [sourceFilter, setSourceFilter] = useState<MediaSourceFilter>("all");
  const [sortBy, setSortBy] = useState<MediaSortOption>("newest");
  const [collectionIdFilter, setCollectionIdFilter] = useState("all");
  const [favouritesOnly, setFavouritesOnly] = useState(false);

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const mediaTabListRef = useRef<HTMLDivElement | null>(null);
  const mediaTabIndicatorRef = useRef<HTMLSpanElement | null>(null);
  useSlidingIndicator(mediaTabListRef, mediaTabIndicatorRef, tabKind);

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [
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
      db.mediaItems
        .where("dogId")
        .equals(dog.id)
        .filter((m) => !m.isDeleted)
        .toArray(),
      db.sessions
        .where("dogId")
        .equals(dog.id)
        .filter((s) => !s.isDeleted)
        .toArray(),
      db.skills
        .where("dogId")
        .equals(dog.id)
        .filter((s) => !s.isDeleted)
        .toArray(),
      db.exercises
        .where("dogId")
        .equals(dog.id)
        .filter((e) => !e.isDeleted)
        .toArray(),
      db.scActivities
        .where("dogId")
        .equals(dog.id)
        .filter((a) => !a.isDeleted)
        .toArray(),
      db.sports.filter((sp) => !sp.isDeleted).toArray(),
      db.healthRecords
        .where("dogId")
        .equals(dog.id)
        .filter((h) => !h.isDeleted)
        .toArray(),
      db.competitions
        .where("dogId")
        .equals(dog.id)
        .filter((c) => !c.isDeleted)
        .toArray(),
      db.mediaCollections
        .where("dogId")
        .equals(dog.id)
        .filter((c) => !c.isDeleted)
        .toArray(),
    ]);

    return {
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
  }, [dog.id]);

  const filtered = useMemo(() => {
    if (!bundle) {
      return {
        items: [] as readonly MediaItemRecord[],
        autoCollections: [],
        totalUnfilteredCount: 0,
      };
    }
    return filterAndSortDogMedia({
      dogId: dog.id,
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
      sourceFilter,
      dateStartYmd,
      dateEndYmd,
      collectionIdFilter,
      favouritesOnly,
      sortBy,
    });
  }, [
    bundle,
    dog.id,
    tabKind,
    query,
    sourceFilter,
    dateStartYmd,
    dateEndYmd,
    collectionIdFilter,
    favouritesOnly,
    sortBy,
  ]);

  if (bundle === undefined) {
    return (
      <p className="py-10 text-center font-inter text-[13px] text-[var(--text-muted)]">
        Loading media library…
      </p>
    );
  }

  const activeFilterCount =
    (dateStartYmd ? 1 : 0) +
    (dateEndYmd ? 1 : 0) +
    (sourceFilter !== "all" ? 1 : 0) +
    (collectionIdFilter !== "all" ? 1 : 0) +
    (favouritesOnly ? 1 : 0) +
    (sortBy !== "newest" ? 1 : 0);

  const galleryIdsParam = filtered.items.map((m) => m.id).join(",");
  const selectedItems = filtered.items.filter((m) => selectedIds.includes(m.id));
  const emptySpec = EMPTY_BY_TAB[tabKind];

  return (
    <div className="space-y-5">
      {/* Direct Header: Media Library + Forest-Green Add Media (+) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-barlow text-[24px] font-bold uppercase tracking-[0.03em] text-[var(--text-primary)]">
          Media Library
        </h2>
        <Link href={`/dogs/${dog.id}/media/upload` as Route}>
          <Button actionIcon="action.add">Add Media</Button>
        </Link>
      </div>

      {/* Collections, Favourites & Media Storage Shortcuts */}
      <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <Link href={`/dogs/${dog.id}/media/collections` as Route} className="w-full sm:w-auto">
          <Button variant="secondary" className="min-h-[40px] w-full px-2.5 text-[12px] sm:w-auto sm:px-4 sm:text-[13px]">
            Collections
          </Button>
        </Link>
        <Link href={`/dogs/${dog.id}/media/favourites` as Route} className="w-full sm:w-auto">
          <Button variant="secondary" className="min-h-[40px] w-full px-2.5 text-[12px] sm:w-auto sm:px-4 sm:text-[13px]">
            Favourites
          </Button>
        </Link>
        <Link href={`/dogs/${dog.id}/media/storage` as Route} className="w-full sm:w-auto">
          <Button variant="secondary" className="min-h-[40px] w-full px-2.5 text-[12px] sm:w-auto sm:px-4 sm:text-[13px]">
            Storage
          </Button>
        </Link>
        {filtered.items.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            className="ms-auto min-h-[38px] px-3 text-[13px]"
            onClick={() => {
              setSelectMode((v) => !v);
              setSelectedIds([]);
            }}
          >
            {selectMode ? "Done" : "Select"}
          </Button>
        ) : null}
      </div>

      {/* Search bar + Filter button */}
      <div className="flex items-center gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 py-1.5">
          <UlvenikIcon action="action.search" size={16} className="text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search media…"
            className="min-h-[38px] w-full bg-transparent font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear media search"
              className="rounded px-2 py-1 font-inter text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              ×
            </button>
          ) : null}
        </div>

        <Button
          type="button"
          variant="secondary"
          onClick={() => setFilterOpen(true)}
          className="min-h-[42px] shrink-0"
        >
          Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
        </Button>
      </div>

      {/* All / Photos / Videos / Documents Tabs */}
      <div
        ref={mediaTabListRef}
        className="relative flex flex-wrap gap-1.5 border-b border-[var(--border-hairline)] pb-2.5"
      >
        <span
          ref={mediaTabIndicatorRef}
          aria-hidden="true"
          className="ulv-sliding-indicator pointer-events-none absolute top-0 start-0 h-[36px] rounded-[10px] bg-[var(--accent-primary)] opacity-0 shadow-xs"
        />
        {FILE_TYPE_TABS.map((t) => {
          const active = tabKind === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-sliding-item={t.id}
              onClick={() => setTabKind(t.id)}
              className={`relative z-10 min-h-[36px] cursor-pointer rounded-[10px] px-3.5 font-inter text-[13px] font-medium transition-colors duration-200 active:scale-[0.96] ${
                active
                  ? "text-[var(--text-on-accent)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {selectMode ? (
        <div className="ulv-reveal-down">
          <BulkMediaControls
            dogId={dog.id}
            selectedItems={selectedItems}
            personalCollections={bundle.personalCollections}
            onClearSelection={() => {
              setSelectMode(false);
              setSelectedIds([]);
            }}
          />
        </div>
      ) : null}

      {/* 3-Column Media Grid or Exact Empty State */}
      <AnimatedSwap transitionKey={`${tabKind}-${filtered.items.length === 0}`} direction="rise">
      {filtered.items.length === 0 ? (
        filtered.totalUnfilteredCount > 0 && (query.trim() || activeFilterCount > 0) ? (
          <EmptyState
            icon="search"
            title="No Matching Media"
            description="No items match your active search or filter criteria."
            action={
              <div className="flex flex-wrap gap-2">
                {query.trim() ? (
                  <Button variant="secondary" onClick={() => setQuery("")}>
                    Clear Search
                  </Button>
                ) : null}
                {activeFilterCount > 0 ? (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setDateStartYmd("");
                      setDateEndYmd("");
                      setSourceFilter("all");
                      setCollectionIdFilter("all");
                      setFavouritesOnly(false);
                      setSortBy("newest");
                    }}
                  >
                    Clear Filters
                  </Button>
                ) : null}
              </div>
            }
          />
        ) : (
          <EmptyState
            icon="card_view"
            title={emptySpec.title}
            description={emptySpec.description}
            action={
              <Link href={`/dogs/${dog.id}/media/upload` as Route}>
                <Button actionIcon="action.add">Add Media</Button>
              </Link>
            }
          />
        )
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {filtered.items.map((item) => (
            <MediaThumbnailTile
              key={item.id}
              item={item}
              dogId={dog.id}
              viewerHref={`/dogs/${dog.id}/media/${item.id}${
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
      </AnimatedSwap>

      <MediaFilterModal
        key={`${filterOpen}-${dateStartYmd}-${dateEndYmd}-${sourceFilter}-${sortBy}-${collectionIdFilter}-${favouritesOnly}`}
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        dateStartYmd={dateStartYmd}
        dateEndYmd={dateEndYmd}
        sourceFilter={sourceFilter}
        sortBy={sortBy}
        collectionIdFilter={collectionIdFilter}
        favouritesOnly={favouritesOnly}
        personalCollections={bundle.personalCollections}
        autoCollections={filtered.autoCollections}
        onApply={(next) => {
          setDateStartYmd(next.dateStartYmd);
          setDateEndYmd(next.dateEndYmd);
          setSourceFilter(next.sourceFilter);
          setSortBy(next.sortBy);
          setCollectionIdFilter(next.collectionIdFilter);
          setFavouritesOnly(next.favouritesOnly);
        }}
      />
    </div>
  );
}
