"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ClientAnalyticsView } from "@/features/trainer/ClientToolsViews";

function Inner() {
  const params = useParams<{ clientId: string }>();
  return <ClientAnalyticsView clientId={typeof params?.clientId === "string" ? params.clientId : ""} />;
}

export default function ClientAnalyticsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
