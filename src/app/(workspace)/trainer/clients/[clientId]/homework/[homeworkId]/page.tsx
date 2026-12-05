"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ClientHomeworkDetailsView } from "@/features/trainer/ClientProfileAndHomeworkViews";

function Inner() {
  const params = useParams<{ clientId: string; homeworkId: string }>();
  return (
    <ClientHomeworkDetailsView
      clientId={typeof params?.clientId === "string" ? params.clientId : ""}
      homeworkId={typeof params?.homeworkId === "string" ? params.homeworkId : ""}
    />
  );
}

export default function ClientHomeworkDetailsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
