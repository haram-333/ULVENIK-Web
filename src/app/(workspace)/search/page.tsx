import { Suspense } from "react";
import { GlobalSearchView } from "@/features/search/GlobalSearchView";

export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <GlobalSearchView />
    </Suspense>
  );
}
