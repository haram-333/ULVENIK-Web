"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { SkillDetailsView } from "@/features/training/SkillDetailsView";

function Inner() {
  const params = useParams<{ id: string; skillId: string }>();
  return (
    <SkillDetailsView
      dogId={typeof params?.id === "string" ? params.id : ""}
      skillId={typeof params?.skillId === "string" ? params.skillId : ""}
    />
  );
}

export default function SkillDetailsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
