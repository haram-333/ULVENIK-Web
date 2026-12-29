"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { SmartCollectionRecord, SmartCollectionRecordType } from "@/core/db/schema";
import {
  BUILT_IN_SMART_COLLECTIONS,
  buildTimelineEntries,
  formatCustomCollectionRuleSummary,
  formatEntryDateDisplay,
  matchBuiltInSmartCollection,
  matchCustomSmartCollection,
} from "@/core/domain/timeline";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveSmartCollection,
  restoreSmartCollection,
  togglePinSmartCollection,
  upsertSmartCollection,
} from "@/core/repositories/timeline-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { TimelineDogScopeBanner } from "./TimelineShared";

interface DisplayCollectionRow {
  readonly id: string;
  readonly isBuiltIn: boolean;
  readonly groupKey:
    | "my_collections"
    | "by_date"
    | "with_attachments"
    | "by_type"
    | "health";
  readonly groupLabel: string;
  readonly name: string;
  readonly count: number;
  readonly isPinned: boolean;
  readonly filterType: string;
  readonly iconAction: "module.goals" | "module.calendar" | "view.card" | "module.history" | "module.health" | "nav.training";
}

export function SmartCollectionsHubView() {
  const sp = useSearchParams();
  const accountCtx = useActiveAccountContext();
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const [dogOverride, setDogOverride] = useState<string | null>(sp.get("dogId"));
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"grouped" | "most_events" | "pinned_first">(
    "grouped",
  );
  const [typeFilter, setTypeFilter] = useState<string>("all");

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dogs, sessions, healthRecords, goals, competitions, annotations, mediaItems, customCols] =
      await Promise.all([
        db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
        db.sessions.filter((s) => !s.isDeleted).toArray(),
        db.healthRecords.filter((h) => !h.isDeleted).toArray(),
        db.goals.filter((g) => !g.isDeleted).toArray(),
        db.competitions.filter((c) => !c.isDeleted).toArray(),
        db.timelineAnnotations.filter((a) => !a.isDeleted).toArray(),
        db.mediaItems.filter((m) => !m.isDeleted).toArray(),
        db.smartCollections
          .filter((c) => !c.isDeleted && !c.isArchived && c.ownerUserId === accountCtx.ownerUserId)
          .toArray(),
      ]);

    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      sessions,
      healthRecords,
      goals,
      competitions,
      annotations,
      mediaItems,
      customCols,
      nowIso: new Date().toISOString(),
    };
  }, [accountCtx.ownerUserId]);

  const dogs = snapshot?.dogs ?? [];
  const activeDog = dogs.find((d) => d.id === dogOverride) ?? dogs[0] ?? null;

  const entries = useMemo(() => {
    if (!snapshot) return [];
    return buildTimelineEntries({
      dogs: snapshot.dogs,
      sessions: snapshot.sessions,
      healthRecords: snapshot.healthRecords,
      goals: snapshot.goals,
      competitions: snapshot.competitions,
      annotations: snapshot.annotations,
      mediaItems: snapshot.mediaItems,
      sportPackEnabled: sportEnabled,
      includeTimelineArchived: false,
    });
  }, [snapshot, sportEnabled]);

  const dogRecordCount = useMemo(
    () =>
      activeDog
        ? entries.filter(
            (e) =>
              e.dogId === activeDog.id && !e.isTimelineArchived && !e.isOriginalDeleted,
          ).length
        : 0,
    [entries, activeDog],
  );

  const allRows = useMemo<DisplayCollectionRow[]>(() => {
    if (!snapshot || !activeDog) return [];
    const now = new Date(snapshot.nowIso);

    const customRows: DisplayCollectionRow[] = snapshot.customCols
      .filter((c) => c.dogId === activeDog.id)
      .map((c) => ({
        id: c.id,
        isBuiltIn: false,
        groupKey: "my_collections",
        groupLabel: "My Collections",
        name: c.name,
        count: matchCustomSmartCollection(c, entries).length,
        isPinned: c.isPinned,
        filterType: c.recordType,
        iconAction: "module.goals",
      }));

    const builtInRows: DisplayCollectionRow[] = BUILT_IN_SMART_COLLECTIONS.map((b) => ({
      id: b.id,
      isBuiltIn: true,
      groupKey: b.group,
      groupLabel: b.groupLabel,
      name: b.name,
      count: matchBuiltInSmartCollection(b.id, entries, activeDog.id, now).length,
      isPinned: false,
      filterType: b.group,
      iconAction:
        b.group === "health"
          ? "module.health"
          : b.group === "with_attachments"
            ? "view.card"
            : "module.calendar",
    }));

    return [...customRows, ...builtInRows];
  }, [snapshot, activeDog, entries]);

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allRows.filter((r) => {
      if (typeFilter === "my_collections" && r.groupKey !== "my_collections") return false;
      if (typeFilter === "by_date" && r.groupKey !== "by_date") return false;
      if (typeFilter === "with_attachments" && r.groupKey !== "with_attachments")
        return false;
      if (typeFilter === "health" && r.groupKey !== "health") return false;
      if (q && !r.name.toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortBy === "most_events") {
      return [...list].sort(
        (a, b) => b.count - a.count || a.name.localeCompare(b.name),
      );
    }
    if (sortBy === "pinned_first") {
      return [...list].sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    }
    return list;
  }, [allRows, typeFilter, query, sortBy]);

  const dogQueryParam = activeDog ? `?dogId=${encodeURIComponent(activeDog.id)}` : "";

  const groupOrder: readonly {
    readonly key: DisplayCollectionRow["groupKey"];
    readonly label: string;
  }[] = [
    { key: "my_collections", label: "My Collections" },
    { key: "by_date", label: "By Date" },
    { key: "with_attachments", label: "With Attachments" },
    { key: "by_type", label: "By Record Type" },
    { key: "health", label: "Health" },
  ];

  const renderRow = (r: DisplayCollectionRow) => (
    <Link
      key={r.id}
      href={`${APP_ROUTES.timelineCollections}/${encodeURIComponent(r.id)}${dogQueryParam}` as Route}
      className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 py-3 transition-colors hover:border-[var(--accent-moss)]"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
          <UlvenikIcon action={r.iconAction} size={16} />
        </div>
        <div className="min-w-0">
          <p className="truncate font-inter text-[14px] font-semibold text-[var(--text-primary)]">
            {r.name}
          </p>
          {r.isPinned ? (
            <p className="font-inter text-[11px] text-[var(--accent-mint)]">Pinned</p>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="font-inter text-[13px] font-medium text-[var(--text-secondary)]">
          {r.count}
        </span>
        <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
      </div>
    </Link>
  );

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`${APP_ROUTES.timeline}${dogQueryParam}` as Route}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Timeline
        </Link>
        <div className="flex flex-wrap gap-2">
          <Link href={`${APP_ROUTES.timelineCollections}/archived${dogQueryParam}` as Route}>
            <Button variant="secondary">Archived Collections</Button>
          </Link>
          <Link href={`${APP_ROUTES.timelineCollections}/new${dogQueryParam}` as Route}>
            <Button>Create Collection</Button>
          </Link>
        </div>
      </div>

      <SectionHeader
        eyebrow="Reusable Filters"
        title="Smart Collections"
        subtitle="Find groups of records using saved filters."
      />

      <TimelineDogScopeBanner
        dogs={dogs}
        selectedScope={activeDog?.id ?? ""}
        onSelectScope={(id) => setDogOverride(id)}
      />

      {dogRecordCount === 0 &&
      snapshot?.customCols.filter((c) => c.dogId === activeDog?.id).length === 0 ? (
        <EmptyState
          icon="goals"
          title="No Records to Group Yet"
          description="Collections help you find groups of Timeline records. Add your dog's first record, or create a collection to automatically include future matches."
          action={
            <div className="flex flex-wrap gap-2">
              <Link href={`${APP_ROUTES.timeline}${dogQueryParam}` as Route}>
                <Button variant="secondary">Go to Timeline</Button>
              </Link>
              <Link href={`${APP_ROUTES.timelineCollections}/new${dogQueryParam}` as Route}>
                <Button>Create Collection</Button>
              </Link>
            </div>
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search collections..."
              className="min-h-[42px] min-w-0 flex-1 basis-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] sm:basis-auto sm:min-w-[200px]"
            />
            <select
              aria-label="Sort Collections"
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as "grouped" | "most_events" | "pinned_first",
                )
              }
              className="min-h-[42px] min-w-0 flex-1 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px] sm:flex-none"
            >
              <option value="grouped">Grouped</option>
              <option value="most_events">Most Events</option>
              <option value="pinned_first">Pinned First</option>
            </select>
            <select
              aria-label="Collection Type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="min-h-[42px] min-w-0 flex-1 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px] sm:flex-none"
            >
              <option value="all">All Collections</option>
              <option value="my_collections">My Collections</option>
              <option value="by_date">By Date</option>
              <option value="with_attachments">With Attachments</option>
              <option value="health">Health</option>
            </select>
          </div>

          {visibleRows.length === 0 ? (
            <EmptyState
              icon="search"
              title="No Matching Collections"
              description="Try another search or collection type."
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setTypeFilter("all");
                  }}
                >
                  Clear Search and Filters
                </Button>
              }
            />
          ) : sortBy === "grouped" ? (
            <div className="space-y-6">
              {groupOrder.map((grp) => {
                const items = visibleRows.filter((r) => r.groupKey === grp.key);
                if (items.length === 0 && grp.key !== "my_collections") return null;
                if (typeFilter !== "all" && grp.key !== typeFilter) return null;
                return (
                  <section key={grp.key} className="space-y-2.5">
                    <h2 className="font-barlow text-[17px] font-bold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                      {grp.label}
                    </h2>
                    {items.length === 0 ? (
                      <Card padding="sm" className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-inter text-[13px] text-[var(--text-muted)]">
                          No Custom Collections Yet
                        </p>
                        <Link href={`${APP_ROUTES.timelineCollections}/new${dogQueryParam}` as Route}>
                          <Button variant="secondary" className="min-h-[36px] px-3 py-1.5 text-[12px]">
                            Create Collection
                          </Button>
                        </Link>
                      </Card>
                    ) : (
                      <div className="space-y-2">{items.map(renderRow)}</div>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">{visibleRows.map(renderRow)}</div>
          )}
        </>
      )}
    </Container>
  );
}

export function CreateSmartCollectionView() {
  const sp = useSearchParams();
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const sportEnabled = hasSportPack(accountCtx.entitlements);
  const initialDogId = sp.get("dogId");

  const [selectedDogId, setSelectedDogId] = useState<string | null>(initialDogId);
  const [name, setName] = useState("");
  const [recordType, setRecordType] = useState<SmartCollectionRecordType>("all");
  const [requireMedia, setRequireMedia] = useState(false);
  const [minDuration, setMinDuration] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dogs, sessions, healthRecords, goals, competitions, annotations, mediaItems] =
      await Promise.all([
        db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
        db.sessions.filter((s) => !s.isDeleted).toArray(),
        db.healthRecords.filter((h) => !h.isDeleted).toArray(),
        db.goals.filter((g) => !g.isDeleted).toArray(),
        db.competitions.filter((c) => !c.isDeleted).toArray(),
        db.timelineAnnotations.filter((a) => !a.isDeleted).toArray(),
        db.mediaItems.filter((m) => !m.isDeleted).toArray(),
      ]);
    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      sessions,
      healthRecords,
      goals,
      competitions,
      annotations,
      mediaItems,
    };
  }, []);

  const dogs = snapshot?.dogs ?? [];
  const activeDog = dogs.find((d) => d.id === selectedDogId) ?? dogs[0] ?? null;
  const supportsDuration = recordType === "training" || recordType === "sc";

  const previewCount = useMemo(() => {
    if (!snapshot || !activeDog) return 0;
    const entries = buildTimelineEntries({
      dogs: snapshot.dogs,
      sessions: snapshot.sessions,
      healthRecords: snapshot.healthRecords,
      goals: snapshot.goals,
      competitions: snapshot.competitions,
      annotations: snapshot.annotations,
      mediaItems: snapshot.mediaItems,
      sportPackEnabled: sportEnabled,
      includeTimelineArchived: false,
    });
    const fakeRule: SmartCollectionRecord = {
      id: "preview",
      ownerUserId: accountCtx.ownerUserId,
      createdAt: "",
      updatedAt: "",
      createdByDeviceId: "",
      lastModifiedByDeviceId: "",
      syncStatus: "synced",
      version: 1,
      isArchived: false,
      isDeleted: false,
      dogId: activeDog.id,
      name: name.trim(),
      recordType,
      requireMedia,
      minDurationMinutes:
        supportsDuration && minDuration.trim() ? Number(minDuration) : null,
      isPinned: false,
    };
    return matchCustomSmartCollection(fakeRule, entries).length;
  }, [
    snapshot,
    activeDog,
    sportEnabled,
    accountCtx.ownerUserId,
    name,
    recordType,
    requireMedia,
    supportsDuration,
    minDuration,
  ]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeDog) return;
    if (!name.trim()) {
      setError("Enter a collection name.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await upsertSmartCollection(
        { ownerUserId: accountCtx.ownerUserId, deviceId: accountCtx.deviceId },
        {
          dogId: activeDog.id,
          name: name.trim(),
          recordType,
          requireMedia,
          minDurationMinutes:
            supportsDuration && minDuration.trim() ? Number(minDuration) : null,
        },
      );
      router.replace(
        `${APP_ROUTES.timelineCollections}/${encodeURIComponent(created.id)}?dogId=${encodeURIComponent(activeDog.id)}` as Route,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save collection.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container preset="settings" className="space-y-6">
      <Link
        href={`${APP_ROUTES.timelineCollections}${activeDog ? `?dogId=${encodeURIComponent(activeDog.id)}` : ""}` as Route}
        className="inline-block font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        ← Back to Smart Collections
      </Link>

      <SectionHeader
        eyebrow={activeDog?.name ?? "Smart Collections"}
        title="Create Collection"
        subtitle="Save filters to group matching Timeline records automatically."
      />

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card className="space-y-4">
          {dogs.length > 0 ? (
            <div className="space-y-1.5">
              <label
                htmlFor="collection-dog-input"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Dog Scope
              </label>
              <select
                id="collection-dog-input"
                value={activeDog?.id ?? ""}
                onChange={(e) => setSelectedDogId(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
              >
                {dogs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="collection-name-input"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Collection Name
            </label>
            <input
              id="collection-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Training with Videos"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Record Type
            </label>
            <select
              value={recordType}
              onChange={(e) => {
                const next = e.target.value as SmartCollectionRecordType;
                setRecordType(next);
                if (next !== "training" && next !== "sc") setMinDuration("");
              }}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
            >
              <option value="all">All Record Types</option>
              <option value="training">Training</option>
              <option value="sc">S&amp;C</option>
              <option value="health">Health</option>
              <option value="goal">Goals</option>
              <option value="milestone">Milestones</option>
            </select>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3">
            <div>
              <p className="font-inter text-[14px] font-medium text-[var(--text-primary)]">
                With Photos or Videos
              </p>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Only include records with at least one photo or video
              </p>
            </div>
            <input
              type="checkbox"
              checked={requireMedia}
              onChange={(e) => setRequireMedia(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>

          {supportsDuration ? (
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
                Minimum Session Duration (Minutes)
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={minDuration}
                onChange={(e) => setMinDuration(e.target.value)}
                placeholder="Leave blank for any duration"
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
              />
            </div>
          ) : null}

          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-3">
            <p className="font-inter text-[13px] text-[var(--text-primary)]">
              Rule Preview:{" "}
              {formatCustomCollectionRuleSummary({
                recordType,
                requireMedia,
                minDurationMinutes:
                  supportsDuration && minDuration ? Number(minDuration) : null,
              })}
            </p>
            <p className="mt-1 font-inter text-[12px] text-[var(--accent-mint)]">
              {previewCount} matching record{previewCount === 1 ? "" : "s"}
            </p>
          </div>
        </Card>

        {error ? (
          <p className="rounded-[12px] border border-[#B45353]/50 bg-[#B45353]/12 px-4 py-2 font-inter text-[13px] text-[#E06C6C]">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Create Collection"}
          </Button>
        </div>
      </form>
    </Container>
  );
}

export function SmartCollectionDetailsView({
  collectionId,
}: {
  readonly collectionId: string;
}) {
  const sp = useSearchParams();
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const dogIdParam = sp.get("dogId");

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dogs, sessions, healthRecords, goals, competitions, annotations, mediaItems, custom] =
      await Promise.all([
        db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
        db.sessions.filter((s) => !s.isDeleted).toArray(),
        db.healthRecords.filter((h) => !h.isDeleted).toArray(),
        db.goals.filter((g) => !g.isDeleted).toArray(),
        db.competitions.filter((c) => !c.isDeleted).toArray(),
        db.timelineAnnotations.filter((a) => !a.isDeleted).toArray(),
        db.mediaItems.filter((m) => !m.isDeleted).toArray(),
        db.smartCollections.get(collectionId),
      ]);
    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      sessions,
      healthRecords,
      goals,
      competitions,
      annotations,
      mediaItems,
      custom: custom && !custom.isDeleted ? custom : null,
      nowIso: new Date().toISOString(),
    };
  }, [collectionId]);

  const builtin = BUILT_IN_SMART_COLLECTIONS.find((b) => b.id === collectionId) ?? null;
  const custom = snapshot?.custom ?? null;
  const activeDog =
    snapshot?.dogs.find((d) => d.id === (custom?.dogId ?? dogIdParam)) ??
    snapshot?.dogs[0] ??
    null;

  const entries = useMemo(() => {
    if (!snapshot) return [];
    return buildTimelineEntries({
      dogs: snapshot.dogs,
      sessions: snapshot.sessions,
      healthRecords: snapshot.healthRecords,
      goals: snapshot.goals,
      competitions: snapshot.competitions,
      annotations: snapshot.annotations,
      mediaItems: snapshot.mediaItems,
      sportPackEnabled: hasSportPack(accountCtx.entitlements),
      includeTimelineArchived: false,
    });
  }, [snapshot, accountCtx.entitlements]);

  const matching = useMemo(() => {
    if (!snapshot || !activeDog) return [];
    if (builtin) {
      return matchBuiltInSmartCollection(
        builtin.id,
        entries,
        activeDog.id,
        new Date(snapshot.nowIso),
      );
    }
    if (custom) {
      return matchCustomSmartCollection(custom, entries);
    }
    return [];
  }, [snapshot, activeDog, builtin, custom, entries]);

  if (!snapshot) {
    return (
      <Container preset="workspace" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">Loading…</p>
      </Container>
    );
  }

  if (!builtin && !custom) {
    return (
      <Container preset="settings">
        <EmptyState
          icon="goals"
          title="Collection Unavailable"
          description="This collection could not be found."
          action={
            <Button variant="secondary" onClick={() => router.back()}>
              Back
            </Button>
          }
        />
      </Container>
    );
  }

  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tf = regional?.timeFormat ?? "24h";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`${APP_ROUTES.timelineCollections}${activeDog ? `?dogId=${encodeURIComponent(activeDog.id)}` : ""}` as Route}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Smart Collections
        </Link>
        {custom ? (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                togglePinSmartCollection(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  custom.id,
                )
              }
            >
              {custom.isPinned ? "Unpin Collection" : "Pin Collection"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={async () => {
                await archiveSmartCollection(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  custom.id,
                );
                router.replace(
                  `${APP_ROUTES.timelineCollections}${activeDog ? `?dogId=${encodeURIComponent(activeDog.id)}` : ""}` as Route,
                );
              }}
            >
              Archive
            </Button>
          </div>
        ) : null}
      </div>

      <SectionHeader
        eyebrow={`${activeDog?.name ?? "Collection"} · ${matching.length} Matching Records`}
        title={builtin?.name ?? custom?.name ?? ""}
        subtitle={
          builtin
            ? builtin.helper
            : custom
              ? formatCustomCollectionRuleSummary(custom)
              : ""
        }
      />

      {matching.length === 0 ? (
        <EmptyState
          icon="search"
          title="No Matching Records"
          description="New or updated records that match this rule will automatically appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {matching.map((entry) => (
            <Card
              key={entry.uid}
              padding="sm"
              className="border-[var(--border-hairline)] bg-[var(--bg-section)] transition-colors hover:border-[var(--accent-moss)]"
            >
              <Link
                href={entry.routeHref as Route}
                className="flex items-center justify-between gap-3 px-4 py-3.5"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                    {entry.title}
                  </p>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    {entry.categoryLabel} · {formatEntryDateDisplay(entry, df, tf, tz)}
                  </p>
                </div>
                <UlvenikIcon
                  action="action.details"
                  size={16}
                  className="shrink-0 text-[var(--text-muted)]"
                />
              </Link>
            </Card>
          ))}
        </div>
      )}
    </Container>
  );
}

