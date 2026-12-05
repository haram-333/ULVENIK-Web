"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ExerciseFormView } from "@/features/training/ExerciseFormView";

function Inner() {
  const params = useParams<{ id: string; skillId: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  const skillId = typeof params?.skillId === "string" ? params.skillId : "";

  const bundle = useLiveQuery(async () => {
    if (!dogId || !skillId) return null;
    const db = getUlvenikDb();
    const [dog, skill] = await Promise.all([
      db.dogs.get(dogId),
      db.skills.get(skillId),
    ]);
    if (!dog || dog.isDeleted || !skill || skill.isDeleted) return null;
    return { dog, skill };
  }, [dogId, skillId]);

  if (bundle === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading skill…
        </p>
      </Container>
    );
  }
  if (!bundle) {
    return (
      <Container preset="settings">
        <EmptyState
          icon="skills"
          title="Skill Not Found"
          description="Cannot add an exercise to a missing skill."
        />
      </Container>
    );
  }
  return <ExerciseFormView dogId={bundle.dog.id} parentSkill={bundle.skill} />;
}

export default function NewExercisePage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
