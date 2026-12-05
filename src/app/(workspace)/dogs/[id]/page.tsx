"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { DogProfileView } from "@/features/dogs/DogProfileView";

function DogProfileRouteInner() {
  const params = useParams<{ id: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  return <DogProfileView dogId={dogId} />;
}

export default function DogProfilePage() {
  return (
    <Suspense fallback={null}>
      <DogProfileRouteInner />
    </Suspense>
  );
}
