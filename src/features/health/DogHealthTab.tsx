"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import type {
  DogRecord,
  HealthRecord,
  HealthReminderRecord,
  WeightUnit,
} from "@/core/db/schema";
import { formatRegionalDate, formatRegionalTime } from "@/core/domain/datetime";
import { computeDogHealthOverview } from "@/core/domain/health";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  getDogHealthWeightUnit,
  setDogHealthWeightUnit,
} from "@/core/repositories/health-repository";
import { Card } from "@/design-system/components/Card";
import { EmptyState } from "@/design-system/components/EmptyState";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { AnalyticsLineGraph } from "@/features/analytics/UlvenikCharts";

/**
 * Direct Dog > Health Tab (`Health Frontend Review v6 pp. 1, 7-9, 22-23`):
 * Exact layout:
 * 1. Health Records shortcut card (live total count)
 * 2. Health Reminders shortcut card (upcoming count + Add Reminder action)
 * 3. Health Overview (ONLY Current Weight + Body Condition stat cards, Weight History
 *    preview tapping into full Weight Records, and Upcoming Health max 3 soonest events)
 */
export function DogHealthTab({
  dog,
  healthRecords,
  healthReminders,
  todayYmd,
}: {
  dog: DogRecord;
  healthRecords: readonly HealthRecord[];
  healthReminders: readonly HealthReminderRecord[];
  todayYmd: string;
}) {
  const accountCtx = useActiveAccountContext();
  const accountWeightUnit: WeightUnit =
    accountCtx.account?.regional.weightUnit === "lb" ? "lb" : "kg";
  const dateFmt = accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY";
  const timeFmt = accountCtx.account?.regional.timeFormat ?? "24h";
  const tzIana = accountCtx.account?.regional.timeZoneIana ?? "UTC";

  const [weightUnit, setWeightUnit] = useState<WeightUnit>(() =>
    getDogHealthWeightUnit(dog.id, accountWeightUnit),
  );

  const overview = computeDogHealthOverview({
    dogId: dog.id,
    healthRecords,
    healthReminders,
    preferredWeightUnit: weightUnit,
    now: todayYmd ? new Date(`${todayYmd}T12:00:00Z`) : undefined,
  });

  const handleToggleUnit = (next: WeightUnit) => {
    setWeightUnit(next);
    setDogHealthWeightUnit(dog.id, next);
  };

  return (
    <div className="space-y-6">
      {/* 1. Health Records Shortcut Card */}
      <Link href={`/dogs/${dog.id}/health/records` as Route} className="block">
        <Card
          interactive
          padding="md"
          className="flex items-center justify-between gap-4"
        >
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]">
              <UlvenikIcon action="module.health" size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                Health Records
              </h2>
              <p className="mt-0.5 font-inter text-[13px] text-[var(--text-secondary)]">
                {overview.totalActiveRecords}{" "}
                {overview.totalActiveRecords === 1 ? "record" : "records"}
              </p>
            </div>
          </div>
          <UlvenikIcon
            action="action.details"
            size={18}
            className="shrink-0 text-[var(--text-muted)]"
          />
        </Card>
      </Link>

      {/* 2. Health Reminders Shortcut Card (+ Add Reminder action) */}
      <Card padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/dogs/${dog.id}/health/reminders` as Route}
            className="flex min-w-0 flex-1 items-center gap-4"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]">
              <UlvenikIcon action="meta.notifications" size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                Health Reminders
              </h2>
              <p className="mt-0.5 font-inter text-[13px] text-[var(--text-secondary)]">
                {overview.pendingRemindersCount}{" "}
                {overview.pendingRemindersCount === 1
                  ? "upcoming reminder"
                  : "upcoming reminders"}
              </p>
            </div>
          </Link>

          <Link
            href={`/dogs/${dog.id}/health/reminders?add=1` as Route}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[var(--accent-primary)] px-3.5 font-inter text-[13px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <UlvenikIcon action="action.add" size={16} />
            <span>Add Reminder</span>
          </Link>
        </div>
      </Card>

      {/* 3. Approved Health Overview (Two Stats + Weight Preview + Combined Upcoming Health max 3) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-barlow text-[22px] font-extrabold uppercase tracking-[0.04em]">
            Health Overview
          </h2>

          <div
            role="group"
            aria-label="Weight unit"
            className="inline-flex rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] p-0.5"
          >
            {(["kg", "lb"] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => handleToggleUnit(u)}
                className={`rounded-[8px] px-2.5 py-1 font-inter text-[12px] font-medium transition-colors ${
                  weightUnit === u
                    ? "bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>

        {/* Strictly TWO Overview Stat Cards (v6 pp. 1, 9, 23) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link
            href={`/dogs/${dog.id}/health/records?category=weight` as Route}
            className="block"
          >
            <Card interactive padding="md" className="h-full space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Current Weight
                </span>
                <UlvenikIcon
                  action="module.progress"
                  size={17}
                  className="text-[var(--accent-mint)]"
                />
              </div>
              <p className="font-barlow text-[28px] font-extrabold leading-none text-[var(--text-primary)]">
                {overview.currentWeightDisplay ?? "Not recorded"}
              </p>
              {overview.weightDeltaDisplay ? (
                <p className="font-inter text-[12px] text-[var(--accent-mint)]">
                  {overview.weightDeltaDisplay}
                </p>
              ) : (
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  Tap to open Weight Records
                </p>
              )}
            </Card>
          </Link>

          <Link
            href={`/dogs/${dog.id}/health/records?category=body_condition` as Route}
            className="block"
          >
            <Card interactive padding="md" className="h-full space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Body Condition
                </span>
                <UlvenikIcon
                  action="module.health"
                  size={17}
                  className="text-[var(--accent-mint)]"
                />
              </div>
              <p className="font-barlow text-[28px] font-extrabold leading-none text-[var(--text-primary)]">
                {overview.latestBcsScore !== null
                  ? `${overview.latestBcsScore} / 9`
                  : "Not recorded"}
              </p>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                {overview.latestBcsScore !== null
                  ? "Latest manual BCS score (4–5 ideal)"
                  : "Tap to open Body Condition"}
              </p>
            </Card>
          </Link>
        </div>

        {/* Compact Weight History Preview (Tap opens full Weight Records screen) */}
        <Link
          href={`/dogs/${dog.id}/health/records?category=weight` as Route}
          className="block"
        >
          <AnalyticsLineGraph
            title="Weight History"
            subtitle="Tap to open interactive Weight Records and filters."
            points={overview.weightPreviewPoints.map((pt) => ({
              key: pt.recordId,
              label: formatRegionalDate(pt.originalDate, dateFmt, tzIana).slice(0, 5),
              value: pt.displayValue,
              detail: `${pt.displayValue} ${pt.displayUnit}`,
            }))}
            unitLabel={weightUnit}
          />
        </Link>

        {/* Combined Upcoming Health (Max 3 Soonest, View All Reminders, Strict Empty State) */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UlvenikIcon
                action="module.calendar"
                size={18}
                className="text-[var(--accent-mint)]"
              />
              <h3 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
                Upcoming Health
              </h3>
            </div>
            <Link
              href={`/dogs/${dog.id}/health/reminders` as Route}
              className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
            >
              View All Reminders
            </Link>
          </div>

          {overview.upcomingHealthEvents.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="No Upcoming Health Events"
              description="Your dog's upcoming appointments and reminders will appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {overview.upcomingHealthEvents.map((ev) => {
                const targetHref = ev.hrefRecordId
                  ? `/dogs/${dog.id}/health/records/${ev.hrefRecordId}`
                  : `/dogs/${dog.id}/health/reminders`;
                return (
                  <Link key={ev.id} href={targetHref as Route} className="block">
                    <Card
                      interactive
                      padding="sm"
                      className="flex items-center justify-between gap-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-primary)]/15 text-[var(--accent-mint)]">
                          <UlvenikIcon
                            action={
                              ev.kind === "vet_appointment"
                                ? "module.health"
                                : "meta.notifications"
                            }
                            size={18}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                            {ev.title}
                          </p>
                          <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                            {ev.subtitle} ·{" "}
                            {formatRegionalDate(ev.dueAtIso, dateFmt, tzIana)} ·{" "}
                            {formatRegionalTime(ev.dueAtIso, timeFmt, tzIana)}
                          </p>
                        </div>
                      </div>
                      <UlvenikIcon
                        action="action.details"
                        size={16}
                        className="shrink-0 text-[var(--text-muted)]"
                      />
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Secondary Link to Archived Health Records */}
      <div className="border-t border-[var(--border-hairline)] pt-4">
        <Link
          href={`/dogs/${dog.id}/health/archive` as Route}
          className="inline-flex items-center gap-2 font-inter text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <UlvenikIcon action="module.history" size={16} />
          <span>View Health Archive</span>
        </Link>
      </div>
    </div>
  );
}
