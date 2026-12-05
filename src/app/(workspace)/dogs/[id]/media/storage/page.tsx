"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { MediaStorageView } from "@/features/media/MediaFavouritesAndStorageViews";

function Inner() {
  const params = useParams<{ id: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  return <MediaStorageView dogId={dogId} />;
}

export default function DogMediaStoragePage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
