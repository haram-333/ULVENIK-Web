"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { HealthRecordDetailsView } from "@/features/health/HealthRecordDetailsView";

function Inner() {
  const params = useParams<{ id: string; recordId: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  const recordId = typeof params?.recordId === "string" ? params.recordId : "";
  return <HealthRecordDetailsView dogId={dogId} recordId={recordId} />;
}

export default function HealthRecordDetailsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
