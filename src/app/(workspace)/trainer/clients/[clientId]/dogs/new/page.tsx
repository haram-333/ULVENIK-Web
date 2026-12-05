"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ClientDogFormView } from "@/features/trainer/ClientProfileAndHomeworkViews";

function Inner() {
  const params = useParams<{ clientId: string }>();
  return <ClientDogFormView clientId={typeof params?.clientId === "string" ? params.clientId : ""} />;
}

export default function NewClientDogPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
