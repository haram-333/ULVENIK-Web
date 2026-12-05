import { Suspense } from "react";
import { NotificationsInboxView } from "@/features/notifications/NotificationsInboxView";

export default function NotificationsPage() {
  return (
    <Suspense fallback={null}>
      <NotificationsInboxView />
    </Suspense>
  );
}
