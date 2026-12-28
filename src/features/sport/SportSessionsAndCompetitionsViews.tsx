"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { MediaItemRecord } from "@/core/db/schema";
import { resolveCompetitionPhase } from "@/core/domain/counting";
import { formatDurationCompact, formatRegionalDate } from "@/core/domain/datetime";
import {
  filterDogSports,
  getCompletedSportSessionsForDog,
  partitionCompetitions,
  resolveSportItemInSession,
} from "@/core/domain/sport";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveCompetition,
  softDeleteCompetition,
} from "@/core/repositories/sport-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { useSlidingIndicator } from "@/design-system/motion/MotionPrimitives";
import { DogPhoto } from "@/features/dogs/DogPhoto";
import { MediaLightboxModal } from "@/features/sessions/SessionDetailsView";

export function SportSessionsHistoryView({
  dogId,
  sportId,
}: {
  readonly dogId: string;
  readonly sportId?: string | null;
}) {
  const [query, setQuery] = useState("");
  const [sortAsc, setSortAsc] = useState(false);

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, allSports, sessions] = await Promise.all([
      db.dogs.get(dogId),
      db.sports.toArray(),
      db.sessions
        .where("dogId")
        .equals(dogId)
        .filter((s) => !s.isDeleted)
        .toArray(),
    ]);
    return {
      dog: dog ?? null,
      sports: filterDogSports(allSports, dogId, { includeArchived: true }),
      sessions: getCompletedSportSessionsForDog(sessions, dogId),
    };
  }, [dogId]);

  const sports = bundle?.sports ?? [];
  const sport = sportId ? sports.find((s) => s.id === sportId) ?? null : null;
  const q = query.trim().toLowerCase();

  const matching = (bundle?.sessions ?? [])
    .filter((s) =>
      sportId ? s.sportItems.some((item) => item.sportId === sportId) : true,
    )
    .filter((s) => {
      if (!q) return true;
      const sportNames = s.sportItems
        .map((item) => sports.find((sp) => sp.id === item.sportId)?.name ?? "")
        .join(" ");
      return (
        s.title.toLowerCase().includes(q) ||
        (s.notes ?? "").toLowerCase().includes(q) ||
        sportNames.toLowerCase().includes(q)
      );
    })
    .sort((a, b) =>
      sortAsc
        ? a.originalDate.localeCompare(b.originalDate)
        : b.originalDate.localeCompare(a.originalDate),
    );

  return (
    <Container preset="workspace" className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={
              (sportId
                ? `/dogs/${dogId}/sport/${sportId}`
                : `/dogs/${dogId}?tab=sport`) as Route
            }
            aria-label="Back"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>
          <div>
            <p className="font-inter text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent-mint)]">
              {bundle?.dog?.name ?? "Dog"}
            </p>
            <h1 className="font-barlow text-[26px] font-extrabold uppercase leading-none sm:text-[32px]">
              {sport ? `${sport.name} Sessions` : "Sport Sessions"}
            </h1>
          </div>
        </div>

        <Link
          href={
            (sportId
              ? `/sessions/new?category=sport&dogId=${dogId}&sportId=${sportId}`
              : `/sessions/new?category=sport&dogId=${dogId}`) as Route
          }
          className="inline-flex min-h-[42px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-4 font-inter text-[13px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.recordSession" size={16} />
          <span>Record Sport Session</span>
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search sport sessions…"
          className="min-h-[44px] min-w-[220px] flex-1 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px]"
        />
        <Button
          variant="secondary"
          actionIcon="action.sort"
          onClick={() => setSortAsc((p) => !p)}
        >
          {sortAsc ? "Oldest First" : "Newest First"}
        </Button>
      </div>

      {matching.length === 0 ? (
        <EmptyState
          icon="history"
          title="No Sport Sessions Found"
          description="Record a sport session to populate this history log."
        />
      ) : (
        <div className="space-y-3">
          {matching.map((sess) => {
            const sportNames = sess.sportItems
              .map((item) => sports.find((sp) => sp.id === item.sportId)?.name ?? "Sport")
              .join(", ");
            const attr = sportId
              ? resolveSportItemInSession(sess, sportId).attributedDurationSeconds
              : sess.durationSeconds;
            return (
              <Link key={sess.id} href={`/sessions/${sess.id}` as Route} className="block">
                <Card interactive padding="sm" className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-inter text-[15px] font-semibold">
                      {sess.title}
                    </p>
                    <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                      {formatRegionalDate(sess.originalDate, "DD/MM/YYYY", "UTC")}
                      {sportNames ? ` · ${sportNames}` : ""}
                      {attr > 0 ? ` · ${formatDurationCompact(attr)}` : ""}
                    </p>
                  </div>
                  <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </Container>
  );
}

export function CompetitionsListView({
  dogId,
  initialFilter = "upcoming",
}: {
  readonly dogId: string;
  readonly initialFilter?: "upcoming" | "history" | "archived";
}) {
  const accountCtx = useActiveAccountContext();
  const [bucketTab, setBucketTab] = useState<"upcoming" | "history" | "archived">(
    initialFilter,
  );
  const [sportFilter, setSportFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const tabRef = useRef<HTMLDivElement | null>(null);
  const indRef = useRef<HTMLSpanElement | null>(null);
  useSlidingIndicator(tabRef, indRef, bucketTab);

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, allSports, competitions] = await Promise.all([
      db.dogs.get(dogId),
      db.sports.toArray(),
      db.competitions.where("dogId").equals(dogId).filter((c) => !c.isDeleted).toArray(),
    ]);
    return {
      dog: dog ?? null,
      sports: filterDogSports(allSports, dogId, { includeArchived: true }),
      competitions,
      todayIso: new Date().toISOString(),
    };
  }, [dogId]);

  const sports = bundle?.sports ?? [];
  const buckets = partitionCompetitions(
    bundle?.competitions ?? [],
    bundle ? new Date(bundle.todayIso) : new Date(),
    sportFilter === "all" ? null : sportFilter,
  );

  const currentList =
    bucketTab === "upcoming"
      ? buckets.upcoming
      : bucketTab === "history"
        ? buckets.history
        : buckets.archived;

  const q = searchQuery.trim().toLowerCase();
  const visible = q
    ? currentList.filter((c) => {
        const sportName = sports.find((s) => s.id === c.sportId)?.name ?? "";
        return (
          c.title.toLowerCase().includes(q) ||
          sportName.toLowerCase().includes(q) ||
          (c.locationName ?? "").toLowerCase().includes(q) ||
          (c.venueName ?? "").toLowerCase().includes(q)
        );
      })
    : currentList;

  return (
    <Container preset="workspace" className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={`/dogs/${dogId}?tab=sport` as Route}
            aria-label="Back to Sport"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>
          <div>
            <p className="font-inter text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent-mint)]">
              {bundle?.dog?.name ?? "Dog"}
            </p>
            <h1 className="font-barlow text-[26px] font-extrabold uppercase leading-none sm:text-[32px]">
              Competitions &amp; Trials
            </h1>
          </div>
        </div>

        <Link href={`/dogs/${dogId}/sport/competitions/new` as Route}>
          <Button actionIcon="action.add">Add Competition</Button>
        </Link>
      </div>

      {/* Tabs: Upcoming | History | Archived */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          ref={tabRef}
          className="relative flex w-fit border-b border-[var(--border-hairline)]"
          role="tablist"
        >
          <span
            ref={indRef}
            aria-hidden="true"
            className="ulv-sliding-indicator pointer-events-none absolute bottom-0 start-0 h-[2px] rounded-full bg-[var(--accent-mint)] opacity-0"
          />
          {(
            [
              { id: "upcoming", label: `Upcoming (${buckets.upcoming.length})` },
              { id: "history", label: `History (${buckets.history.length})` },
              { id: "archived", label: `Archived (${buckets.archived.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              data-sliding-item={t.id}
              aria-selected={bucketTab === t.id}
              onClick={() => setBucketTab(t.id)}
              className={`min-h-[38px] border-b-2 border-transparent px-4 font-inter text-[13px] font-medium ${
                bucketTab === t.id
                  ? "text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {sports.length > 1 ? (
          <select
            value={sportFilter}
            onChange={(e) => setSportFilter(e.target.value)}
            aria-label="Filter by sport"
            className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
          >
            <option value="all">All Sports</option>
            {sports.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      <input
        type="search"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Search competitions by title, sport or venue…"
        className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px]"
      />

      {visible.length === 0 ? (
        <EmptyState
          icon="calendar"
          title={
            bucketTab === "archived"
              ? "No Archived Competitions"
              : "No Competitions Yet"
          }
          description={
            bucketTab === "upcoming"
              ? "Upcoming trials move to History automatically once their competition date passes."
              : "Add or restore competitions anytime."
          }
        />
      ) : (
        <div className="space-y-3">
          {visible.map((comp) => {
            const sportName =
              sports.find((s) => s.id === comp.sportId)?.name ?? "Sport";
            return (
              <Card key={comp.id} interactive className="flex flex-wrap items-center justify-between gap-3">
                <Link
                  href={`/dogs/${dogId}/sport/competitions/${comp.id}` as Route}
                  className="min-w-0 flex-1"
                >
                  <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-mint)]">
                    {sportName}
                    {comp.statusOverride === "cancelled"
                      ? " · Cancelled"
                      : comp.statusOverride === "withdrawn"
                        ? " · Withdrawn"
                        : comp.statusOverride === "completed"
                          ? " · Completed"
                          : ""}
                  </p>
                  <p className="truncate font-barlow text-[20px] font-bold uppercase tracking-[0.03em]">
                    {comp.title}
                  </p>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    {formatRegionalDate(comp.originalDate, "DD/MM/YYYY", "UTC")}
                    {comp.venueName || comp.locationName
                      ? ` · ${comp.venueName || comp.locationName}`
                      : ""}
                    {comp.overallResult ? ` · ${comp.overallResult}` : ""}
                    {comp.placement ? ` · ${comp.placement}` : ""}
                  </p>
                </Link>
                {bucketTab === "archived" ? (
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      await archiveCompetition(
                        {
                          ownerUserId: accountCtx.ownerUserId,
                          deviceId: accountCtx.deviceId,
                        },
                        comp.id,
                        false,
                      );
                    }}
                  >
                    Restore
                  </Button>
                ) : (
                  <Link href={`/dogs/${dogId}/sport/competitions/${comp.id}` as Route}>
                    <UlvenikIcon action="action.details" size={18} className="text-[var(--text-muted)]" />
                  </Link>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </Container>
  );
}

export function CompetitionDetailsView({
  dogId,
  competitionId,
}: {
  readonly dogId: string;
  readonly competitionId: string;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [previewMedia, setPreviewMedia] = useState<MediaItemRecord | null>(null);

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, comp, mediaItems] = await Promise.all([
      db.dogs.get(dogId),
      db.competitions.get(competitionId),
      db.mediaItems
        .where("dogId")
        .equals(dogId)
        .filter((m) => !m.isDeleted)
        .toArray(),
    ]);
    const sport = comp ? await db.sports.get(comp.sportId) : null;
    return {
      dog: dog ?? null,
      comp: comp && !comp.isDeleted ? comp : null,
      sport: sport ?? null,
      mediaItems,
      nowIso: new Date().toISOString(),
    };
  }, [dogId, competitionId]);

  if (bundle === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading competition…
        </p>
      </Container>
    );
  }

  if (!bundle.comp || !bundle.dog) {
    return (
      <Container preset="settings" className="space-y-6">
        <EmptyState
          icon="calendar"
          title="Competition Not Found"
          description="This competition may have been deleted."
          action={
            <Link href={`/dogs/${dogId}/sport/competitions` as Route}>
              <Button>Back to Competitions</Button>
            </Link>
          }
        />
      </Container>
    );
  }

  const { dog, comp, sport, mediaItems, nowIso } = bundle;
  const phase = resolveCompetitionPhase(comp, new Date(nowIso));
  const attached = mediaItems.filter(
    (m) =>
      comp.mediaIds.includes(m.id) || m.linkedCompetitionIds.includes(comp.id),
  );

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={`/dogs/${dog.id}/sport/competitions` as Route}
          aria-label="Back to Competitions"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>

        <span className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 py-1 font-inter text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-mint)]">
          {phase === "archived"
            ? "Archived"
            : comp.statusOverride === "cancelled"
              ? "Cancelled"
              : comp.statusOverride === "withdrawn"
                ? "Withdrawn"
                : phase === "upcoming"
                  ? "Upcoming"
                  : "Completed"}
        </span>

        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Competition options"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.overflow" size={18} />
        </button>
      </div>

      <div>
        <p className="font-inter text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-mint)]">
          {dog.name} · {sport?.name ?? "Sport"}
        </p>
        <h1 className="mt-1 font-barlow text-[32px] font-extrabold uppercase leading-none">
          {comp.title}
        </h1>
      </div>

      <Card padding="lg" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
            Date
          </p>
          <p className="mt-0.5 font-inter text-[14px] font-medium">
            {formatRegionalDate(comp.originalDate, "DD/MM/YYYY", "UTC")}
            {comp.startTime ? ` · ${comp.startTime}` : ""}
          </p>
        </div>
        {comp.locationName || comp.venueName ? (
          <div>
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Location / Venue
            </p>
            <p className="mt-0.5 font-inter text-[14px] font-medium">
              {[comp.venueName, comp.locationName].filter(Boolean).join(" · ")}
            </p>
          </div>
        ) : null}
        {comp.organisationClub ? (
          <div>
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Organisation / Club
            </p>
            <p className="mt-0.5 font-inter text-[14px] font-medium">
              {comp.organisationClub}
            </p>
          </div>
        ) : null}
        {comp.competitionClass ? (
          <div>
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Level / Class
            </p>
            <p className="mt-0.5 font-inter text-[14px] font-medium">
              {comp.competitionClass}
            </p>
          </div>
        ) : null}
        {comp.judgeName ? (
          <div>
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Judge
            </p>
            <p className="mt-0.5 font-inter text-[14px] font-medium">
              {comp.judgeName}
            </p>
          </div>
        ) : null}
        {comp.overallResult || comp.placement ? (
          <div>
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Result &amp; Placement
            </p>
            <p className="mt-0.5 font-inter text-[14px] font-semibold text-[var(--accent-mint)]">
              {[comp.overallResult, comp.placement].filter(Boolean).join(" · ")}
            </p>
          </div>
        ) : null}
      </Card>

      {comp.customScores.length > 0 ? (
        <Card padding="lg" className="space-y-3">
          <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
            Score Breakdown
          </h2>
          <div className="space-y-2">
            {comp.customScores.map((row, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
              >
                <span className="font-inter text-[13px] text-[var(--text-secondary)]">
                  {row.label}
                </span>
                <span className="font-inter text-[14px] font-semibold text-[var(--accent-mint)]">
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {comp.notes ? (
        <Card padding="lg" className="space-y-1.5">
          <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
            Notes
          </h2>
          <p className="whitespace-pre-wrap font-inter text-[14px] leading-[1.65] text-[var(--text-secondary)]">
            {comp.notes}
          </p>
        </Card>
      ) : null}

      {attached.length > 0 ? (
        <Card padding="lg" className="space-y-3">
          <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
            Documents &amp; Media
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {attached.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPreviewMedia(m)}
                className="overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-left hover:border-[var(--accent-moss)]"
              >
                <DogPhoto
                  mediaId={m.kind === "photo" ? m.id : null}
                  alt={m.title || m.fileName}
                  className="h-28 w-full"
                  iconSize={22}
                />
                <p className="truncate px-2.5 py-2 font-inter text-[12px]">
                  {m.title || m.fileName}
                </p>
              </button>
            ))}
          </div>
        </Card>
      ) : null}

      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Competition Options"
      >
        <div className="space-y-2.5">
          <Link
            href={`/dogs/${dog.id}/sport/competitions/${comp.id}/edit` as Route}
            onClick={() => setMenuOpen(false)}
            className="flex min-h-[48px] w-full items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <span>Edit Competition</span>
            <UlvenikIcon action="action.edit" size={16} />
          </Link>
          <button
            type="button"
            onClick={async () => {
              await archiveCompetition(
                {
                  ownerUserId: accountCtx.ownerUserId,
                  deviceId: accountCtx.deviceId,
                },
                comp.id,
                !comp.isArchived,
              );
              setMenuOpen(false);
            }}
            className="flex min-h-[48px] w-full items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <span>{comp.isArchived ? "Restore Competition" : "Archive Competition"}</span>
            <UlvenikIcon action="module.history" size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setDeleteOpen(true);
            }}
            className="flex min-h-[48px] w-full items-center justify-between rounded-[12px] border border-[#B45353]/40 bg-[#B45353]/10 px-4 font-inter text-[14px] font-medium text-[var(--danger-text)]"
          >
            <span>Delete Competition</span>
          </button>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Competition"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Permanently remove {comp.title} from {dog.name}&apos;s competition records? Attached media stays safely in the Media Library.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await softDeleteCompetition(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  comp.id,
                );
                router.replace(`/dogs/${dog.id}/sport/competitions` as Route);
              }}
            >
              Delete Competition
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      <MediaLightboxModal
        media={previewMedia}
        onClose={() => setPreviewMedia(null)}
      />
    </Container>
  );
}
