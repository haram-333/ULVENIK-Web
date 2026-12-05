"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { SCSessionsHistoryView } from "@/features/sc/SCSessionsHistoryView";

function Inner() {
  const params = useParams<{ id: string }>();
  return <SCSessionsHistoryView dogId={typeof params?.id === "string" ? params.id : ""} />;
}

export default function SCSessionsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
