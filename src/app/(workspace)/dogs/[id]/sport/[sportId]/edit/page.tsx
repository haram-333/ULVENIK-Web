"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useParams } from "next/navigation";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { SportFormView } from "@/features/sport/SportFormViews";

export default function EditDogSportPage() {
  const { id, sportId } = useParams<{ id: string; sportId: string }>();
  const sport = useLiveQuery(async () => {
    const found = await getUlvenikDb().sports.get(sportId);
    return found && !found.isDeleted ? found : null;
  }, [sportId]);

  if (sport === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading sport…
        </p>
      </Container>
    );
  }

  if (!sport) {
    return (
      <Container preset="settings" className="py-8">
        <EmptyState
          icon="goals"
          title="Sport Not Found"
          description="This sport may have been deleted."
        />
      </Container>
    );
  }

  return <SportFormView dogId={id} existingSport={sport} />;
}
