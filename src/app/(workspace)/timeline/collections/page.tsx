import { Suspense } from "react";
import { SmartCollectionsHubView } from "@/features/timeline/SmartCollectionsViews";

export default function TimelineCollectionsPage() {
  return (
    <Suspense fallback={null}>
      <SmartCollectionsHubView />
    </Suspense>
  );
}
