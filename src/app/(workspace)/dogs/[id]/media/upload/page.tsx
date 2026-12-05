"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { MediaUploadView } from "@/features/media/MediaUploadView";

function Inner() {
  const params = useParams<{ id: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  return <MediaUploadView dogId={dogId} />;
}

export default function DogMediaUploadPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
