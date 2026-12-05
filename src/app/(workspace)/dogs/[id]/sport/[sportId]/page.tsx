"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { IndividualSportView } from "@/features/sport/IndividualSportView";

function Inner() {
  const params = useParams<{ id: string; sportId: string }>();
  return (
    <IndividualSportView
      dogId={typeof params?.id === "string" ? params.id : ""}
      sportId={typeof params?.sportId === "string" ? params.sportId : ""}
    />
  );
}

export default function IndividualDogSportPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
