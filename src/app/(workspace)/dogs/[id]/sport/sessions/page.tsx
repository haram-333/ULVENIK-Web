"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { SportSessionsHistoryView } from "@/features/sport/SportSessionsAndCompetitionsViews";

function Inner() {
  const params = useParams<{ id: string }>();
  return <SportSessionsHistoryView dogId={typeof params?.id === "string" ? params.id : ""} />;
}

export default function DogSportSessionsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
