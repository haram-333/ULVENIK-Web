"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { SessionCategory } from "@/core/db/schema";
import { Container } from "@/design-system/components/Container";
import { RecordSessionView } from "@/features/sessions/RecordSessionView";

function NewSessionRouteInner() {
  const searchParams = useSearchParams();
  const draftId = searchParams.get("draftId");
  const dogId = searchParams.get("dogId");
  const rawCategory = searchParams.get("category");
  const category: SessionCategory =
    rawCategory === "sc"
      ? "sc"
      : rawCategory === "sport"
        ? "sport"
        : "training";
  const skillId = searchParams.get("skillId");
  const exerciseId = searchParams.get("exerciseId");
  const activityId = searchParams.get("activityId");
  const sportId = searchParams.get("sportId");
  const initialDate = searchParams.get("date");

  const draft = useLiveQuery(async () => {
    if (!draftId) return null;
    const found = await getUlvenikDb().sessions.get(draftId);
    return found && !found.isDeleted ? found : null;
  }, [draftId]);

  if (draftId && draft === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading draft…
        </p>
      </Container>
    );
  }

  return (
    <RecordSessionView
      key={draft?.id ?? `${category}-${dogId ?? "any"}-${skillId ?? ""}-${exerciseId ?? ""}-${activityId ?? ""}-${sportId ?? ""}-${initialDate ?? ""}`}
      existingSession={draft ?? null}
      initialCategory={draft?.category ?? category}
      initialDogId={draft?.dogId ?? dogId}
      initialSkillId={skillId}
      initialExerciseId={exerciseId}
      initialActivityId={activityId}
      initialSportId={sportId}
      initialDate={initialDate}
    />
  );
}

export default function NewSessionPage() {
  return (
    <Suspense fallback={null}>
      <NewSessionRouteInner />
    </Suspense>
  );
}
