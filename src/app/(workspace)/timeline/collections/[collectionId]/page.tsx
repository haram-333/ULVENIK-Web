"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { SmartCollectionDetailsView } from "@/features/timeline/SmartCollectionsViews";

function Inner() {
  const params = useParams<{ collectionId: string }>();
  const id = typeof params?.collectionId === "string" ? params.collectionId : "";
  return <SmartCollectionDetailsView collectionId={id} />;
}

export default function SmartCollectionDetailsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
