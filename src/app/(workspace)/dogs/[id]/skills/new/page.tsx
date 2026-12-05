"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { SkillFormView } from "@/features/training/SkillFormView";

function Inner() {
  const params = useParams<{ id: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";

  const dog = useLiveQuery(async () => {
    if (!dogId) return null;
    const found = await getUlvenikDb().dogs.get(dogId);
    return found && !found.isDeleted ? found : null;
  }, [dogId]);

  if (dog === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading…
        </p>
      </Container>
    );
  }
  if (!dog) {
    return (
      <Container preset="settings">
        <EmptyState
          icon="dogs"
          title="Dog Not Found"
          description="Select an active dog before creating a skill."
        />
      </Container>
    );
  }
  return <SkillFormView dog={dog} />;
}

export default function NewSkillPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
