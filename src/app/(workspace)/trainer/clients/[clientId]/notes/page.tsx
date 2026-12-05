"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ClientPrivateNotesView } from "@/features/trainer/ClientToolsViews";

function Inner() {
  const params = useParams<{ clientId: string }>();
  return <ClientPrivateNotesView clientId={typeof params?.clientId === "string" ? params.clientId : ""} />;
}

export default function ClientNotesPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
