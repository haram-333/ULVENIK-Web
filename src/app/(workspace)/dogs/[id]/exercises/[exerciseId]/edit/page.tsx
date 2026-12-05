"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ExerciseFormView } from "@/features/training/ExerciseFormView";

function Inner() {
  const params = useParams<{ id: string; exerciseId: string }>();
  const dogId = typeof params?.id === "string" ? params.id : "";
  const exerciseId =
    typeof params?.exerciseId === "string" ? params.exerciseId : "";

  const bundle = useLiveQuery(async () => {
    if (!dogId || !exerciseId) return null;
    const db = getUlvenikDb();
    const [dog, exercise] = await Promise.all([
      db.dogs.get(dogId),
      db.exercises.get(exerciseId),
    ]);
    if (!dog || dog.isDeleted || !exercise || exercise.isDeleted) return null;
    const skill = await db.skills.get(exercise.skillId);
    if (!skill || skill.isDeleted) return null;
    return { dog, exercise, skill };
  }, [dogId, exerciseId]);

  if (bundle === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading exercise…
        </p>
      </Container>
    );
  }
  if (!bundle) {
    return (
      <Container preset="settings">
        <EmptyState
          icon="exercises"
          title="Exercise Not Found"
          description="This exercise may have been deleted."
        />
      </Container>
    );
  }
  return (
    <ExerciseFormView
      key={bundle.exercise.id}
      dogId={bundle.dog.id}
      parentSkill={bundle.skill}
      existingExercise={bundle.exercise}
    />
  );
}

export default function EditExercisePage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
