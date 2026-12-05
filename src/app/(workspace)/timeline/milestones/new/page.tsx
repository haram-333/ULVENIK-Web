"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ManualMilestoneFormView } from "@/features/timeline/ManualMilestoneFormView";

function Inner() {
  const sp = useSearchParams();
  return (
    <ManualMilestoneFormView
      initialDogId={sp.get("dogId")}
      initialDate={sp.get("date")}
    />
  );
}

export default function NewMilestonePage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
