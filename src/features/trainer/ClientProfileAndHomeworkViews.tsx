"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  DogSex,
  GoalPriority,
  HomeworkRecord,
} from "@/core/db/schema";
import { formatRegionalDate } from "@/core/domain/datetime";
import {
  formatPermissionPresetLabel,
  resolveEligibleClientDogs,
  resolveHomeworkTimingState,
} from "@/core/domain/trainer";
import { hasSportPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  addDogForClient,
  archiveClientRelation,
  archiveHomework,
  softDeleteHomework,
  togglePinClient,
  updateHomeworkStatus,
  upsertHomework,
} from "@/core/repositories/trainer-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "@/features/dogs/DogPhoto";
import { PinIconSvg, TrainerPackGate } from "./TrainerPackGate";

/**
 * Client Profile (`/trainer/clients/[clientId]`):
 * Strictly preserves actual client dogs, actual client-since date, real counts,
 * separated action flows (Assign Homework, Record Session prompt for client dogs,
 * Private Notes, Trainer Access, Shared Records, Client Progress, Trainer Reports).
 */
export function ClientProfileView({ clientId }: { readonly clientId: string }) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const sportEnabled = hasSportPack(accountCtx.entitlements);
  const dateFmt = accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY";
  const tzIana = accountCtx.account?.regional.timeZoneIana ?? "UTC";

  const [recordSessionOpen, setRecordSessionOpen] = useState(false);
  const [selectedSessionDogId, setSelectedSessionDogId] = useState<string>("");

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [client, dogs, sessions, goals, homework, notes, sharedRecords] =
      await Promise.all([
        db.clientRelations.get(clientId),
        db.dogs.filter((d) => !d.isDeleted).toArray(),
        db.sessions.filter((s) => !s.isDeleted && !s.isDraft && !s.isScheduled).toArray(),
        db.goals.filter((g) => !g.isDeleted && !g.isArchived).toArray(),
        db.homeworkAssignments
          .where("clientId")
          .equals(clientId)
          .filter((h) => !h.isDeleted && !h.isArchived)
          .toArray(),
        db.trainerNotes
          .where("clientId")
          .equals(clientId)
          .filter((n) => !n.isDeleted)
          .toArray(),
        db.sharedRecords
          .where("clientId")
          .equals(clientId)
          .filter((s) => !s.isDeleted && s.shareStatus !== "revoked")
          .toArray(),
      ]);
    return {
      client: client && !client.isDeleted ? client : null,
      dogs,
      sessions,
      goals,
      homework,
      notes,
      sharedRecords,
    };
  }, [clientId]);

  if (bundle === undefined) {
    return (
      <TrainerPackGate>
        <Container preset="workspace" className="py-12">
          <p className="font-inter text-[13px] text-[var(--text-muted)]">
            Loading client profile…
          </p>
        </Container>
      </TrainerPackGate>
    );
  }

  if (!bundle.client) {
    return (
      <TrainerPackGate>
        <Container preset="settings" className="space-y-6">
          <EmptyState
            icon="dogs"
            title="Client Not Found"
            description="This client may have been deleted."
            action={
              <Link href="/trainer/clients">
                <Button>Back to My Clients</Button>
              </Link>
            }
          />
        </Container>
      </TrainerPackGate>
    );
  }

  const { client, dogs, sessions, goals, homework, notes, sharedRecords } = bundle;
  const clientDogs = resolveEligibleClientDogs(client, dogs);
  const clientDogIds = new Set(clientDogs.map((d) => d.id));
  const clientSessionsCount = sessions.filter((s) => clientDogIds.has(s.dogId)).length;
  const activeGoalsCount = goals.filter(
    (g) => clientDogIds.has(g.dogId) && !g.completedAtIso,
  ).length;
  const openHwCount = homework.filter(
    (h) => !h.isDraft && h.progressStatus !== "completed",
  ).length;
  const effectiveSessionDogId = clientDogs.some(
    (d) => d.id === selectedSessionDogId,
  )
    ? selectedSessionDogId
    : (clientDogs[0]?.id ?? "");

  return (
    <TrainerPackGate>
      <Container preset="workspace" className="space-y-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/trainer/clients"
              aria-label="Back to My Clients"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.back" size={18} />
            </Link>
            <div>
              <p className="font-inter text-[12px] text-[var(--accent-mint)]">
                Client since{" "}
                {formatRegionalDate(
                  client.clientSinceIso ?? client.createdAt,
                  dateFmt,
                  tzIana,
                )}
              </p>
              <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
                {client.clientName}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() =>
                togglePinClient(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  client.id,
                )
              }
            >
              <PinIconSvg pinned={client.isPinned} size={14} className="mr-1.5 inline" />
              {client.isPinned ? "Pinned" : "Pin Client"}
            </Button>
            <Link href={`/trainer/clients/${client.id}/edit` as Route}>
              <Button variant="secondary" actionIcon="action.edit">
                Edit Client
              </Button>
            </Link>
            <Button
              variant="secondary"
              onClick={async () => {
                await archiveClientRelation(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  client.id,
                  !client.isArchived,
                );
                if (!client.isArchived) {
                  router.push("/trainer/clients");
                }
              }}
            >
              {client.isArchived ? "Restore Client" : "Archive Client"}
            </Button>
          </div>
        </div>

        {/* Contact & Status Summary (strictly non-fabricated real fields) */}
        <Card padding="lg" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Status &amp; Access
            </p>
            <p className="mt-1 font-inter text-[14px] font-semibold">
              {(client.relationshipStatus ?? "active") === "active" ? "Active" : "Inactive"} ·{" "}
              {client.invitationStatus === "connected"
                ? "Connected"
                : client.invitationStatus === "pending"
                  ? "Invitation Pending"
                  : "Not Invited"}
            </p>
            <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
              Permission preset: {formatPermissionPresetLabel(client.permissions.preset)}
            </p>
          </div>
          <div>
            <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Contact
            </p>
            <p className="mt-1 font-inter text-[13px] text-[var(--text-secondary)]">
              {client.clientEmail || "No email saved"}
            </p>
            {client.phone ? (
              <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                {client.phone}
              </p>
            ) : null}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2">
              <p className="font-barlow text-[20px] font-bold">{clientDogs.length}</p>
              <p className="font-inter text-[10px] text-[var(--text-muted)]">Dogs</p>
            </div>
            <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2">
              <p className="font-barlow text-[20px] font-bold">{clientSessionsCount}</p>
              <p className="font-inter text-[10px] text-[var(--text-muted)]">Sessions</p>
            </div>
            <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2">
              <p className="font-barlow text-[20px] font-bold">{openHwCount}</p>
              <p className="font-inter text-[10px] text-[var(--text-muted)]">Open HW</p>
            </div>
          </div>
        </Card>

        {/* Client Dogs */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Client Dogs ({clientDogs.length})
            </h2>
            <Link href={`/trainer/clients/${client.id}/dogs/new` as Route}>
              <Button variant="secondary" actionIcon="action.add">
                Add Client Dog
              </Button>
            </Link>
          </div>

          {clientDogs.length === 0 ? (
            <EmptyState
              icon="dogs"
              title="No Client Dogs Linked Yet"
              description="Add a dog under Client Dogs to record sessions, assign homework and track progress for this client."
              action={
                <Link href={`/trainer/clients/${client.id}/dogs/new` as Route}>
                  <Button actionIcon="action.add">Add Client Dog</Button>
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {clientDogs.map((d) => (
                <Link key={d.id} href={`/dogs/${d.id}` as Route} className="block">
                  <Card interactive className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <DogPhoto
                        mediaId={d.thumbnailMediaId ?? d.coverMediaId}
                        alt={d.name}
                        className="h-12 w-12 shrink-0 rounded-[12px]"
                        iconSize={20}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-barlow text-[20px] font-bold uppercase tracking-[0.03em]">
                          {d.name}
                        </p>
                        <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                          {d.breed || "Mixed"}
                        </p>
                      </div>
                    </div>
                    <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Client Workspace Tools */}
        <section className="space-y-3">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Client Tools
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <button
              type="button"
              disabled={clientDogs.length === 0}
              onClick={() => setRecordSessionOpen(true)}
              className="text-left disabled:opacity-50"
            >
              <Card interactive className="h-full space-y-1">
                <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em] text-[var(--accent-mint)]">
                  Record Session
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  {clientDogs.length === 0
                    ? "Add a client dog first to log sessions."
                    : "Choose Training, S&C or Sport for an eligible client dog."}
                </p>
              </Card>
            </button>

            <Link href={`/trainer/clients/${client.id}/homework` as Route} className="block">
              <Card interactive className="h-full space-y-1">
                <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em]">
                  Homework ({homework.length})
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  {openHwCount} open · View, assign or review client tasks.
                </p>
              </Card>
            </Link>

            <Link
              href={
                (clientDogs[0]
                  ? `/goals/new?dogId=${clientDogs[0].id}`
                  : "/goals") as Route
              }
              className="block"
            >
              <Card interactive className="h-full space-y-1">
                <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em]">
                  Client Goals ({activeGoalsCount})
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  Assign or review measurable &amp; milestone targets.
                </p>
              </Card>
            </Link>

            <Link href={`/trainer/clients/${client.id}/notes` as Route} className="block">
              <Card interactive className="h-full space-y-1">
                <p className="flex items-center gap-2 font-barlow text-[18px] font-bold uppercase tracking-[0.03em]">
                  <UlvenikIcon action="trainer.notes" size={18} className="text-[var(--accent-mint)]" />
                  <span>Private Trainer Notes ({notes.length})</span>
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  Locked strictly trainer-private; excluded from sharing &amp; exports.
                </p>
              </Card>
            </Link>

            <Link href={`/trainer/clients/${client.id}/access` as Route} className="block">
              <Card interactive className="h-full space-y-1">
                <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em]">
                  Trainer Access &amp; Permissions
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  Preset: {formatPermissionPresetLabel(client.permissions.preset)}
                </p>
              </Card>
            </Link>

            <Link href={`/trainer/clients/${client.id}/shared` as Route} className="block">
              <Card interactive className="h-full space-y-1">
                <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em]">
                  Shared Records ({sharedRecords.length})
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  Manage individual shared records and sharing history.
                </p>
              </Card>
            </Link>

            <Link href={`/trainer/clients/${client.id}/analytics` as Route} className="block">
              <Card interactive className="h-full space-y-1">
                <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em]">
                  Client Progress &amp; Analytics
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  Training, S&amp;C &amp; consistency analytics for this client&apos;s dogs.
                </p>
              </Card>
            </Link>

            <Link href={`/trainer/reports?clientId=${client.id}` as Route} className="block">
              <Card interactive className="h-full space-y-1">
                <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em]">
                  Trainer Reports
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  Build, preview and export PDF reports for {client.clientName}.
                </p>
              </Card>
            </Link>
          </div>
        </section>

        {/* Record Session Scoped to Eligible Client Dog */}
        <ResponsiveModalOrSheet
          open={recordSessionOpen}
          onClose={() => setRecordSessionOpen(false)}
          title="Record Client Dog Session"
        >
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Select Client Dog
              </label>
              <select
                value={effectiveSessionDogId}
                onChange={(e) => setSelectedSessionDogId(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
              >
                {clientDogs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.breed || "Mixed"})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Link
                href={`/sessions/new?category=training&dogId=${effectiveSessionDogId}` as Route}
                onClick={() => setRecordSessionOpen(false)}
                className="flex min-h-[48px] items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
              >
                <span>Training Session</span>
                <UlvenikIcon action="action.details" size={16} />
              </Link>
              <Link
                href={`/sessions/new?category=sc&dogId=${effectiveSessionDogId}` as Route}
                onClick={() => setRecordSessionOpen(false)}
                className="flex min-h-[48px] items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
              >
                <span>Strength &amp; Conditioning Session</span>
                <UlvenikIcon action="action.details" size={16} />
              </Link>
              {sportEnabled ? (
                <Link
                  href={`/sessions/new?category=sport&dogId=${effectiveSessionDogId}` as Route}
                  onClick={() => setRecordSessionOpen(false)}
                  className="flex min-h-[48px] items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
                >
                  <span>Sport Session</span>
                  <UlvenikIcon action="action.details" size={16} />
                </Link>
              ) : null}
            </div>
          </div>
        </ResponsiveModalOrSheet>
      </Container>
    </TrainerPackGate>
  );
}

