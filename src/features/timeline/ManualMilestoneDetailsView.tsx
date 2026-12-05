"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { formatRegionalDate, formatRegionalTime } from "@/core/domain/datetime";
import { hasExplicitClockTime } from "@/core/domain/timeline";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { softDeleteManualMilestone } from "@/core/repositories/timeline-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

export function ManualMilestoneDetailsView({
  milestoneId,
}: {
  readonly milestoneId: string;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const [deleteOpen, setDeleteOpen] = useState(false);

  const data = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const m = await db.timelineAnnotations.get(milestoneId);
    if (!m || m.isDeleted || m.sourceType !== "milestone") return null;
    const [dog, media] = await Promise.all([
      db.dogs.get(m.dogId),
      m.mediaIds && m.mediaIds.length > 0
        ? db.mediaItems.where("id").anyOf([...m.mediaIds]).toArray()
        : Promise.resolve([]),
    ]);
    return {
      milestone: m,
      dog,
      media: media.filter((x) => !x.isDeleted),
    };
  }, [milestoneId]);

  if (data === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading milestone…
        </p>
      </Container>
    );
  }

  if (data === null) {
    return (
      <Container preset="settings" className="space-y-4">
        <EmptyState
          icon="journey"
          title="Record Unavailable"
          description="This milestone could not be found or has been removed."
          action={
            <Button variant="secondary" onClick={() => router.back()}>
              Back
            </Button>
          }
        />
      </Container>
    );
  }

  const { milestone, dog, media } = data;
  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tf = regional?.timeFormat ?? "24h";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  return (
    <Container preset="settings" className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => router.back()}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back
        </button>
        <div className="flex items-center gap-2">
          <Link href={`/timeline/milestones/${milestone.id}/edit` as Route}>
            <Button variant="secondary">Edit Milestone</Button>
          </Link>
        </div>
      </div>

      <SectionHeader
        eyebrow={`Milestone${dog ? ` · ${dog.name}` : ""}`}
        title={milestone.title ?? "Milestone"}
        subtitle={`${formatRegionalDate(milestone.originalDate, df, tz)}${
          hasExplicitClockTime(milestone.originalDate)
            ? ` · ${formatRegionalTime(milestone.originalDate, tf, tz)}`
            : ""
        }`}
      />

      <Card className="space-y-4">
        {milestone.locationLabel ? (
          <div>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Location
            </p>
            <p className="font-inter text-[14px] text-[var(--text-primary)]">
              {milestone.locationLabel}
              {typeof milestone.latitude === "number" &&
              typeof milestone.longitude === "number"
                ? ` (${milestone.latitude.toFixed(4)}, ${milestone.longitude.toFixed(4)})`
                : ""}
            </p>
          </div>
        ) : null}

        <div>
          <p className="font-inter text-[12px] text-[var(--text-muted)]">Notes</p>
          <p className="mt-1 whitespace-pre-wrap font-inter text-[14px] text-[var(--text-primary)]">
            {milestone.notes || "No notes recorded."}
          </p>
        </div>

        <div>
          <p className="font-inter text-[12px] text-[var(--text-muted)]">
            Attachments ({media.length})
          </p>
          {media.length === 0 ? (
            <p className="mt-1 font-inter text-[13px] text-[var(--text-muted)]">
              No attached files.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {media.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-inter text-[13px] text-[var(--text-primary)]"
                >
                  <UlvenikIcon action="view.card" size={14} />
                  <span className="truncate">{m.fileName}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <div className="flex justify-end">
        <Button
          type="button"
          variant="ghost"
          onClick={() => setDeleteOpen(true)}
          className="text-[#E06C6C]"
        >
          Delete Milestone
        </Button>
      </div>

      <ResponsiveModalOrSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Milestone?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[14px] text-[var(--text-secondary)]">
            This removes &ldquo;{milestone.title}&rdquo; from your Timeline. Media files in
            your Media Library will be kept.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                await softDeleteManualMilestone(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  milestone.id,
                );
                router.replace(`/timeline?dogId=${encodeURIComponent(milestone.dogId)}` as Route);
              }}
            >
              Delete Milestone
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
