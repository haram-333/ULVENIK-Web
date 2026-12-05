"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { CompetitionFormView } from "@/features/sport/SportFormViews";

function NewCompetitionInner() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const sportId = searchParams.get("sportId");
  return <CompetitionFormView dogId={id} initialSportId={sportId} />;
}

export default function NewDogCompetitionPage() {
  return (
    <Suspense fallback={null}>
      <NewCompetitionInner />
    </Suspense>
  );
}
