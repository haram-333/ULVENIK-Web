"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useParams } from "next/navigation";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ClientHomeworkFormView } from "@/features/trainer/ClientProfileAndHomeworkViews";

export default function EditClientHomeworkPage() {
  const { clientId, homeworkId } = useParams<{
    clientId: string;
    homeworkId: string;
  }>();
  const hw = useLiveQuery(async () => {
    const found = await getUlvenikDb().homeworkAssignments.get(homeworkId);
    return found && !found.isDeleted ? found : null;
  }, [homeworkId]);

  if (hw === undefined) return null;
  if (!hw) {
    return (
      <Container preset="settings" className="py-8">
        <EmptyState
          icon="exercises"
          title="Homework Not Found"
          description="This assignment may have been deleted."
        />
      </Container>
    );
  }

  return <ClientHomeworkFormView clientId={clientId} existingHomework={hw} />;
}
