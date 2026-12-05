"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ArchivedSportsView } from "@/features/sport/SportFormViews";

function Inner() {
  const params = useParams<{ id: string }>();
  return <ArchivedSportsView dogId={typeof params?.id === "string" ? params.id : ""} />;
}

export default function ArchivedDogSportsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
