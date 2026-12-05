"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { HealthRecordFormView } from "@/features/health/HealthRecordFormView";

function Inner() {
  const params = useParams<{ id: string; recordId: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  const recordId = typeof params?.recordId === "string" ? params.recordId : "";

  const rec = useLiveQuery(async () => {
    const found = await getUlvenikDb().healthRecords.get(recordId);
    return found && !found.isDeleted ? found : null;
  }, [recordId]);

  if (rec === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading record…
        </p>
      </Container>
    );
  }

  if (!rec) {
    return (
      <Container preset="settings">
        <EmptyState
          icon="health"
          title="Health Record Not Found"
          description="This health record may have been deleted."
        />
      </Container>
    );
  }

  return <HealthRecordFormView key={rec.id} dogId={dogId} existingRecord={rec} />;
}

export default function EditHealthRecordPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
