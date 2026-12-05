"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { RecordSessionView } from "@/features/sessions/RecordSessionView";

function EditSessionRouteInner() {
  const params = useParams<{ id: string }>();
  const sessionId = typeof params?.id === "string" ? params.id : "";

  const session = useLiveQuery(async () => {
    if (!sessionId) return null;
    const found = await getUlvenikDb().sessions.get(sessionId);
    return found && !found.isDeleted ? found : null;
  }, [sessionId]);

  if (session === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading session…
        </p>
      </Container>
    );
  }

  if (session === null) {
    return (
      <Container preset="settings" className="space-y-6">
        <EmptyState
          icon="training"
          title="Session Not Found"
          description="This session record may have been deleted."
          action={
            <Link
              href="/training"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Back to Training
            </Link>
          }
        />
      </Container>
    );
  }

  return <RecordSessionView key={session.id} existingSession={session} />;
}

export default function EditSessionPage() {
  return (
    <Suspense fallback={null}>
      <EditSessionRouteInner />
    </Suspense>
  );
}
