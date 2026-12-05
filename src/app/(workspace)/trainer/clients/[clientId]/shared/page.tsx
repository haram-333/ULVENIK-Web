"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ClientSharedRecordsView } from "@/features/trainer/ClientToolsViews";

function Inner() {
  const params = useParams<{ clientId: string }>();
  return <ClientSharedRecordsView clientId={typeof params?.clientId === "string" ? params.clientId : ""} />;
}

export default function ClientSharedRecordsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
