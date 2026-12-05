"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { GoalFormView } from "@/features/goals/GoalFormView";

function Inner() {
  const sp = useSearchParams();
  const dogId = sp.get("dogId");
  return <GoalFormView key={dogId ?? "new"} initialDogId={dogId} />;
}

export default function NewGoalPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
