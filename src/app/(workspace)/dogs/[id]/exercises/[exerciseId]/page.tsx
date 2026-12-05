"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ExerciseDetailsView } from "@/features/training/ExerciseDetailsView";

function Inner() {
  const params = useParams<{ id: string; exerciseId: string }>();
  return (
    <ExerciseDetailsView
      dogId={typeof params?.id === "string" ? params.id : ""}
      exerciseId={typeof params?.exerciseId === "string" ? params.exerciseId : ""}
    />
  );
}

export default function ExerciseDetailsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
