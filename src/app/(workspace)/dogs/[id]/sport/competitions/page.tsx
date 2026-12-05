"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { CompetitionsListView } from "@/features/sport/SportSessionsAndCompetitionsViews";

function Inner() {
  const params = useParams<{ id: string }>();
  return <CompetitionsListView dogId={typeof params?.id === "string" ? params.id : ""} />;
}

export default function DogCompetitionsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
