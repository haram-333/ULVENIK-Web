"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { ManualMilestoneFormView } from "@/features/timeline/ManualMilestoneFormView";

function Inner() {
  const params = useParams<{ milestoneId: string }>();
  const id = typeof params?.milestoneId === "string" ? params.milestoneId : "";

  const milestone = useLiveQuery(async () => {
    if (!id) return null;
    const found = await getUlvenikDb().timelineAnnotations.get(id);
    return found && !found.isDeleted ? found : null;
  }, [id]);

  if (milestone === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">Loading…</p>
      </Container>
    );
  }

  return <ManualMilestoneFormView key={id} existingMilestone={milestone} />;
}

export default function EditMilestonePage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
