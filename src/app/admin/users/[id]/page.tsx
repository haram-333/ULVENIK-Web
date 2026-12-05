"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { AdminUserDetailsView } from "@/admin/components/AdminUsersViews";

function AdminUserDetailsInner() {
  const params = useParams<{ id: string }>();
  const userId =
    typeof params?.id === "string" ? decodeURIComponent(params.id) : "";
  return <AdminUserDetailsView userId={userId} />;
}

export default function AdminUserDetailsPage() {
  return (
    <Suspense fallback={null}>
      <AdminUserDetailsInner />
    </Suspense>
  );
}
