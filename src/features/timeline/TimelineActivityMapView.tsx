"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import {
  buildLocationClusters,
  buildTimelineEntries,
  formatEntryDateDisplay,
  isIsoInTimelinePeriod,
  type LocationCluster,
  type TimelineCategoryKey,
  type TimelinePeriodPreset,
} from "@/core/domain/timeline";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { ALL_DOGS_SCOPE, TimelineDogScopeBanner } from "./TimelineShared";

function projectToCanvas(
  lat: number,
  lng: number,
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number },
  width = 800,
  height = 420,
  pad = 56,
): { x: number; y: number } {
  const latSpan = Math.max(0.01, bounds.maxLat - bounds.minLat);
  const lngSpan = Math.max(0.01, bounds.maxLng - bounds.minLng);
  const x = pad + ((lng - bounds.minLng) / lngSpan) * (width - pad * 2);
  const y = height - pad - ((lat - bounds.minLat) / latSpan) * (height - pad * 2);
  return { x, y };
}

export function TimelineActivityMapView() {
  const sp = useSearchParams();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const [scopeOverride, setScopeOverride] = useState<string | null>(sp.get("dogId"));
  const [categoryFilter, setCategoryFilter] = useState<TimelineCategoryKey | "all">(
    "all",
  );
  const [period, setPeriod] = useState<TimelinePeriodPreset>("lifetime");
  const [draftCat, setDraftCat] = useState<TimelineCategoryKey | "all">("all");
  const [draftPeriod, setDraftPeriod] = useState<TimelinePeriodPreset>("lifetime");
  const [filterOpen, setFilterOpen] = useState(false);

  const [locationQuery, setLocationQuery] = useState("");
  const [mapStyle, setMapStyle] = useState<"standard" | "terrain">("standard");
  const [showActivityHeat, setShowActivityHeat] = useState(false);
  const [showRoutes, setShowRoutes] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);

  const [selectedClusterKey, setSelectedClusterKey] = useState<string | null>(null);
  const [showAllLocationEvents, setShowAllLocationEvents] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragOrigin, setDragOrigin] = useState<{ x: number; y: number } | null>(null);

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
      nowIso: new Date().toISOString(),
    };
  }, []);

  const dogs = snapshot?.dogs ?? [];
  const activeScope = scopeOverride ?? dogs[0]?.id ?? ALL_DOGS_SCOPE;
  const nowDate = useMemo(
    () => (snapshot ? new Date(snapshot.nowIso) : null),
    [snapshot],
  );

  const scopedEntries = useMemo(() => {
    if (!snapshot) return [];
    const built = buildTimelineEntries({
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
    return built.filter(
      (e) =>
        !e.isTimelineArchived &&
        !e.isOriginalDeleted &&
        (activeScope === ALL_DOGS_SCOPE || e.dogId === activeScope),
    );
  }, [snapshot, sportEnabled, activeScope]);

  const allMappedClusterSummary = useMemo(
    () => buildLocationClusters(scopedEntries),
    [scopedEntries],
  );

  const filteredMappedEntries = useMemo(() => {
    if (!nowDate) return [];
    return scopedEntries.filter((e) => {
      if (categoryFilter !== "all" && e.categoryKey !== categoryFilter) return false;
      return isIsoInTimelinePeriod(e.originalDate, period, "", "", nowDate);
    });
  }, [scopedEntries, categoryFilter, period, nowDate]);

  const clusterSummary = useMemo(
    () => buildLocationClusters(filteredMappedEntries),
    [filteredMappedEntries],
  );

  const hasAnyRoutes = useMemo(
    () =>
      filteredMappedEntries.some(
        (e) => Array.isArray(e.gpsRoute) && e.gpsRoute.length > 1,
      ),
    [filteredMappedEntries],
  );

  const searchedLocations = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    if (!q) return [];
    return [...clusterSummary.clusters]
      .filter((c) => c.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const aExact = a.name.toLowerCase() === q ? 1 : 0;
        const bExact = b.name.toLowerCase() === q ? 1 : 0;
        if (bExact !== aExact) return bExact - aExact;
        const aPref = a.name.toLowerCase().startsWith(q) ? 1 : 0;
        const bPref = b.name.toLowerCase().startsWith(q) ? 1 : 0;
        if (bPref !== aPref) return bPref - aPref;
        return a.name.localeCompare(b.name);
      });
  }, [clusterSummary.clusters, locationQuery]);

  const mapBounds = useMemo(() => {
    const pts: { lat: number; lng: number }[] = clusterSummary.clusters.map((c) => ({
      lat: c.latitude,
      lng: c.longitude,
    }));
    if (pts.length === 0) {
      return { minLat: 51.4, maxLat: 51.6, minLng: -0.25, maxLng: 0.05 };
    }
    const lats = pts.map((p) => p.lat);
    const lngs = pts.map((p) => p.lng);
    return {
      minLat: Math.min(...lats) - 0.02,
      maxLat: Math.max(...lats) + 0.02,
      minLng: Math.min(...lngs) - 0.02,
      maxLng: Math.max(...lngs) + 0.02,
    };
  }, [clusterSummary.clusters]);

  const selectedCluster: LocationCluster | null =
    clusterSummary.clusters.find((c) => c.key === selectedClusterKey) ?? null;

  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tf = regional?.timeFormat ?? "24h";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  const showAllLocations = () => {
    setZoomLevel(1);
    setPanOffset({ x: 0, y: 0 });
    setSelectedClusterKey(null);
    setShowAllLocationEvents(false);
  };

  const selectCluster = (cluster: LocationCluster) => {
    setSelectedClusterKey(cluster.key);
    setShowAllLocationEvents(false);
    setLocationQuery("");
  };

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`${APP_ROUTES.timeline}?dogId=${encodeURIComponent(activeScope)}` as Route}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Timeline
        </Link>
        <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:gap-2">
          <Button
            type="button"
            variant="secondary"
            className="w-full px-2.5 text-[12px] sm:w-auto sm:px-5 sm:text-[14px]"
            onClick={() => {
              setDraftCat(categoryFilter);
              setDraftPeriod(period);
              setFilterOpen(true);
            }}
          >
            Filters
          </Button>
          <Button type="button" variant="secondary" className="w-full px-2.5 text-[12px] sm:w-auto sm:px-5 sm:text-[14px]" onClick={() => setDisplayOpen(true)}>
            Map Display
          </Button>
          <Button type="button" variant="secondary" className="w-full px-2.5 text-[12px] sm:w-auto sm:px-5 sm:text-[14px]" onClick={showAllLocations}>
            All Places
          </Button>
        </div>
      </div>

      <SectionHeader eyebrow="Saved Places" title="Activity Map" />

      <TimelineDogScopeBanner
        dogs={dogs}
        selectedScope={activeScope}
        onSelectScope={(s) => {
          setScopeOverride(s);
          showAllLocations();
        }}
        allowAllDogs
      />

      <div className="relative">
        <input
          type="search"
          value={locationQuery}
          onChange={(e) => setLocationQuery(e.target.value)}
          placeholder="Search Mapped Locations"
          className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />
        {locationQuery.trim() ? (
          <Card padding="sm" className="mt-2 space-y-1.5 border-[var(--border-hairline)]">
            {searchedLocations.length === 0 ? (
              <p className="font-inter text-[13px] text-[var(--text-muted)]">
                Try another location name or change your map filters.
              </p>
            ) : (
              searchedLocations.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => selectCluster(c)}
                  className="flex w-full items-center justify-between rounded-[10px] px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
                >
                  <span className="font-inter text-[14px] text-[var(--text-primary)]">
                    {c.name}
                  </span>
                  <span className="font-inter text-[12px] text-[var(--text-muted)]">
                    {c.eventCount} event{c.eventCount === 1 ? "" : "s"}
                  </span>
                </button>
              ))
            )}
          </Card>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card padding="sm" className="space-y-1">
          <p className="font-inter text-[12px] text-[var(--text-muted)]">Locations</p>
          <p className="font-barlow text-[28px] font-bold text-[var(--text-primary)]">
            {clusterSummary.totalLocations}
          </p>
        </Card>
        <Card padding="sm" className="space-y-1">
          <p className="font-inter text-[12px] text-[var(--text-muted)]">
            Mapped Events
          </p>
          <p className="font-barlow text-[28px] font-bold text-[var(--text-primary)]">
            {clusterSummary.totalMappedEvents}
          </p>
        </Card>
      </div>

      {clusterSummary.mostRecordedLocation ? (
        <button
          type="button"
          onClick={() => selectCluster(clusterSummary.mostRecordedLocation!)}
          className="flex w-full items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 py-3 text-left transition-colors hover:border-[var(--accent-moss)]"
        >
          <div className="min-w-0">
            <p className="font-inter text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Most Recorded Location
            </p>
            <p className="truncate font-inter text-[14px] font-semibold text-[var(--text-primary)]">
              {clusterSummary.mostRecordedLocation.name} ·{" "}
              {clusterSummary.mostRecordedLocation.eventCount} event
              {clusterSummary.mostRecordedLocation.eventCount === 1 ? "" : "s"}
            </p>
          </div>
          <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
        </button>
      ) : null}

      {allMappedClusterSummary.totalLocations === 0 ? (
        <EmptyState
          icon="journey"
          title="No Recorded Locations"
          description="Events with a saved map location will appear here. Add a location when recording or editing an event to build your dog's activity map."
          action={
            <Link
              href={`${APP_ROUTES.timeline}?dogId=${encodeURIComponent(activeScope)}` as Route}
            >
              <Button>Go to Timeline</Button>
            </Link>
          }
        />
      ) : clusterSummary.totalLocations === 0 ? (
        <EmptyState
          icon="search"
          title="No Matching Locations"
          description="Try a different category or time period"
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setCategoryFilter("all");
                setPeriod("lifetime");
              }}
            >
              Clear Filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {/* Interactive Dark Vector Map Surface */}
          <Card padding="sm" className="relative overflow-hidden border-[var(--border-hairline)] bg-[#0E1311]">
            <div className="absolute end-3 top-3 z-10 flex flex-col gap-1.5">
              <Button
                type="button"
                variant="secondary"
                className="min-h-[36px] px-3 py-1.5 text-[12px]"
                aria-label="Zoom in map"
                onClick={() => setZoomLevel((z) => Math.min(3, Number((z + 0.35).toFixed(2))))}
              >
                +
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="min-h-[36px] px-3 py-1.5 text-[12px]"
                aria-label="Zoom out map"
                onClick={() => setZoomLevel((z) => Math.max(0.7, Number((z - 0.35).toFixed(2))))}
              >
                −
              </Button>
            </div>

            <svg
              viewBox="0 0 800 420"
              role="img"
              aria-label="Activity Map of recorded locations"
              className="h-[340px] w-full touch-none select-none md:h-[420px]"
              onPointerDown={(e) =>
                setDragOrigin({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y })
              }
              onPointerMove={(e) => {
                if (!dragOrigin) return;
                setPanOffset({ x: e.clientX - dragOrigin.x, y: e.clientY - dragOrigin.y });
              }}
              onPointerUp={() => setDragOrigin(null)}
              onPointerLeave={() => setDragOrigin(null)}
            >
              <rect
                width="800"
                height="420"
                fill={mapStyle === "terrain" ? "#131C18" : "#0F1412"}
              />
              {/* Topographic / coordinate grid lines */}
              {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                <line
                  key={`vx-${i}`}
                  x1={i * 100}
                  y1={0}
                  x2={i * 100}
                  y2={420}
                  stroke="#1E2B26"
                  strokeWidth={mapStyle === "terrain" ? "1.2" : "0.7"}
                />
              ))}
              {[1, 2, 3, 4].map((i) => (
                <line
                  key={`hy-${i}`}
                  x1={0}
                  y1={i * 84}
                  x2={800}
                  y2={i * 84}
                  stroke="#1E2B26"
                  strokeWidth={mapStyle === "terrain" ? "1.2" : "0.7"}
                />
              ))}

              <g
                transform={`translate(${400 + panOffset.x} ${210 + panOffset.y}) scale(${zoomLevel}) translate(-400 -210)`}
              >
                {/* Density halos when Show Recorded Activity is active */}
                {showActivityHeat &&
                  clusterSummary.clusters.map((c) => {
                    const { x, y } = projectToCanvas(c.latitude, c.longitude, mapBounds);
                    const radius = Math.min(72, 26 + c.eventCount * 9);
                    return (
                      <circle
                        key={`heat-${c.key}`}
                        cx={x}
                        cy={y}
                        r={radius}
                        fill="#2F5D50"
                        fillOpacity={Math.min(0.48, 0.14 + c.eventCount * 0.06)}
                      />
                    );
                  })}

                {/* Recorded GPS routes when enabled */}
                {showRoutes &&
                  filteredMappedEntries.map((e) => {
                    if (!e.gpsRoute || e.gpsRoute.length < 2) return null;
                    const pts = e.gpsRoute
                      .map((p) => {
                        const xy = projectToCanvas(p.lat, p.lng, mapBounds);
                        return `${xy.x},${xy.y}`;
                      })
                      .join(" ");
                    return (
                      <polyline
                        key={`route-${e.uid}`}
                        fill="none"
                        stroke="#4A8F7D"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={pts}
                      />
                    );
                  })}

                {/* Forest-green saved location markers */}
                {clusterSummary.clusters.map((c) => {
                  const { x, y } = projectToCanvas(c.latitude, c.longitude, mapBounds);
                  const selected = c.key === selectedCluster?.key;
                  const r = selected ? 20 : 16;
                  return (
                    <g
                      key={c.key}
                      transform={`translate(${x} ${y})`}
                      onClick={() => selectCluster(c)}
                      style={{ cursor: "pointer" }}
                    >
                      <circle
                        r={r}
                        fill="#2F5D50"
                        stroke={selected ? "#F5F5F5" : "#4A8F7D"}
                        strokeWidth={selected ? "3" : "1.8"}
                      />
                      <text
                        textAnchor="middle"
                        dy="0.35em"
                        fill="#F5F5F5"
                        fontSize="12"
                        fontWeight="bold"
                      >
                        {c.eventCount}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          </Card>

          {selectedCluster ? (
            <Card className="space-y-4 border-[var(--accent-mint)]/40 bg-[var(--bg-section)]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.03em] text-[var(--text-primary)]">
                    {selectedCluster.name}
                  </h2>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    Based on matching saved events
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-[36px] px-3 py-1.5 text-[12px]"
                  onClick={() => setSelectedClusterKey(null)}
                >
                  Close
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5">
                  <p className="font-inter text-[11px] text-[var(--text-muted)]">
                    Recorded Events
                  </p>
                  <p className="font-barlow text-[20px] font-bold text-[var(--text-primary)]">
                    {selectedCluster.eventCount}
                  </p>
                </div>
                <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5">
                  <p className="font-inter text-[11px] text-[var(--text-muted)]">
                    First Recorded
                  </p>
                  <p className="font-inter text-[13px] font-semibold text-[var(--text-primary)]">
                    {formatEntryDateDisplay(
                      selectedCluster.events[selectedCluster.events.length - 1],
                      df,
                      tf,
                      tz,
                    )}
                  </p>
                </div>
                <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5">
                  <p className="font-inter text-[11px] text-[var(--text-muted)]">
                    Last Recorded
                  </p>
                  <p className="font-inter text-[13px] font-semibold text-[var(--text-primary)]">
                    {formatEntryDateDisplay(selectedCluster.events[0], df, tf, tz)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-barlow text-[15px] font-bold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  Events at This Location
                </p>
                {(showAllLocationEvents
                  ? selectedCluster.events
                  : selectedCluster.events.slice(0, 3)
                ).map((e) => (
                  <Link
                    key={e.uid}
                    href={e.routeHref as Route}
                    className="flex items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 hover:border-[var(--accent-moss)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                        {e.title}
                      </p>
                      <p className="font-inter text-[12px] text-[var(--text-muted)]">
                        {e.categoryLabel} · {formatEntryDateDisplay(e, df, tf, tz)}
                      </p>
                    </div>
                    <UlvenikIcon
                      action="action.details"
                      size={16}
                      className="shrink-0 text-[var(--text-muted)]"
                    />
                  </Link>
                ))}
                {!showAllLocationEvents && selectedCluster.events.length > 3 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setShowAllLocationEvents(true)}
                  >
                    View All Events ({selectedCluster.events.length})
                  </Button>
                ) : null}
              </div>
            </Card>
          ) : null}
        </div>
      )}

      {/* Filter Activity Map */}
      <ResponsiveModalOrSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filter Activity Map"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] text-[var(--text-secondary)]">
              Category
            </label>
            <select
              value={draftCat}
              onChange={(e) =>
                setDraftCat(e.target.value as TimelineCategoryKey | "all")
              }
              className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
            >
              <option value="all">All Categories</option>
              <option value="training">Training</option>
              <option value="sc">S&amp;C</option>
              <option value="health">Health</option>
              <option value="milestone">Milestones</option>
              {sportEnabled ? <option value="competition">Sport</option> : null}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] text-[var(--text-secondary)]">
              Time Period
            </label>
            <select
              value={draftPeriod}
              onChange={(e) => setDraftPeriod(e.target.value as TimelinePeriodPreset)}
              className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
            >
              <option value="lifetime">Lifetime</option>
              <option value="this_year">This Year</option>
              <option value="last_6_months">Last 6 Months</option>
              <option value="this_month">This Month</option>
            </select>
          </div>
          <div className="flex justify-between pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDraftCat("all");
                setDraftPeriod("lifetime");
              }}
            >
              Clear Filters
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setFilterOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setCategoryFilter(draftCat);
                  setPeriod(draftPeriod);
                  setFilterOpen(false);
                }}
              >
                Apply Filters
              </Button>
            </div>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      {/* Map Display Settings */}
      <ResponsiveModalOrSheet
        open={displayOpen}
        onClose={() => setDisplayOpen(false)}
        title="Map Display"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Map Style
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(["standard", "terrain"] as const).map((styleKey) => (
                <button
                  key={styleKey}
                  type="button"
                  onClick={() => setMapStyle(styleKey)}
                  className={`min-h-[40px] rounded-[10px] border px-3 font-inter text-[13px] capitalize ${
                    mapStyle === styleKey
                      ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/16 text-[var(--text-primary)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                  }`}
                >
                  {styleKey}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-start justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3">
            <div>
              <p className="font-inter text-[14px] font-medium text-[var(--text-primary)]">
                Show Recorded Activity
              </p>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Highlight areas with more matching recorded events
              </p>
            </div>
            <input
              type="checkbox"
              checked={showActivityHeat}
              onChange={(e) => setShowActivityHeat(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>

          <label className="flex items-start justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3">
            <div>
              <p className="font-inter text-[14px] font-medium text-[var(--text-primary)]">
                Show Recorded Routes
              </p>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                {hasAnyRoutes
                  ? "Show GPS trails attached to saved records"
                  : "No recorded routes for this selection"}
              </p>
            </div>
            <input
              type="checkbox"
              disabled={!hasAnyRoutes}
              checked={hasAnyRoutes && showRoutes}
              onChange={(e) => setShowRoutes(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
