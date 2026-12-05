"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { SCActivityFormView } from "@/features/sc/SCActivityFormView";

function Inner() {
  const params = useParams<{ id: string }>();
  return <SCActivityFormView dogId={typeof params?.id === "string" ? params.id : ""} />;
}

export default function NewSCActivityPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
