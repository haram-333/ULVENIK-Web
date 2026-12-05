"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { DogTrainingHistoryView } from "@/features/training/DogTrainingHistoryView";

function Inner() {
  const params = useParams<{ id: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  return <DogTrainingHistoryView dogId={dogId} />;
}

export default function DogTrainingHistoryPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
