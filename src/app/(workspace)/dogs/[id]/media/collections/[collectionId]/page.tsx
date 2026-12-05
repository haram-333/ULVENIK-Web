"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { MediaCollectionDetailView } from "@/features/media/MediaCollectionsViews";

function Inner() {
  const params = useParams<{ id: string; collectionId: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  const colId = typeof params?.collectionId === "string" ? params.collectionId : "";
  return <MediaCollectionDetailView dogId={dogId} collectionId={colId} />;
}

export default function DogMediaCollectionDetailPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
