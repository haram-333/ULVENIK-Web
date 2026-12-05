"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ClientHomeworkFormView } from "@/features/trainer/ClientProfileAndHomeworkViews";

function Inner() {
  const params = useParams<{ clientId: string }>();
  return <ClientHomeworkFormView clientId={typeof params?.clientId === "string" ? params.clientId : ""} />;
}

export default function NewClientHomeworkPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
