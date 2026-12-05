import { Suspense } from "react";
import { TimelineArchiveView } from "@/features/timeline/TimelineArchiveView";

export default function TimelineArchivePage() {
  return (
    <Suspense fallback={null}>
      <TimelineArchiveView />
    </Suspense>
  );
}