export function ArchivedSmartCollectionsView() {
  const sp = useSearchParams();
  const dogId = sp.get("dogId");
  const accountCtx = useActiveAccountContext();

  const archived = useLiveQuery(async () => {
    const rows = await getUlvenikDb()
      .smartCollections.filter(
        (c) =>
          !c.isDeleted &&
          c.isArchived &&
          c.ownerUserId === accountCtx.ownerUserId &&
          (!dogId || c.dogId === dogId),
      )
      .toArray();
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [accountCtx.ownerUserId, dogId]);

  const backHref = `${APP_ROUTES.timelineCollections}${dogId ? `?dogId=${encodeURIComponent(dogId)}` : ""}`;

  return (
    <Container preset="settings" className="space-y-6">
      <Link
        href={backHref as Route}
        className="inline-block font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        ← Back to Collections
      </Link>

      <SectionHeader eyebrow="Smart Collections" title="Archived Collections" />

      {!archived || archived.length === 0 ? (
        <EmptyState
          icon="history"
          title="No Archived Collections Yet"
          description="Custom collections you archive will appear here. Your original records and attachments stay unchanged."
          action={
            <Link href={backHref as Route}>
              <Button>Back to Collections</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {archived.map((c) => (
            <Card
              key={c.id}
              padding="sm"
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                  {c.name}
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  {formatCustomCollectionRuleSummary(c)}
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  restoreSmartCollection(
                    {
                      ownerUserId: accountCtx.ownerUserId,
                      deviceId: accountCtx.deviceId,
                    },
                    c.id,
                  )
                }
              >
                Restore Collection
              </Button>
            </Card>
          ))}
        </div>
      )}
    </Container>
  );
}
