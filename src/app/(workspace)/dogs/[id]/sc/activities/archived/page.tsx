"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { SCActivitiesLibraryView } from "@/features/sc/SCActivitiesLibraryView";

function Inner() {
  const params = useParams<{ id: string }>();
  return (
    <SCActivitiesLibraryView
      dogId={typeof params?.id === "string" ? params.id : ""}
      archivedOnly
    />
  );
}

export default function ArchivedSCActivitiesPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
