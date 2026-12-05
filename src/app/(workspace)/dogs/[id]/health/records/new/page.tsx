"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import type { HealthCategory, ReproductiveArea } from "@/core/db/schema";
import { HEALTH_CATEGORY_MAP } from "@/core/domain/health";
import { HealthRecordFormView } from "@/features/health/HealthRecordFormView";

function Inner() {
  const params = useParams<{ id: string }>();
  const sp = useSearchParams();
  const dogId = typeof params?.id === "string" ? params.id : "";
  const rawCat = sp.get("category");
  const initialCategory: HealthCategory =
    rawCat && rawCat in HEALTH_CATEGORY_MAP
      ? (rawCat as HealthCategory)
      : "weight";
  const subType = sp.get("subType");
  const repro = sp.get("reproductiveArea") as ReproductiveArea | null;
  const initialDate = sp.get("date");

  return (
    <HealthRecordFormView
      key={`${dogId}-${initialCategory}-${subType ?? ""}-${initialDate ?? ""}`}
      dogId={dogId}
      initialCategory={initialCategory}
      initialSubType={subType}
      initialReproductiveArea={repro}
      initialDate={initialDate}
    />
  );
}

export default function NewHealthRecordPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
