"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  ClientRelationRecord,
  ClientRelationshipStatus,
} from "@/core/db/schema";
import {
  resolveEligibleClientDogs,
  sortAndFilterClients,
  type ClientDirectoryFilterOptions,
} from "@/core/domain/trainer";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveClientRelation,
  softDeleteClientRelation,
  togglePinClient,
  upsertClientRelation,
} from "@/core/repositories/trainer-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { PinIconSvg, TrainerPackGate } from "./TrainerPackGate";

/**
 * Clients Directory (`/trainer/clients`):
 * - Search by client name, preferred name, email, phone, company or linked dog name/breed
 * - Filters for Active/Inactive, Today/Upcoming schedule, Pinned, Outstanding Homework, Training Plan
 * - Pin Client / Unpin Client using line-style pin icon (never Star/Favourite)
 */
export function ClientsDirectoryView() {
  const accountCtx = useActiveAccountContext();
  const [options, setOptions] = useState<ClientDirectoryFilterOptions>({
    searchQuery: "",
    relationshipFilter: "all",
    scheduleFilter: "all",
    flagFilter: "all",
    sortBy: "pinned_name",
  });

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [clients, dogs, homework, sessions] = await Promise.all([
      db.clientRelations.filter((c) => !c.isDeleted).toArray(),
      db.dogs.filter((d) => !d.isDeleted).toArray(),
      db.homeworkAssignments.filter((h) => !h.isDeleted).toArray(),
      db.sessions.filter((s) => !s.isDeleted).toArray(),
    ]);
    return {
      clients,
      dogs,
      homework,
      sessions,
      todayYmd: new Date().toISOString().slice(0, 10),
    };
  }, []);

  const archivedCount = (bundle?.clients ?? []).filter((c) => c.isArchived).length;
  const visible = bundle
    ? sortAndFilterClients({
        clients: bundle.clients,
        dogs: bundle.dogs,
        homework: bundle.homework,
        sessions: bundle.sessions,
        todayYmd: bundle.todayYmd,
        options,
      })
    : [];

  return (
    <TrainerPackGate>
      <Container preset="workspace" className="space-y-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/trainer"
              aria-label="Back to Trainer Workspace"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.back" size={18} />
            </Link>
            <div>
              <p className="font-inter text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent-mint)]">
                Trainer Directory
              </p>
              <h1 className="flex items-center gap-2.5 font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
                <UlvenikIcon action="trainer.clients" size={24} className="text-[var(--accent-mint)]" />
                <span>My Clients</span>
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link href={"/trainer/clients/archived" as Route}>
              <Button variant="secondary">Archived ({archivedCount})</Button>
            </Link>
            <Link href={"/trainer/clients/new" as Route}>
              <Button actionIcon="action.add">Add Client</Button>
            </Link>
          </div>
        </div>

        {/* Search & Clear Grouped Filters */}
        <Card padding="md" className="space-y-3">
          <input
            type="search"
            value={options.searchQuery}
            onChange={(e) =>
              setOptions((p) => ({ ...p, searchQuery: e.target.value }))
            }
            placeholder="Search by client name, email, phone or dog name…"
            className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
          />

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <select
              value={options.relationshipFilter}
              aria-label="Filter by client status"
              onChange={(e) =>
                setOptions((p) => ({
                  ...p,
                  relationshipFilter: e.target.value as ClientDirectoryFilterOptions["relationshipFilter"],
                }))
              }
              className="min-h-[38px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-inter text-[12px]"
            >
              <option value="all">Status: All</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>

            <select
              value={options.scheduleFilter}
              aria-label="Filter by schedule"
              onChange={(e) =>
                setOptions((p) => ({
                  ...p,
                  scheduleFilter: e.target.value as ClientDirectoryFilterOptions["scheduleFilter"],
                }))
              }
              className="min-h-[38px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-inter text-[12px]"
            >
              <option value="all">Schedule: Any</option>
              <option value="today">Today</option>
              <option value="upcoming">Upcoming</option>
            </select>

            <select
              value={options.flagFilter}
              aria-label="Filter by client flag"
              onChange={(e) =>
                setOptions((p) => ({
                  ...p,
                  flagFilter: e.target.value as ClientDirectoryFilterOptions["flagFilter"],
                }))
              }
              className="min-h-[38px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-inter text-[12px]"
            >
              <option value="all">Filter: All Flags</option>
              <option value="pinned">Pinned Only</option>
              <option value="outstanding_homework">Outstanding Homework</option>
              <option value="training_plan">Has Training Plan</option>
            </select>

            <select
              value={options.sortBy}
              aria-label="Sort clients"
              onChange={(e) =>
                setOptions((p) => ({
                  ...p,
                  sortBy: e.target.value as ClientDirectoryFilterOptions["sortBy"],
                }))
              }
              className="min-h-[38px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-inter text-[12px]"
            >
              <option value="pinned_name">Sort: Pinned First</option>
              <option value="name_asc">Sort: Name A–Z</option>
              <option value="recent_activity">Sort: Recent Activity</option>
              <option value="newest">Sort: Newest</option>
            </select>
          </div>
        </Card>

        {visible.length === 0 ? (
          <EmptyState
            icon="dogs"
            title="No Clients Found"
            description="Add a client profile to manage client dogs, sessions, homework and reports."
            action={
              <Link href={"/trainer/clients/new" as Route}>
                <Button actionIcon="action.add">Add Client</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {visible.map((client) => {
              const clientDogs = resolveEligibleClientDogs(
                client,
                bundle?.dogs ?? [],
              );
              const openHwCount = (bundle?.homework ?? []).filter(
                (h) =>
                  h.clientId === client.id &&
                  !h.isDeleted &&
                  !h.isArchived &&
                  !h.isDraft &&
                  h.progressStatus !== "completed",
              ).length;
              const invStatus = client.invitationStatus ?? "not_invited";

              return (
                <Card
                  key={client.id}
                  interactive
                  className="flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/trainer/clients/${client.id}` as Route}
                      className="min-w-0 flex-1"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-inter text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                          {(client.relationshipStatus ?? "active") === "active"
                            ? "Active"
                            : "Inactive"}
                        </span>
                        <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-inter text-[10px] text-[var(--text-muted)]">
                          {invStatus === "connected"
                            ? "Connected"
                            : invStatus === "pending"
                              ? "Invite Pending"
                              : "Not Invited"}
                        </span>
                      </div>
                      <h2 className="mt-2 truncate font-barlow text-[22px] font-bold uppercase tracking-[0.03em]">
                        {client.clientName}
                      </h2>
                      {client.clientEmail ? (
                        <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                          {client.clientEmail}
                        </p>
                      ) : null}
                    </Link>

                    <button
                      type="button"
                      onClick={() =>
                        togglePinClient(
                          {
                            ownerUserId: accountCtx.ownerUserId,
                            deviceId: accountCtx.deviceId,
                          },
                          client.id,
                        )
                      }
                      aria-label={client.isPinned ? "Unpin Client" : "Pin Client"}
                      title={client.isPinned ? "Unpin Client" : "Pin Client"}
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border transition-colors ${
                        client.isPinned
                          ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:border-[var(--accent-moss)]"
                      }`}
                    >
                      <PinIconSvg pinned={client.isPinned} size={15} />
                    </button>
                  </div>

                  <Link
                    href={`/trainer/clients/${client.id}` as Route}
                    className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5 font-inter text-[12px] text-[var(--text-secondary)]"
                  >
                    <span>
                      {clientDogs.length} dog{clientDogs.length === 1 ? "" : "s"} ·{" "}
                      {openHwCount} open homework
                    </span>
                    <UlvenikIcon
                      action="action.details"
                      size={15}
                      className="text-[var(--text-muted)]"
                    />
                  </Link>
                </Card>
              );
            })}
          </div>
        )}
      </Container>
    </TrainerPackGate>
  );
}

export function ArchivedClientsView() {
  const accountCtx = useActiveAccountContext();
  const archivedClients = useLiveQuery(async () => {
    return getUlvenikDb()
      .clientRelations.filter((c) => !c.isDeleted && Boolean(c.isArchived))
      .toArray();
  }, []);

  return (
    <TrainerPackGate>
      <Container preset="settings" className="space-y-6 pb-12">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/trainer/clients"
            aria-label="Back to Clients"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>
          <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none">
            Archived Clients
          </h1>
          <span className="w-10" aria-hidden="true" />
        </div>

        {!archivedClients || archivedClients.length === 0 ? (
          <EmptyState
            icon="history"
            title="No Archived Clients"
            description="Archived client profiles retain their linked records and can be restored anytime."
          />
        ) : (
          <div className="space-y-3">
            {archivedClients.map((client) => (
              <Card
                key={client.id}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="font-barlow text-[20px] font-bold uppercase tracking-[0.03em]">
                    {client.clientName}
                  </p>
                  {client.clientEmail ? (
                    <p className="font-inter text-[12px] text-[var(--text-muted)]">
                      {client.clientEmail}
                    </p>
                  ) : null}
                </div>
                <Button
                  variant="secondary"
                  onClick={() =>
                    archiveClientRelation(
                      {
                        ownerUserId: accountCtx.ownerUserId,
                        deviceId: accountCtx.deviceId,
                      },
                      client.id,
                      false,
                    )
                  }
                >
                  Restore Client
                </Button>
              </Card>
            ))}
          </div>
        )}
      </Container>
    </TrainerPackGate>
  );
}

/**
 * Add / Edit Client Form (`ULVENIK_More_Frontend_Review` & Branch 4):
 * - First Name required, Last Name optional
 * - Send Invitation defaults OFF (status = Not invited until explicitly enabled)
 * - Newly added clients start with 0 fake dogs, 0 fake contacts, 0 fake counts.
 */
export function ClientFormView({
  existingClient,
}: {
  readonly existingClient?: ClientRelationRecord | null;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const [firstName, setFirstName] = useState(
    existingClient?.firstName ??
      (existingClient?.clientName.split(" ")[0] ?? ""),
  );
  const [lastName, setLastName] = useState(
    existingClient?.lastName ??
      (existingClient?.clientName.split(" ").slice(1).join(" ") || ""),
  );
  const [preferredName, setPreferredName] = useState(
    existingClient?.preferredName ?? "",
  );
  const [companyName, setCompanyName] = useState(
    existingClient?.companyName ?? "",
  );
  const [email, setEmail] = useState(existingClient?.clientEmail ?? "");
  const [phone, setPhone] = useState(existingClient?.phone ?? "");
  const [emergencyContactName, setEmergencyContactName] = useState(
    existingClient?.emergencyContactName ?? "",
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    existingClient?.emergencyContactPhone ?? "",
  );
  const [vetPracticeName, setVetPracticeName] = useState(
    existingClient?.vetPracticeName ?? "",
  );
  const [vetPracticePhone, setVetPracticePhone] = useState(
    existingClient?.vetPracticePhone ?? "",
  );
  const [relationshipStatus, setRelationshipStatus] =
    useState<ClientRelationshipStatus>(
      existingClient?.relationshipStatus ?? "active",
    );
  const [hasTrainingPlan, setHasTrainingPlan] = useState(
    Boolean(existingClient?.hasTrainingPlan),
  );
  const [sendInvitation, setSendInvitation] = useState(false);
  const [initialNote, setInitialNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || saving) {
      setError("First Name is required.");
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (sendInvitation && !email.trim()) {
      setError("An email address is required when Send Invitation is enabled.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const saved = await upsertClientRelation(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          id: existingClient?.id,
          firstName: firstName.trim(),
          lastName: lastName.trim() || null,
          preferredName: preferredName.trim() || null,
          companyName: companyName.trim() || null,
          clientEmail: email.trim() || null,
          phone: phone.trim() || null,
          emergencyContactName: emergencyContactName.trim() || null,
          emergencyContactPhone: emergencyContactPhone.trim() || null,
          vetPracticeName: vetPracticeName.trim() || null,
          vetPracticePhone: vetPracticePhone.trim() || null,
          relationshipStatus,
          hasTrainingPlan,
          invitationStatus: sendInvitation
            ? "pending"
            : existingClient?.invitationStatus ?? "not_invited",
          initialNote: !existingClient ? initialNote.trim() || null : undefined,
        },
      );
      router.replace(`/trainer/clients/${saved.id}` as Route);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save client.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <TrainerPackGate>
      <Container preset="settings" className="space-y-6 pb-12">
        <div className="flex items-center justify-between gap-3">
          <Link
            href={
              (existingClient
                ? `/trainer/clients/${existingClient.id}`
                : "/trainer/clients") as Route
            }
            className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium"
          >
            Cancel
          </Link>
          <h1 className="font-barlow text-[26px] font-extrabold uppercase leading-none sm:text-[32px]">
            {existingClient ? "Edit Client" : "Add Client"}
          </h1>
          <span className="w-16" aria-hidden="true" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <Card padding="lg" className="space-y-4">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Client Details
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  First Name *
                </label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Last Name (Optional)
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Preferred Name (Optional)
                </label>
                <input
                  type="text"
                  value={preferredName}
                  onChange={(e) => setPreferredName(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Company Name (Optional)
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Phone Number (Optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
                />
              </div>
            </div>
          </Card>

          <Card padding="lg" className="space-y-4">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Emergency &amp; Veterinary (Optional)
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Emergency Contact Name
                </label>
                <input
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Emergency Contact Phone
                </label>
                <input
                  type="tel"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Vet Practice Name
                </label>
                <input
                  type="text"
                  value={vetPracticeName}
                  onChange={(e) => setVetPracticeName(e.target.value)}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Vet Practice Phone
                </label>
                <input
                  type="tel"
                  value={vetPracticePhone}
                  onChange={(e) => setVetPracticePhone(e.target.value)}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                />
              </div>
            </div>
          </Card>

          <Card padding="lg" className="space-y-4">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Status &amp; Invitation
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Relationship Status
                </label>
                <select
                  value={relationshipStatus}
                  onChange={(e) =>
                    setRelationshipStatus(e.target.value as ClientRelationshipStatus)
                  }
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-3 font-inter text-[13px]">
              <input
                type="checkbox"
                checked={hasTrainingPlan}
                onChange={(e) => setHasTrainingPlan(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
              <span>Active Training Plan</span>
            </label>

            {(!existingClient ||
              existingClient.invitationStatus === "not_invited") ? (
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3">
                <div>
                  <p className="font-inter text-[14px] font-medium">
                    Send Invitation
                  </p>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    Defaults OFF — client remains &ldquo;Not invited&rdquo; until you choose to invite.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={sendInvitation}
                  onChange={(e) => setSendInvitation(e.target.checked)}
                  className="h-5 w-5 accent-[var(--accent-primary)]"
                />
              </label>
            ) : null}

            {!existingClient ? (
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Private Trainer Intake Note (Optional)
                </label>
                <textarea
                  rows={2}
                  value={initialNote}
                  onChange={(e) => setInitialNote(e.target.value)}
                  placeholder="Strictly private to you — never shared with client or exports."
                  className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[13px]"
                />
              </div>
            ) : null}
          </Card>

          {error ? (
            <p className="font-inter text-[13px] text-[var(--danger-text)]">{error}</p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            {existingClient ? (
              <Button
                type="button"
                variant="danger"
                onClick={() => setDeleteOpen(true)}
              >
                Delete Client
              </Button>
            ) : (
              <span />
            )}
            <Button
              type="submit"
              disabled={saving || !firstName.trim()}
              actionIcon="action.save"
            >
              {saving
                ? "Saving…"
                : existingClient
                  ? "Save Changes"
                  : sendInvitation
                    ? "Save & Send Invitation"
                    : "Save Client"}
            </Button>
          </div>
        </form>

        <ResponsiveModalOrSheet
          open={deleteOpen}
          onClose={() => setDeleteOpen(false)}
          title="Delete Client"
        >
          <div className="space-y-4">
            <p className="font-inter text-[13px] text-[var(--text-secondary)]">
              Remove {existingClient?.clientName} from your client directory? Consider archiving if you want to preserve historical access logs.
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  if (!existingClient) return;
                  await softDeleteClientRelation(
                    {
                      ownerUserId: accountCtx.ownerUserId,
                      deviceId: accountCtx.deviceId,
                    },
                    existingClient.id,
                  );
                  router.replace("/trainer/clients");
                }}
              >
                Delete Client
              </Button>
            </div>
          </div>
        </ResponsiveModalOrSheet>
      </Container>
    </TrainerPackGate>
  );
}
