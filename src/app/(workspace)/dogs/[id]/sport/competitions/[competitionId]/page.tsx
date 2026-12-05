"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { CompetitionDetailsView } from "@/features/sport/SportSessionsAndCompetitionsViews";

function Inner() {
  const params = useParams<{ id: string; competitionId: string }>();
  return (
    <CompetitionDetailsView
      dogId={typeof params?.id === "string" ? params.id : ""}
      competitionId={typeof params?.competitionId === "string" ? params.competitionId : ""}
    />
  );
}

export default function DogCompetitionDetailsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
