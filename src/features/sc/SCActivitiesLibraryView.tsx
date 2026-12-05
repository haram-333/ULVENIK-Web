"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useState, useEffect } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { formatRegionalDate } from "@/core/domain/datetime";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { archiveSCActivity } from "@/core/repositories/sc-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

type SCActivitySort = "recent" | "alpha" | "most_trained";

export function SCActivitiesLibraryView({
  dogId,
  archivedOnly = false,
}: {
  dogId: string;
  archivedOnly?: boolean;
}) {
  const accountCtx = useActiveAccountContext();
  const data = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, activities, sessions] = await Promise.all([
      db.dogs.get(dogId),
      db.scActivities.where("dogId").equals(dogId).filter((a) => !a.isDeleted).toArray(),
      db.sessions
        .where("dogId")
        .equals(dogId)
        .filter((s) => !s.isDeleted && !s.isDraft && !s.isScheduled && s.category === "sc")
        .toArray(),
    ]);
    return {
      dog: dog && !dog.isDeleted ? dog : null,
      activities,
      sessions,
    };
  }, [dogId]);

  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<SCActivitySort>("recent");
  const [sortOpen, setSortOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Preserve search & sort across Archived Activities navigation (v53 p. 53)
  useEffect(() => {
    if (archivedOnly || typeof window === "undefined") return;
    const raw = window.sessionStorage.getItem(`ulvenik_sc_lib_${dogId}`);
    if (!raw) return;
    const frame = window.requestAnimationFrame(() => {
      try {
        const parsed = JSON.parse(raw) as { q?: string; sort?: SCActivitySort };
        if (typeof parsed.q === "string") setSearch(parsed.q);
        if (
          parsed.sort === "recent" ||
          parsed.sort === "alpha" ||
          parsed.sort === "most_trained"
        ) {
          setSortMode(parsed.sort);
        }
      } catch {
        // Ignore malformed storage
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [archivedOnly, dogId]);

  const persistFilterState = (nextSearch: string, nextSort: SCActivitySort) => {
    if (archivedOnly || typeof window === "undefined") return;
    window.sessionStorage.setItem(
      `ulvenik_sc_lib_${dogId}`,
      JSON.stringify({ q: nextSearch, sort: nextSort }),
    );
  };

  const dog = data?.dog ?? null;
  const activities = (data?.activities ?? []).filter((a) =>
    archivedOnly ? a.isArchived : !a.isArchived,
  );
  const sessions = data?.sessions ?? [];

  const sessionCountMap = new Map<string, number>();
  const lastDateMap = new Map<string, string>();
  for (const s of sessions) {
    const uniqueActs = new Set(s.scItems.map((i) => i.activityId));
    for (const actId of uniqueActs) {
      sessionCountMap.set(actId, (sessionCountMap.get(actId) ?? 0) + 1);
      const prev = lastDateMap.get(actId);
      if (!prev || s.originalDate > prev) lastDateMap.set(actId, s.originalDate);
    }
  }

  const q = search.trim().toLowerCase();
  const list = activities
    .filter(
      (a) =>
        !q ||
        a.name.toLowerCase().includes(q) ||
        (a.description ?? "").toLowerCase().includes(q),
    )
    .sort((a, b) => {
      if (sortMode === "most_trained") {
        const diff =
          (sessionCountMap.get(b.id) ?? 0) - (sessionCountMap.get(a.id) ?? 0);
        if (diff !== 0) return diff;
      } else if (sortMode === "recent") {
        const ta = lastDateMap.get(a.id) ?? "";
        const tb = lastDateMap.get(b.id) ?? "";
        if (ta !== tb) return tb.localeCompare(ta);
      }
      return a.name.localeCompare(b.name);
    });

  return (
    <Container preset="workspace" className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href={
            (archivedOnly
              ? `/dogs/${dogId}/sc/activities`
              : `/dogs/${dogId}?tab=sc`) as Route
          }
          aria-label="Back"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>

        <div className="text-center">
          <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
            {archivedOnly ? "Archived Activities" : "Activity Library"}
          </h1>
          {dog ? (
            <p className="mt-1 font-inter text-[12px] text-[var(--text-muted)]">
              {dog.name}
            </p>
          ) : null}
        </div>

        {!archivedOnly ? (
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Library options"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.overflow" size={18} />
          </button>
        ) : (
          <span className="w-10" aria-hidden="true" />
        )}
      </div>

      {!archivedOnly ? (
        <>
          <Link
            href={`/dogs/${dogId}/sc/activities/new` as Route}
            className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[12px] bg-[var(--accent-primary)] px-6 font-inter text-[14px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <UlvenikIcon action="action.add" size={18} />
            <span>Add Activity</span>
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1">
              <UlvenikIcon
                action="action.search"
                size={17}
                className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearch(val);
                  persistFilterState(val, sortMode);
                }}
                placeholder="Search activities..."
                aria-label="Search activities"
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] pe-4 ps-10 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
              />
            </div>

            <button
              type="button"
              onClick={() => setSortOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 font-inter text-[13px] font-medium hover:border-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.sort" size={15} />
              <span>Sort</span>
            </button>
          </div>
        </>
      ) : null}

      {list.length === 0 ? (
        archivedOnly ? (
          <EmptyState
            icon="strength_conditioning"
            title="No Archived Activities"
            description="Activities you archive will appear here."
          />
        ) : (
          <EmptyState
            icon="strength_conditioning"
            title="No Activities Yet"
            description="Create your first strength and conditioning activity to get started."
            action={
              <Link
                href={`/dogs/${dogId}/sc/activities/new` as Route}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
              >
                <UlvenikIcon action="action.add" size={18} />
                <span>Add Activity</span>
              </Link>
            }
          />
        )
      ) : (
        <div className="space-y-2.5">
          {list.map((act) => {
            const count = sessionCountMap.get(act.id) ?? 0;
            const last = lastDateMap.get(act.id);

            return (
              <Card
                key={act.id}
                interactive={!archivedOnly}
                padding="sm"
                className="flex items-center justify-between gap-3"
              >
                <Link
                  href={`/dogs/${dogId}/sc/activities/${act.id}` as Route}
                  className="min-w-0 flex-1"
                >
                  <p className="truncate font-inter text-[15px] font-semibold">
                    {act.name}
                  </p>
                  {act.description ? (
                    <p className="mt-0.5 truncate font-inter text-[12px] text-[var(--text-secondary)]">
                      {act.description}
                    </p>
                  ) : null}
                  <p className="mt-1 font-inter text-[12px] text-[var(--text-muted)]">
                    {count === 0
                      ? "0 Sessions · Not yet trained"
                      : `${count} ${count === 1 ? "Session" : "Sessions"} · Last trained ${
                          last
                            ? formatRegionalDate(last, "DD/MM/YYYY", "UTC")
                            : ""
                        }`}
                  </p>
                </Link>

                {archivedOnly ? (
                  <Button
                    variant="secondary"
                    className="min-h-[36px] shrink-0 px-3 text-[12px]"
                    onClick={() =>
                      archiveSCActivity(
                        {
                          ownerUserId: accountCtx.ownerUserId,
                          deviceId: accountCtx.deviceId,
                        },
                        act.id,
                        false,
                      )
                    }
                  >
                    Restore
                  </Button>
                ) : (
                  <Link
                    href={`/dogs/${dogId}/sc/activities/${act.id}` as Route}
                    aria-label={`Open ${act.name}`}
                    className="text-[var(--text-muted)]"
                  >
                    <UlvenikIcon action="action.details" size={16} />
                  </Link>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Sort Bottom Sheet */}
      <ResponsiveModalOrSheet
        open={sortOpen}
        onClose={() => setSortOpen(false)}
        title="Sort Activities"
      >
        <div className="space-y-2">
          {(
            [
              { id: "recent", label: "Recently Used" },
              { id: "alpha", label: "Alphabetical" },
              { id: "most_trained", label: "Most Trained" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setSortMode(opt.id);
                persistFilterState(search, opt.id);
                setSortOpen(false);
              }}
              className={`flex min-h-[46px] w-full items-center justify-between rounded-[12px] border px-4 font-inter text-[14px] font-medium ${
                sortMode === opt.id
                  ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
              }`}
            >
              <span>{opt.label}</span>
              {sortMode === opt.id ? (
                <UlvenikIcon
                  action="action.completed"
                  size={18}
                  className="text-[var(--accent-mint)]"
                />
              ) : null}
            </button>
          ))}
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Library Options"
      >
        <Link
          href={`/dogs/${dogId}/sc/activities/archived` as Route}
          onClick={() => setMenuOpen(false)}
          className="flex min-h-[46px] items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="module.history" size={18} />
          <span>Archived Activities</span>
        </Link>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
