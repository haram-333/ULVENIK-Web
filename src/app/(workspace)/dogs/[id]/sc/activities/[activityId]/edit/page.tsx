"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { SCActivityFormView } from "@/features/sc/SCActivityFormView";

function Inner() {
  const params = useParams<{ id: string; activityId: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  const activityId =
    typeof params?.activityId === "string" ? params.activityId : "";

  const activity = useLiveQuery(async () => {
    if (!activityId) return null;
    const found = await getUlvenikDb().scActivities.get(activityId);
    return found && !found.isDeleted ? found : null;
  }, [activityId]);

  if (activity === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading activity…
        </p>
      </Container>
    );
  }
  if (!activity) {
    return (
      <Container preset="settings">
        <EmptyState
          icon="strength_conditioning"
          title="Activity Not Found"
          description="This S&C activity may have been deleted."
        />
      </Container>
    );
  }
  return <SCActivityFormView key={activity.id} dogId={dogId} existingActivity={activity} />;
}

export default function EditSCActivityPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
