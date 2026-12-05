"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { Suspense, useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { Button } from "@/design-system/components/Button";
import { Container } from "@/design-system/components/Container";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import {
  HomeWidgetsDisplay,
  HomeWidgetsEditorModal,
} from "@/features/home/HomeWidgetsManager";

function TimelineWidgetsInner() {
  const accountCtx = useActiveAccountContext();
  const [editorOpen, setEditorOpen] = useState(false);

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dogs, sessions, healthRecords, reminders, goals, mediaItems, widgets] =
      await Promise.all([
        db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
        db.sessions.filter((s) => !s.isDeleted).toArray(),
        db.healthRecords.filter((h) => !h.isDeleted).toArray(),
        db.healthReminders.filter((r) => !r.isDeleted).toArray(),
        db.goals.filter((g) => !g.isDeleted).toArray(),
        db.mediaItems.filter((m) => !m.isDeleted).toArray(),
        db.homeWidgets
          .filter((w) => !w.isDeleted && w.ownerUserId === accountCtx.ownerUserId)
          .sortBy("orderIndex"),
      ]);

    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      sessions,
      healthRecords,
      reminders,
      goals,
      mediaItems,
      widgets,
      todayYmd: new Date().toISOString().slice(0, 10),
    };
  }, [accountCtx.ownerUserId]);

  if (!snapshot) {
    return (
      <Container preset="workspace" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading widgets…
        </p>
      </Container>
    );
  }

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={APP_ROUTES.timeline}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back to Timeline
        </Link>
        <Link href={APP_ROUTES.home}>
          <Button variant="secondary">Go to Home</Button>
        </Link>
      </div>

      <SectionHeader
        eyebrow="In-App Panels"
        title="Home Widgets"
        subtitle="Choose which panels appear on your Home page."
        action={
          <Button type="button" onClick={() => setEditorOpen(true)}>
            Edit Home Layout
          </Button>
        }
      />

      <HomeWidgetsDisplay
        widgets={snapshot.widgets}
        dogs={snapshot.dogs}
        sessions={snapshot.sessions}
        healthRecords={snapshot.healthRecords}
        reminders={snapshot.reminders}
        goals={snapshot.goals}
        mediaItems={snapshot.mediaItems}
        todayYmd={snapshot.todayYmd}
        onOpenEditor={() => setEditorOpen(true)}
      />

      <HomeWidgetsEditorModal
        key={snapshot.widgets.map((w) => w.id).join(",")}
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        savedWidgets={snapshot.widgets}
        dogs={snapshot.dogs}
        accountCtx={accountCtx}
      />
    </Container>
  );
}

export default function TimelineWidgetsPage() {
  return (
    <Suspense fallback={null}>
      <TimelineWidgetsInner />
    </Suspense>
  );
}
