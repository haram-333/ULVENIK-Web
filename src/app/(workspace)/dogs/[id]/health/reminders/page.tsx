"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { HealthRemindersView } from "@/features/health/HealthRemindersView";

function Inner() {
  const params = useParams<{ id: string }>();
  const sp = useSearchParams();
  const dogId = typeof params?.id === "string" ? params.id : "";
  const addOpen = sp.get("add") === "1";
  return <HealthRemindersView dogId={dogId} initialAddOpen={addOpen} />;
}

export default function HealthRemindersPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
