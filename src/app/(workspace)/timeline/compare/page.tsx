import { Suspense } from "react";
import { TimelineCompareView } from "@/features/timeline/TimelineCompareView";

export default function TimelineComparePage() {
  return (
    <Suspense fallback={null}>
      <TimelineCompareView />
    </Suspense>
  );
}
