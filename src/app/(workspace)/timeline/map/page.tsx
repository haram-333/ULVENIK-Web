import { Suspense } from "react";
import { TimelineActivityMapView } from "@/features/timeline/TimelineActivityMapView";

export default function TimelineMapPage() {
  return (
    <Suspense fallback={null}>
      <TimelineActivityMapView />
    </Suspense>
  );
}
