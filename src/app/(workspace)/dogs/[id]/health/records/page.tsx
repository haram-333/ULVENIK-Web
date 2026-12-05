"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import type { HealthCategory } from "@/core/db/schema";
import { HEALTH_CATEGORY_MAP } from "@/core/domain/health";
import { HealthRecordsHubView } from "@/features/health/HealthRecordsHubView";

function Inner() {
  const params = useParams<{ id: string }>();
  const sp = useSearchParams();
  const dogId = typeof params?.id === "string" ? params.id : "";
  const rawCat = sp.get("category");
  const activeCategory: HealthCategory | null =
    rawCat && rawCat in HEALTH_CATEGORY_MAP ? (rawCat as HealthCategory) : null;

  return (
    <HealthRecordsHubView dogId={dogId} activeCategory={activeCategory} />
  );
}

export default function HealthRecordsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
