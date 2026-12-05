"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { GoalDetailsView } from "@/features/goals/GoalDetailsView";

function Inner() {
  const params = useParams<{ goalId: string }>();
  const goalId = typeof params?.goalId === "string" ? params.goalId : "";
  return <GoalDetailsView goalId={goalId} />;
}

export default function GoalDetailsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
