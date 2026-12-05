"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ClientHomeworkListView } from "@/features/trainer/ClientProfileAndHomeworkViews";

function Inner() {
  const params = useParams<{ clientId: string }>();
  return <ClientHomeworkListView clientId={typeof params?.clientId === "string" ? params.clientId : ""} />;
}

export default function ClientHomeworkPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
