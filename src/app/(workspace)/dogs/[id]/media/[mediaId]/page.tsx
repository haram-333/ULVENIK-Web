"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { MediaViewerView } from "@/features/media/MediaViewerView";

function Inner() {
  const params = useParams<{ id: string; mediaId: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  const mediaId = typeof params?.mediaId === "string" ? params.mediaId : "";
  return <MediaViewerView dogId={dogId} mediaId={mediaId} />;
}

export default function DogMediaViewerPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
