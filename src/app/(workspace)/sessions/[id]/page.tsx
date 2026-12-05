"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { SessionDetailsView } from "@/features/sessions/SessionDetailsView";

function SessionDetailsRouteInner() {
  const params = useParams<{ id: string }>();
  const sessionId = typeof params?.id === "string" ? params.id : "";
  return <SessionDetailsView sessionId={sessionId} />;
}

export default function SessionDetailsPage() {
  return (
    <Suspense fallback={null}>
      <SessionDetailsRouteInner />
    </Suspense>
  );
}
