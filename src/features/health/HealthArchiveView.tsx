"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { HealthCategory, HealthRecord } from "@/core/db/schema";
import { formatRegionalDate } from "@/core/domain/datetime";
import {
  CANONICAL_HEALTH_CATEGORIES,
  HEALTH_CATEGORY_MAP,
} from "@/core/domain/health";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveHealthRecord,
  softDeleteHealthRecord,
} from "@/core/repositories/health-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

export function HealthArchiveView({ dogId }: { dogId: string }) {
  const accountCtx = useActiveAccountContext();
  const dateFmt = accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY";
  const tzIana = accountCtx.account?.regional.timeZoneIana ?? "UTC";

  const data = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, archived] = await Promise.all([
      db.dogs.get(dogId),
      db.healthRecords
        .where("dogId")
        .equals(dogId)
        .filter((r) => !r.isDeleted && r.isArchived)
        .toArray(),
    ]);
    return {
      dog,
      archived: [...archived].sort((a, b) =>
        b.originalDate.localeCompare(a.originalDate),
      ),
    };
  }, [dogId]);

  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<HealthCategory | "all">("all");
  const [restoreTarget, setRestoreTarget] = useState<HealthRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HealthRecord | null>(null);

  const dog = data?.dog;
  const q = search.trim().toLowerCase();
  const list = (data?.archived ?? []).filter((r) => {
    if (catFilter !== "all" && r.category !== catFilter) return false;
    if (!q) return true;
    const hay = `${r.title} ${r.notes ?? ""} ${r.details?.diagnosisFindings ?? ""} ${r.details?.veterinarian ?? ""}`.toLowerCase();
    return hay.includes(q);
  });

  return (
    <Container preset="workspace" className="space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <Link
          href={`/dogs/${dogId}?tab=health` as Route}
          aria-label="Back to Dog Health"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>
        <div>
          <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
            Health Archive
          </h1>
          {dog ? (
            <p className="mt-1 font-inter text-[13px] text-[var(--text-secondary)]">
              {dog.name}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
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
            placeholder="Search archived records..."
            aria-label="Search archived health records"
            className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] pe-4 ps-10 text-[14px]"
          />
        </div>
        <select
          aria-label="Filter archived category"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as HealthCategory | "all")}
          className="min-h-[44px] rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 text-[13px]"
        >
          <option value="all">All Categories</option>
          {CANONICAL_HEALTH_CATEGORIES.map((c) => (
            <option key={c.category} value={c.category}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon="history"
          title="No Archived Records"
          description="Archived health records will appear here."
          action={
            <Link
              href={`/dogs/${dogId}/health/records` as Route}
              className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Back to Health Records
            </Link>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {list.map((rec) => (
            <Card
              key={rec.id}
              padding="sm"
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <Link
                href={`/dogs/${dogId}/health/records/${rec.id}` as Route}
                className="min-w-0 flex-1"
              >
                <p className="truncate font-inter text-[15px] font-semibold">
                  {rec.title}
                </p>
                <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                  {HEALTH_CATEGORY_MAP[rec.category].label} ·{" "}
                  {formatRegionalDate(rec.originalDate, dateFmt, tzIana)}
                </p>
              </Link>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  className="min-h-[34px] px-3 py-1 text-[12px]"
                  onClick={() => setRestoreTarget(rec)}
                >
                  Restore
                </Button>
                <Button
                  variant="danger"
                  className="min-h-[34px] px-3 py-1 text-[12px]"
                  onClick={() => setDeleteTarget(rec)}
                >
                  Delete Permanently
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Restore Confirmation */}
      <ResponsiveModalOrSheet
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        title="Restore Health Record?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            This record will return to your active Health records.
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setRestoreTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (!restoreTarget) return;
                await archiveHealthRecord(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  restoreTarget.id,
                  false,
                );
                setRestoreTarget(null);
              }}
            >
              Restore
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      {/* Delete Confirmation */}
      <ResponsiveModalOrSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Permanently Delete Record?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            This action cannot be undone. Shared documents in your library remain preserved.
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (!deleteTarget) return;
                await softDeleteHealthRecord(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  deleteTarget.id,
                );
                setDeleteTarget(null);
              }}
            >
              Delete Permanently
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
