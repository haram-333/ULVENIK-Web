import { Suspense } from "react";
import { TimelineMemoriesView } from "@/features/timeline/TimelineMemoriesView";

export default function TimelineMemoriesPage() {
  return (
    <Suspense fallback={null}>
      <TimelineMemoriesView />
    </Suspense>
  );
}
