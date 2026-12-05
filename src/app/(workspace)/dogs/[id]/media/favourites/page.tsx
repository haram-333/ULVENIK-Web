"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { MediaFavouritesView } from "@/features/media/MediaFavouritesAndStorageViews";

function Inner() {
  const params = useParams<{ id: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  return <MediaFavouritesView dogId={dogId} />;
}

export default function DogMediaFavouritesPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
