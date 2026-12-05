"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useParams } from "next/navigation";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { CompetitionFormView } from "@/features/sport/SportFormViews";

export default function EditDogCompetitionPage() {
  const { id, competitionId } = useParams<{
    id: string;
    competitionId: string;
  }>();
  const competition = useLiveQuery(async () => {
    const found = await getUlvenikDb().competitions.get(competitionId);
    return found && !found.isDeleted ? found : null;
  }, [competitionId]);

  if (competition === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading competition…
        </p>
      </Container>
    );
  }

  if (!competition) {
    return (
      <Container preset="settings" className="py-8">
        <EmptyState
          icon="calendar"
          title="Competition Not Found"
          description="This competition may have been deleted."
        />
      </Container>
    );
  }

  return <CompetitionFormView dogId={id} existingCompetition={competition} />;
}
