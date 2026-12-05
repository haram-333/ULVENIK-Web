import { Suspense } from "react";
import { TimelineFavouritesView } from "@/features/timeline/TimelineFavouritesView";

export default function TimelineFavouritesPage() {
  return (
    <Suspense fallback={null}>
      <TimelineFavouritesView />
    </Suspense>
  );
}
