"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { sortByOriginalDate } from "@/core/domain/counting";
import {
  formatDurationCompact,
  formatRegionalDate,
  formatRegionalTime,
} from "@/core/domain/datetime";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

export function DogTrainingHistoryView({ dogId }: { dogId: string }) {
  const data = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, sessions] = await Promise.all([
      db.dogs.get(dogId),
      db.sessions
        .where("dogId")
        .equals(dogId)
        .filter((s) => !s.isDeleted && !s.isDraft && !s.isScheduled && s.category === "training")
        .toArray(),
    ]);
    return { dog, sessions };
  }, [dogId]);

  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  const dog = data?.dog;
  const q = search.trim().toLowerCase();
  const list = sortByOriginalDate(
    (data?.sessions ?? []).filter(
      (s) => !q || s.title.toLowerCase().includes(q) || (s.locationName ?? "").toLowerCase().includes(q),
    ),
    sortOrder,
  );

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={`/dogs/${dogId}?tab=training` as Route}
            aria-label="Back to Dog Training"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>
          <div>
            <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
              Training Sessions
            </h1>
            {dog ? (
              <p className="mt-1 font-inter text-[13px] text-[var(--text-secondary)]">
                {dog.name}
              </p>
            ) : null}
          </div>
        </div>

        <Link
          href={`/sessions/new?category=training&dogId=${dogId}` as Route}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
        >
          <UlvenikIcon action="action.recordSession" size={18} />
          <span>Record Session</span>
        </Link>
      </div>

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
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search training sessions..."
            aria-label="Search training sessions"
            className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] pe-4 ps-10 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
          />
        </div>
        <button
          type="button"
          onClick={() =>
            setSortOrder((prev) => (prev === "newest" ? "oldest" : "newest"))
          }
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 font-inter text-[13px] font-medium"
        >
          <UlvenikIcon action="action.sort" size={15} />
          <span>{sortOrder === "newest" ? "Newest First" : "Oldest First"}</span>
        </button>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon="training"
          title="No Sessions Recorded Yet"
          description="Record your dog's first training session to start building history."
          action={
            <Link
              href={`/sessions/new?category=training&dogId=${dogId}` as Route}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              <UlvenikIcon action="action.recordSession" size={18} />
              <span>Record Session</span>
            </Link>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {list.map((s) => (
            <Link key={s.id} href={`/sessions/${s.id}` as Route} className="block">
              <Card interactive padding="sm" className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-inter text-[15px] font-semibold">
                    {s.title}
                  </p>
                  <p className="mt-0.5 truncate font-inter text-[12px] text-[var(--text-muted)]">
                    {formatRegionalDate(s.originalDate, "DD/MM/YYYY", "UTC")} ·{" "}
                    {formatRegionalTime(s.originalDate, "24h", "UTC")}
                    {s.durationSeconds > 0
                      ? ` · ${formatDurationCompact(s.durationSeconds)}`
                      : ""}
                    {s.locationName ? ` · ${s.locationName}` : ""}
                  </p>
                </div>
                <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
              </Card>
            </Link>
          ))}
        </div>
      )}
    </Container>
  );
}
