"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { GoalsDirectoryView } from "@/features/goals/GoalsDirectoryView";

function Inner() {
  const sp = useSearchParams();
  const dogId = sp.get("dogId");
  const status = sp.get("status");
  const initialStatus =
    status === "active" || status === "completed" || status === "overdue"
      ? status
      : "all";

  return (
    <GoalsDirectoryView
      key={`${dogId ?? "all"}-${initialStatus}`}
      initialDogId={dogId}
      initialStatusFilter={initialStatus}
    />
  );
}

export default function GoalsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
