"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { SportSessionsHistoryView } from "@/features/sport/SportSessionsAndCompetitionsViews";

function Inner() {
  const params = useParams<{ id: string; sportId: string }>();
  return (
    <SportSessionsHistoryView
      dogId={typeof params?.id === "string" ? params.id : ""}
      sportId={typeof params?.sportId === "string" ? params.sportId : ""}
    />
  );
}

export default function SingleSportSessionsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
