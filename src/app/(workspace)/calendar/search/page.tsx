import { Suspense } from "react";
import { CalendarSearchView } from "@/features/timeline/CalendarView";

export default function CalendarSearchPage() {
  return (
    <Suspense fallback={null}>
      <CalendarSearchView />
    </Suspense>
  );
}
