"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ClientProfileView } from "@/features/trainer/ClientProfileAndHomeworkViews";

function Inner() {
  const params = useParams<{ clientId: string }>();
  return <ClientProfileView clientId={typeof params?.clientId === "string" ? params.clientId : ""} />;
}

export default function ClientProfilePage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
