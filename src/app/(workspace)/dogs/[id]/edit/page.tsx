"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { DogFormView } from "@/features/dogs/DogFormView";

function EditDogRouteInner() {
  const params = useParams<{ id: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";

  const dog = useLiveQuery(async () => {
    if (!dogId) return null;
    const found = await getUlvenikDb().dogs.get(dogId);
    return found && !found.isDeleted ? found : null;
  }, [dogId]);

  if (dog === undefined) {
    return (
      <Container preset="workspace" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading dog profile…
        </p>
      </Container>
    );
  }

  if (dog === null) {
    return (
      <Container preset="workspace" className="space-y-6">
        <EmptyState
          icon="dogs"
          title="Dog Not Found"
          description="This profile may have been deleted."
          action={
            <Link
              href="/dogs"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Back to Dogs
            </Link>
          }
        />
      </Container>
    );
  }

  return <DogFormView key={dog.id} existingDog={dog} />;
}

export default function EditDogPage() {
  return (
    <Suspense fallback={null}>
      <EditDogRouteInner />
    </Suspense>
  );
}
