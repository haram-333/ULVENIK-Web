import { Suspense } from "react";
import { CalendarView } from "@/features/timeline/CalendarView";

export default function CalendarPage() {
  return (
    <Suspense fallback={null}>
      <CalendarView />
    </Suspense>
  );
}
