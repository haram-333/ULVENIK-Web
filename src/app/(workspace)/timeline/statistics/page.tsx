import { Suspense } from "react";
import { TimelineStatisticsView } from "@/features/timeline/TimelineStatisticsView";

export default function TimelineStatisticsPage() {
  return (
    <Suspense fallback={null}>
      <TimelineStatisticsView />
    </Suspense>
  );
}
