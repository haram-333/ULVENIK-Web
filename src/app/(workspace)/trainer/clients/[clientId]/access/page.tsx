"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ClientAccessView } from "@/features/trainer/ClientToolsViews";

function Inner() {
  const params = useParams<{ clientId: string }>();
  return <ClientAccessView clientId={typeof params?.clientId === "string" ? params.clientId : ""} />;
}

export default function ClientAccessPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
