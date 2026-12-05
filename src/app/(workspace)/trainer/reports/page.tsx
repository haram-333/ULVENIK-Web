"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { TrainerReportsView } from "@/features/trainer/TrainerReportsView";

function ReportsInner() {
  const sp = useSearchParams();
  return <TrainerReportsView initialClientId={sp.get("clientId")} />;
}

export default function TrainerReportsPage() {
  return (
    <Suspense fallback={null}>
      <ReportsInner />
    </Suspense>
  );
}
