"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { GoalFormView } from "@/features/goals/GoalFormView";

function Inner() {
  const params = useParams<{ goalId: string }>();
  const goalId = typeof params?.goalId === "string" ? params.goalId : "";

  const goal = useLiveQuery(async () => {
    const found = await getUlvenikDb().goals.get(goalId);
    return found && !found.isDeleted ? found : null;
  }, [goalId]);

  if (goal === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading goal…
        </p>
      </Container>
    );
  }

  if (!goal) {
    return (
      <Container preset="settings">
        <EmptyState
          icon="goals"
          title="Goal Not Found"
          description="This goal may have been deleted."
        />
      </Container>
    );
  }

  return <GoalFormView key={goal.id} existingGoal={goal} />;
}

export default function EditGoalPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
