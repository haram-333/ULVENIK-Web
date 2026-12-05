"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { SkillsLibraryView } from "@/features/training/SkillsLibraryView";

function Inner() {
  const params = useParams<{ id: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  return <SkillsLibraryView dogId={dogId} />;
}

export default function DogSkillsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
