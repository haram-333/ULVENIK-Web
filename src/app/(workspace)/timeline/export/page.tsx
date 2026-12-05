import { Suspense } from "react";
import { TimelineExportView } from "@/features/timeline/TimelineExportView";

export default function TimelineExportPage() {
  return (
    <Suspense fallback={null}>
      <TimelineExportView />
    </Suspense>
  );
}
