import { Suspense } from "react";
import { TimelineMainView } from "@/features/timeline/TimelineMainView";

export default function TimelinePage() {
  return (
    <Suspense fallback={null}>
      <TimelineMainView />
    </Suspense>
  );
}
