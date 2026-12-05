import { Suspense } from "react";
import { ArchivedSmartCollectionsView } from "@/features/timeline/SmartCollectionsViews";

export default function ArchivedSmartCollectionsPage() {
  return (
    <Suspense fallback={null}>
      <ArchivedSmartCollectionsView />
    </Suspense>
  );
}
