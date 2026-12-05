"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { SportFormView } from "@/features/sport/SportFormViews";

function Inner() {
  const params = useParams<{ id: string }>();
  return <SportFormView dogId={typeof params?.id === "string" ? params.id : ""} />;
}

export default function NewDogSportPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
