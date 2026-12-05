"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { SCActivityDetailsView } from "@/features/sc/SCActivityDetailsView";

function Inner() {
  const params = useParams<{ id: string; activityId: string }>();
  return (
    <SCActivityDetailsView
      dogId={typeof params?.id === "string" ? params.id : ""}
      activityId={typeof params?.activityId === "string" ? params.activityId : ""}
    />
  );
}

export default function SCActivityDetailsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