export function ClientDogFormView({ clientId }: { readonly clientId: string }) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const [name, setName] = useState("");
  const [breed, setBreed] = useState("");
  const [sex, setSex] = useState<DogSex>("male");
  const [dob, setDob] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await addDogForClient(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          clientId,
          name: name.trim(),
          breed: breed.trim() || "Mixed",
          sex,
          dateOfBirthIso: dob || null,
        },
      );
      router.replace(`/trainer/clients/${clientId}` as Route);
    } finally {
      setSaving(false);
    }
  };

  return (
    <TrainerPackGate>
      <Container preset="settings" className="space-y-6 pb-12">
        <div className="flex items-center justify-between gap-3">
          <Link
            href={`/trainer/clients/${clientId}` as Route}
            className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px]"
          >
            Cancel
          </Link>
          <h1 className="font-barlow text-[26px] font-extrabold uppercase leading-none">
            Add Client Dog
          </h1>
          <span className="w-16" aria-hidden="true" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <Card padding="lg" className="space-y-4">
            <p className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-inter text-[12px] text-[var(--text-secondary)]">
              Created strictly under <strong>Client Dogs</strong> and linked directly to this client.
            </p>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Dog Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Breed (Optional)
                </label>
                <input
                  type="text"
                  value={breed}
                  onChange={(e) => setBreed(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Sex
                </label>
                <select
                  value={sex}
                  onChange={(e) => setSex(e.target.value as DogSex)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="unknown">Unknown</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Date of Birth (Optional)
              </label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
              />
            </div>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" disabled={!name.trim() || saving} actionIcon="action.save">
              Save Client Dog
            </Button>
          </div>
        </form>
      </Container>
    </TrainerPackGate>
  );
}

/**
 * Homework List (`/trainer/clients/[clientId]/homework`):
 * IMPORTANT: Clicking a homework row opens Homework Details (NEVER toggles completion!).
 */
export function ClientHomeworkListView({ clientId }: { readonly clientId: string }) {
  const [statusFilter, setStatusFilter] = useState<string>("active");
  const [searchQuery, setSearchQuery] = useState("");

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [client, dogs, homework] = await Promise.all([
      db.clientRelations.get(clientId),
      db.dogs.filter((d) => !d.isDeleted).toArray(),
      db.homeworkAssignments
        .where("clientId")
        .equals(clientId)
        .filter((h) => !h.isDeleted)
        .toArray(),
    ]);
    return {
      client: client ?? null,
      dogs,
      homework: homework.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  }, [clientId]);

  const dogMap = new Map((bundle?.dogs ?? []).map((d) => [d.id, d.name]));
  const q = searchQuery.trim().toLowerCase();

  const items = (bundle?.homework ?? []).filter((hw) => {
    if (statusFilter === "archived") return hw.isArchived;
    if (hw.isArchived) return false;
    if (statusFilter === "drafts") return hw.isDraft;
    if (hw.isDraft && statusFilter !== "all") return false;
    if (statusFilter === "active") return hw.progressStatus !== "completed";
    if (statusFilter === "awaiting_review") return hw.progressStatus === "awaiting_review";
    if (statusFilter === "completed") return hw.progressStatus === "completed";
    if (q) {
      return (
        hw.title.toLowerCase().includes(q) ||
        hw.instructions.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <TrainerPackGate>
      <Container preset="workspace" className="space-y-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href={`/trainer/clients/${clientId}` as Route}
              aria-label="Back to Client Profile"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
            >
              <UlvenikIcon action="action.back" size={18} />
            </Link>
            <div>
              <p className="font-inter text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent-mint)]">
                {bundle?.client?.clientName ?? "Client"}
              </p>
              <h1 className="font-barlow text-[26px] font-extrabold uppercase leading-none sm:text-[32px]">
                Homework
              </h1>
            </div>
          </div>

          <Link href={`/trainer/clients/${clientId}/homework/new` as Route}>
            <Button actionIcon="action.add">Assign Homework</Button>
          </Link>
        </div>

        <div className="flex flex-wrap gap-3">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search homework…"
            className="min-h-[42px] min-w-[200px] flex-1 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px]"
          />
          <select
            value={statusFilter}
            aria-label="Filter homework"
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[42px] rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
          >
            <option value="active">Active &amp; Assigned</option>
            <option value="awaiting_review">Awaiting Review</option>
            <option value="completed">Completed</option>
            <option value="drafts">Drafts</option>
            <option value="archived">Archived</option>
            <option value="all">All Active + Drafts</option>
          </select>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon="exercises"
            title="No Homework Yet"
            description="Assign structured exercises and home tasks scoped directly to this client's dogs."
            action={
              <Link href={`/trainer/clients/${clientId}/homework/new` as Route}>
                <Button actionIcon="action.add">Assign Homework</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {items.map((hw) => {
              const timing = resolveHomeworkTimingState(hw);
              return (
                <Link
                  key={hw.id}
                  href={`/trainer/clients/${clientId}/homework/${hw.id}` as Route}
                  className="block"
                >
                  <Card interactive className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-inter text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                          {timing.label}
                        </span>
                        {timing.isOverdue ? (
                          <span className="rounded-[6px] border border-[#B45353]/40 bg-[#B45353]/12 px-2 py-0.5 font-inter text-[10px] font-semibold uppercase text-[var(--danger-text)]">
                            Past Due
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 truncate font-inter text-[15px] font-semibold">
                        {hw.title}
                      </p>
                      <p className="font-inter text-[12px] text-[var(--text-muted)]">
                        {dogMap.get(hw.dogId) ?? "Client Dog"}
                        {hw.dueDateIso
                          ? ` · Due ${formatRegionalDate(hw.dueDateIso, "DD/MM/YYYY", "UTC")}`
                          : ""}
                      </p>
                    </div>
                    <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </Container>
    </TrainerPackGate>
  );
}

export function ClientHomeworkFormView({
  clientId,
  existingHomework,
}: {
  readonly clientId: string;
  readonly existingHomework?: HomeworkRecord | null;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [client, dogs] = await Promise.all([
      db.clientRelations.get(clientId),
      db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
    ]);
    return {
      client: client ?? null,
      clientDogs: resolveEligibleClientDogs(client, dogs),
    };
  }, [clientId]);

  const clientDogs = bundle?.clientDogs ?? [];
  const [dogId, setDogId] = useState(existingHomework?.dogId ?? "");
  const effectiveDogId = clientDogs.some((d) => d.id === dogId)
    ? dogId
    : (clientDogs[0]?.id ?? "");

  const [title, setTitle] = useState(existingHomework?.title ?? "");
  const [instructions, setInstructions] = useState(
    existingHomework?.instructions ?? "",
  );
  const [frequencyNote, setFrequencyNote] = useState(
    existingHomework?.frequencyNote ?? "",
  );
  const [dueDate, setDueDate] = useState(
    existingHomework?.dueDateIso?.slice(0, 10) ?? "",
  );
  const [priority, setPriority] = useState<GoalPriority | "">(
    existingHomework?.priority ?? "",
  );
  const [saving, setSaving] = useState(false);

  const saveHw = async (asDraft: boolean) => {
    if (!title.trim() || !instructions.trim() || !effectiveDogId || saving) return;
    setSaving(true);
    try {
      const saved = await upsertHomework(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          id: existingHomework?.id,
          clientId,
          dogId: effectiveDogId,
          title: title.trim(),
          instructions: instructions.trim(),
          frequencyNote: frequencyNote.trim() || null,
          dueDateIso: dueDate ? `${dueDate}T18:00:00Z` : null,
          priority: priority || null,
          isDraft: asDraft,
        },
      );
      router.replace(
        `/trainer/clients/${clientId}/homework/${saved.id}` as Route,
      );
    } finally {
      setSaving(false);
    }
  };

  if (bundle !== undefined && clientDogs.length === 0) {
    return (
      <TrainerPackGate>
        <Container preset="settings" className="space-y-6 pb-12">
          <EmptyState
            icon="dogs"
            title="Add a Client Dog First"
            description="Homework must belong to an eligible dog on this client's profile."
            action={
              <Link href={`/trainer/clients/${clientId}/dogs/new` as Route}>
                <Button actionIcon="action.add">Add Client Dog</Button>
              </Link>
            }
          />
        </Container>
      </TrainerPackGate>
    );
  }

  return (
    <TrainerPackGate>
      <Container preset="settings" className="space-y-6 pb-12">
        <div className="flex items-center justify-between gap-3">
          <Link
            href={`/trainer/clients/${clientId}/homework` as Route}
            className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px]"
          >
            Cancel
          </Link>
          <h1 className="font-barlow text-[26px] font-extrabold uppercase leading-none">
            {existingHomework ? "Edit Homework" : "Assign Homework"}
          </h1>
          <Button
            type="button"
            variant="secondary"
            disabled={!title.trim() || !instructions.trim() || saving}
            onClick={() => saveHw(true)}
          >
            Save Draft
          </Button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveHw(false);
          }}
          className="space-y-5"
        >
          <Card padding="lg" className="space-y-4">
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Client Dog *
              </label>
              <select
                value={effectiveDogId}
                onChange={(e) => setDogId(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
              >
                {clientDogs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Threshold Wait Practice"
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Instructions *
              </label>
              <textarea
                rows={4}
                required
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Step-by-step criteria and repetitions..."
                className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[14px]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Frequency (Optional)
                </label>
                <input
                  type="text"
                  value={frequencyNote}
                  onChange={(e) => setFrequencyNote(e.target.value)}
                  placeholder="e.g. 2x daily · 5 min"
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Due Date (Optional)
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Priority (Optional)
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as GoalPriority | "")}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                >
                  <option value="">None</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>
          </Card>

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={!title.trim() || !instructions.trim() || !effectiveDogId || saving}
              actionIcon="action.save"
            >
              Assign Homework
            </Button>
          </div>
        </form>
      </Container>
    </TrainerPackGate>
  );
}

export function ClientHomeworkDetailsView({
  clientId,
  homeworkId,
}: {
  readonly clientId: string;
  readonly homeworkId: string;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const hw = await db.homeworkAssignments.get(homeworkId);
    const dog = hw ? await db.dogs.get(hw.dogId) : null;
    return {
      hw: hw && !hw.isDeleted ? hw : null,
      dog: dog ?? null,
    };
  }, [homeworkId]);

  if (bundle === undefined) return null;
  if (!bundle.hw) {
    return (
      <TrainerPackGate>
        <Container preset="settings" className="py-10">
          <EmptyState
            icon="exercises"
            title="Homework Not Found"
            description="This assignment may have been deleted."
            action={
              <Link href={`/trainer/clients/${clientId}/homework` as Route}>
                <Button>Back to Homework</Button>
              </Link>
            }
          />
        </Container>
      </TrainerPackGate>
    );
  }

  const hw = bundle.hw;
  const timing = resolveHomeworkTimingState(hw);
  const writeCtx = {
    ownerUserId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
  };

  return (
    <TrainerPackGate>
      <Container preset="settings" className="space-y-6 pb-12">
        <div className="flex items-center justify-between gap-3">
          <Link
            href={`/trainer/clients/${clientId}/homework` as Route}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
            aria-label="Back to Homework"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>
          <span className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 py-1 font-inter text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
            {timing.label}
          </span>
          <Link href={`/trainer/clients/${clientId}/homework/${hw.id}/edit` as Route}>
            <Button variant="secondary" actionIcon="action.edit">
              Edit
            </Button>
          </Link>
        </div>

        <div>
          <p className="font-inter text-[12px] text-[var(--accent-mint)]">
            {bundle.dog?.name ?? "Client Dog"}
            {hw.dueDateIso
              ? ` · Due ${formatRegionalDate(hw.dueDateIso, "DD/MM/YYYY", "UTC")}`
              : ""}
          </p>
          <h1 className="mt-1 font-barlow text-[32px] font-extrabold uppercase leading-none">
            {hw.title}
          </h1>
        </div>

        <Card padding="lg" className="space-y-3">
          <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
            Instructions
          </h2>
          <p className="whitespace-pre-wrap font-inter text-[14px] leading-[1.65] text-[var(--text-secondary)]">
            {hw.instructions}
          </p>
          {hw.frequencyNote ? (
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Schedule: {hw.frequencyNote}
            </p>
          ) : null}
        </Card>

        {/* Explicit Status Transitions (ONLY inside Details view) */}
        <Card padding="lg" className="space-y-3">
          <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
            Review &amp; Status Actions
          </h2>
          <div className="flex flex-wrap gap-2.5">
            {hw.progressStatus !== "completed" ? (
              <Button
                actionIcon="action.completed"
                onClick={() => updateHomeworkStatus(writeCtx, hw.id, "completed")}
              >
                Mark Complete
              </Button>
            ) : (
              <Button
                variant="secondary"
                onClick={() => updateHomeworkStatus(writeCtx, hw.id, "in_progress")}
              >
                Reopen Homework
              </Button>
            )}

            {hw.progressStatus !== "awaiting_review" && hw.progressStatus !== "completed" ? (
              <Button
                variant="secondary"
                onClick={() =>
                  updateHomeworkStatus(writeCtx, hw.id, "awaiting_review")
                }
              >
                Mark Awaiting Review
              </Button>
            ) : null}

            <Button
              variant="secondary"
              onClick={async () => {
                await archiveHomework(writeCtx, hw.id, !hw.isArchived);
                router.push(`/trainer/clients/${clientId}/homework` as Route);
              }}
            >
              {hw.isArchived ? "Restore" : "Archive"}
            </Button>

            <Button
              variant="danger"
              onClick={async () => {
                await softDeleteHomework(writeCtx, hw.id);
                router.replace(`/trainer/clients/${clientId}/homework` as Route);
              }}
            >
              Delete
            </Button>
          </div>
        </Card>
      </Container>
    </TrainerPackGate>
  );
}
