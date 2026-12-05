"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { HealthArchiveView } from "@/features/health/HealthArchiveView";

function Inner() {
  const params = useParams<{ id: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  return <HealthArchiveView dogId={dogId} />;
}

export default function HealthArchivePage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
