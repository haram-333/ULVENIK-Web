"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { MediaCollectionsHubView } from "@/features/media/MediaCollectionsViews";

function Inner() {
  const params = useParams<{ id: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  return <MediaCollectionsHubView dogId={dogId} />;
}

export default function DogMediaCollectionsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
