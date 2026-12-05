"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ManualMilestoneDetailsView } from "@/features/timeline/ManualMilestoneDetailsView";

function Inner() {
  const params = useParams<{ milestoneId: string }>();
  const id = typeof params?.milestoneId === "string" ? params.milestoneId : "";
  return <ManualMilestoneDetailsView milestoneId={id} />;
}

export default function MilestoneDetailsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
