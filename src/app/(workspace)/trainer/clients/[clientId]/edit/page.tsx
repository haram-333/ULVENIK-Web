"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useParams } from "next/navigation";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ClientFormView } from "@/features/trainer/ClientsDirectoryView";

export default function EditClientPage() {
  const { clientId } = useParams<{ clientId: string }>();
  const client = useLiveQuery(async () => {
    const found = await getUlvenikDb().clientRelations.get(clientId);
    return found && !found.isDeleted ? found : null;
  }, [clientId]);

  if (client === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading client…
        </p>
      </Container>
    );
  }

  if (!client) {
    return (
      <Container preset="settings" className="py-8">
        <EmptyState
          icon="dogs"
          title="Client Not Found"
          description="This client profile may have been deleted."
        />
      </Container>
    );
  }

  return <ClientFormView existingClient={client} />;
}
