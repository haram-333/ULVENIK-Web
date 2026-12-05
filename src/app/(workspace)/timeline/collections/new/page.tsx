import { Suspense } from "react";
import { CreateSmartCollectionView } from "@/features/timeline/SmartCollectionsViews";

export default function NewSmartCollectionPage() {
  return (
    <Suspense fallback={null}>
      <CreateSmartCollectionView />
    </Suspense>
  );
}
