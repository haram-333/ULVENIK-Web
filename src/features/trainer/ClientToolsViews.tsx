"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  ClientPermissions,
  SharedRecordAccessLevel,
  SharedRecordEntry,
  SharedRecordSourceType,
  TrainerAccessPreset,
  TrainerNoteCategory,
} from "@/core/db/schema";
import {
  computeSCAnalytics,
  computeTrainingTabAnalytics,
} from "@/core/domain/analytics";
import type { AnalyticsDateRange } from "@/core/domain/counting";
import { formatRegionalDate } from "@/core/domain/datetime";
import { getAuthoritativeRecordHref } from "@/core/domain/timeline";
import {
  buildPresetPermissions,
  clientPermissionsEqual,
  formatPermissionPresetLabel,
  normalizeClientPermissions,
  resolveEligibleClientDogs,
} from "@/core/domain/trainer";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  revokeSharedRecord,
  saveClientPermissions,
  shareRecordWithClient,
  softDeleteTrainerNote,
  togglePinTrainerNote,
  upsertTrainerNote,
} from "@/core/repositories/trainer-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import {
  AnimatedSwap,
  useSlidingIndicator,
} from "@/design-system/motion/MotionPrimitives";
import {
  AnalyticsLineGraph,
  MonthlyActivityHeatmap,
  TimePeriodSheet,
  WeekdayPatternsChart,
  formatTimePeriodLabel,
} from "@/features/analytics/UlvenikCharts";
import { PinIconSvg, TrainerPackGate } from "./TrainerPackGate";

/**
 * Private Trainer Notes (`/trainer/clients/[clientId]/notes`):
 * Strictly trainer-only (`isPrivate: true`); NEVER exposed in client-shared records or PDFs.
 */
export function ClientPrivateNotesView({ clientId }: { readonly clientId: string }) {
  const accountCtx = useActiveAccountContext();
  const [searchQuery, setSearchQuery] = useState("");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteCategory, setNoteCategory] = useState<TrainerNoteCategory>("general");
  const [noteContent, setNoteContent] = useState("");
  const [noteDogId, setNoteDogId] = useState("");

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [client, dogs, notes] = await Promise.all([
      db.clientRelations.get(clientId),
      db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
      db.trainerNotes
        .where("clientId")
        .equals(clientId)
        .filter((n) => !n.isDeleted)
        .toArray(),
    ]);
    return {
      client: client ?? null,
      clientDogs: resolveEligibleClientDogs(client, dogs),
      notes: notes.sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      }),
    };
  }, [clientId]);

  const q = searchQuery.trim().toLowerCase();
  const visibleNotes = (bundle?.notes ?? []).filter((n) => {
    if (catFilter !== "all" && n.category !== catFilter) return false;
    if (q) {
      return (
        n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const writeCtx = {
    ownerUserId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    await upsertTrainerNote(writeCtx, {
      id: editingNoteId ?? undefined,
      clientId,
      dogId: noteDogId || null,
      category: noteCategory,
      title: noteTitle.trim(),
      content: noteContent.trim(),
    });
    setModalOpen(false);
  };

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
              <h1 className="flex items-center gap-2.5 font-barlow text-[26px] font-extrabold uppercase leading-none sm:text-[32px]">
                <UlvenikIcon action="trainer.notes" size={22} className="text-[var(--accent-mint)]" />
                <span>Private Trainer Notes</span>
              </h1>
            </div>
          </div>

          <Button
            actionIcon="action.add"
            onClick={() => {
              setEditingNoteId(null);
              setNoteTitle("");
              setNoteCategory("general");
              setNoteContent("");
              setNoteDogId("");
              setModalOpen(true);
            }}
          >
            Add Note
          </Button>
        </div>

        <Card padding="sm" className="border-[var(--accent-moss)]/50 bg-[var(--bg-section)]">
          <p className="font-inter text-[12px] text-[var(--text-secondary)]">
            Strictly private to your trainer workspace. These notes are never exposed to clients, shared records, exports or PDF reports.
          </p>
        </Card>

        <div className="flex flex-wrap gap-3">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search private notes…"
            className="min-h-[42px] min-w-[200px] flex-1 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px]"
          />
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="min-h-[42px] rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
          >
            <option value="all">All Categories</option>
            <option value="general">General</option>
            <option value="training">Training</option>
            <option value="behaviour">Behaviour</option>
            <option value="health">Health</option>
            <option value="progress">Progress</option>
          </select>
        </div>

        {visibleNotes.length === 0 ? (
          <EmptyState
            icon="edit"
            title="No Private Notes Yet"
            description="Record behaviour observations, session prep and follow-ups privately here."
          />
        ) : (
          <div className="space-y-3">
            {visibleNotes.map((n) => (
              <Card key={n.id} className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-inter text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                        {n.category}
                      </span>
                      <span className="font-inter text-[11px] text-[var(--text-muted)]">
                        {formatRegionalDate(n.createdAt, "DD/MM/YYYY", "UTC")}
                      </span>
                    </div>
                    <h2 className="mt-1 font-inter text-[16px] font-semibold">
                      {n.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => togglePinTrainerNote(writeCtx, n.id)}
                      aria-label={n.isPinned ? "Unpin Note" : "Pin Note"}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-[8px] border ${
                        n.isPinned
                          ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]"
                          : "border-[var(--border-hairline)] text-[var(--text-muted)]"
                      }`}
                    >
                      <PinIconSvg pinned={n.isPinned} size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(n.id);
                        setNoteTitle(n.title);
                        setNoteCategory(n.category);
                        setNoteContent(n.content);
                        setNoteDogId(n.dogId ?? "");
                        setModalOpen(true);
                      }}
                      className="font-inter text-[12px] text-[var(--accent-mint)] hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => softDeleteTrainerNote(writeCtx, n.id)}
                      className="font-inter text-[12px] text-[var(--danger-text)] hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <p className="whitespace-pre-wrap font-inter text-[13px] leading-[1.6] text-[var(--text-secondary)]">
                  {n.content}
                </p>
              </Card>
            ))}
          </div>
        )}

        <ResponsiveModalOrSheet
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editingNoteId ? "Edit Private Note" : "Add Private Note"}
        >
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Title *
              </label>
              <input
                type="text"
                required
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Category
                </label>
                <select
                  value={noteCategory}
                  onChange={(e) =>
                    setNoteCategory(e.target.value as TrainerNoteCategory)
                  }
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                >
                  <option value="general">General</option>
                  <option value="training">Training</option>
                  <option value="behaviour">Behaviour</option>
                  <option value="health">Health</option>
                  <option value="progress">Progress</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Dog (Optional)
                </label>
                <select
                  value={noteDogId}
                  onChange={(e) => setNoteDogId(e.target.value)}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                >
                  <option value="">Client-wide</option>
                  {(bundle?.clientDogs ?? []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Private Notes *
              </label>
              <textarea
                rows={4}
                required
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[13px]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!noteTitle.trim() || !noteContent.trim()}
                actionIcon="action.save"
              >
                Save Note
              </Button>
            </div>
          </form>
        </ResponsiveModalOrSheet>
      </Container>
    </TrainerPackGate>
  );
}

/**
 * Trainer Access & Client Permissions (`/trainer/clients/[clientId]/access`):
 * - Uses approved presets: Read Only | Training & Homework | Custom (NO Full Access)
 * - Enforces View dependency before Add/Edit/Delete
 * - Staged draft requiring explicit Save Changes + Discard warning on dirty exit
 */
export function ClientAccessView({ clientId }: { readonly clientId: string }) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const client = useLiveQuery(
    () => getUlvenikDb().clientRelations.get(clientId),
    [clientId],
  );
  const [draft, setDraft] = useState<ClientPermissions | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  if (client === undefined) return null;
  if (!client || client.isDeleted) {
    return (
      <TrainerPackGate>
        <Container preset="settings" className="py-10">
          <EmptyState
            icon="dogs"
            title="Client Not Found"
            description="Client access settings could not be loaded."
          />
        </Container>
      </TrainerPackGate>
    );
  }

  const currentSaved = normalizeClientPermissions(client.permissions);
  const working = normalizeClientPermissions(draft ?? currentSaved);
  const isDirty = !clientPermissionsEqual(working, currentSaved);

  const patchFlag = (key: keyof ClientPermissions, val: boolean) => {
    setDraft(
      normalizeClientPermissions({
        ...working,
        [key]: val,
      }),
    );
  };

  const applyPreset = (preset: TrainerAccessPreset) => {
    setDraft(buildPresetPermissions(preset, working));
  };

  const handleBack = () => {
    if (isDirty) {
      setDiscardOpen(true);
      return;
    }
    router.push(`/trainer/clients/${clientId}` as Route);
  };

  const permissionGroups: ReadonlyArray<{
    readonly title: string;
    readonly viewKey: keyof ClientPermissions;
    readonly viewLabel: string;
    readonly subActions: readonly {
      readonly key: keyof ClientPermissions;
      readonly label: string;
    }[];
  }> = [
    {
      title: "Dog Profile",
      viewKey: "viewDogProfile",
      viewLabel: "View Dog Profile",
      subActions: [
        { key: "editDogProfile", label: "Edit Dog Information" },
        { key: "changeDogPhoto", label: "Change Dog Photo" },
      ],
    },
    {
      title: "Training",
      viewKey: "viewTraining",
      viewLabel: "View Training",
      subActions: [
        { key: "addTrainingSessions", label: "Add Training Sessions" },
        { key: "editTrainingSessions", label: "Edit Training Sessions" },
        { key: "deleteTrainerSessions", label: "Delete Trainer Sessions" },
      ],
    },
    {
      title: "Strength & Conditioning",
      viewKey: "viewSC",
      viewLabel: "View S&C",
      subActions: [
        { key: "addSCSessions", label: "Add S&C Sessions" },
        { key: "editSCSessions", label: "Edit S&C Sessions" },
        { key: "deleteSCSessions", label: "Delete S&C Sessions" },
      ],
    },
    {
      title: "Sport",
      viewKey: "viewSport",
      viewLabel: "View Sport Records",
      subActions: [
        { key: "addSportSessions", label: "Add Sport Sessions" },
        { key: "editSportSessions", label: "Edit Sport Records" },
      ],
    },
    {
      title: "Health",
      viewKey: "viewHealth",
      viewLabel: "View Health Records",
      subActions: [
        { key: "addHealthRecords", label: "Add Health Records" },
        { key: "editHealthRecords", label: "Edit Health Records" },
      ],
    },
    {
      title: "Goals",
      viewKey: "viewGoals",
      viewLabel: "View Goals",
      subActions: [
        { key: "createGoals", label: "Create Goals" },
        { key: "editGoals", label: "Edit Goals" },
        { key: "completeGoals", label: "Complete Goals" },
      ],
    },
    {
      title: "Homework",
      viewKey: "viewHomework",
      viewLabel: "View Homework",
      subActions: [
        { key: "createHomework", label: "Assign Homework" },
        { key: "editHomework", label: "Edit Homework" },
        { key: "archiveHomework", label: "Archive Homework" },
      ],
    },
    {
      title: "Media",
      viewKey: "viewMedia",
      viewLabel: "View Media",
      subActions: [
        { key: "uploadMedia", label: "Upload Photos & Videos" },
        { key: "deleteTrainerMedia", label: "Delete Trainer-Uploaded Media" },
      ],
    },
    {
      title: "Timeline & Reports",
      viewKey: "viewReports",
      viewLabel: "View Reports",
      subActions: [
        { key: "viewTimeline", label: "View Client Timeline" },
        { key: "createReports", label: "Create & Export Reports" },
        { key: "shareRecords", label: "Share Records with Client" },
      ],
    },
  ];

  return (
    <TrainerPackGate>
      <Container preset="settings" className="space-y-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Back to Client Profile"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
            >
              <UlvenikIcon action="action.back" size={18} />
            </button>
            <div>
              <p className="font-inter text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent-mint)]">
                {client.clientName}
              </p>
              <h1 className="font-barlow text-[26px] font-extrabold uppercase leading-none sm:text-[32px]">
                Trainer Access &amp; Permissions
              </h1>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              variant="secondary"
              disabled={!isDirty}
              onClick={() => setDraft(null)}
            >
              Reset
            </Button>
            <Button
              disabled={!isDirty || saving}
              actionIcon="action.save"
              onClick={async () => {
                setSaving(true);
                await saveClientPermissions(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  client.id,
                  working,
                );
                setDraft(null);
                setSaving(false);
              }}
            >
              Save Changes
            </Button>
          </div>
        </div>

        <Card padding="lg" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Active Level
              </p>
              <p className="font-barlow text-[22px] font-bold uppercase text-[var(--accent-mint)]">
                {formatPermissionPresetLabel(working.preset)}
              </p>
            </div>
            {client.permissions.updatedAtIso ? (
              <p className="font-inter text-[11px] text-[var(--text-muted)]">
                Updated{" "}
                {formatRegionalDate(
                  client.permissions.updatedAtIso,
                  "DD/MM/YYYY",
                  "UTC",
                )}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(
              [
                { id: "read_only", label: "Read Only" },
                { id: "training_homework", label: "Training & Homework" },
                { id: "custom", label: "Custom" },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`min-h-[42px] rounded-[10px] border px-3 font-inter text-[13px] font-medium ${
                  working.preset === preset.id
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent-moss)]"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </Card>

        <div className="space-y-3">
          {permissionGroups.map((group) => {
            const viewEnabled = Boolean(working[group.viewKey]);
            return (
              <Card key={group.title} padding="lg" className="space-y-3">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
                      {group.title}
                    </h2>
                    <p className="font-inter text-[12px] text-[var(--text-muted)]">
                      {group.viewLabel}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={viewEnabled}
                    onChange={(e) => patchFlag(group.viewKey, e.target.checked)}
                    className="h-5 w-5 accent-[var(--accent-primary)]"
                  />
                </label>

                <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
                  {group.subActions.map((sub) => (
                    <label
                      key={String(sub.key)}
                      className={`flex items-center justify-between gap-3 font-inter text-[13px] ${
                        viewEnabled
                          ? "cursor-pointer text-[var(--text-secondary)]"
                          : "cursor-not-allowed text-[var(--text-muted)] opacity-50"
                      }`}
                    >
                      <span>{sub.label}</span>
                      <input
                        type="checkbox"
                        disabled={!viewEnabled}
                        checked={Boolean(working[sub.key])}
                        onChange={(e) => patchFlag(sub.key, e.target.checked)}
                        className="h-4 w-4 accent-[var(--accent-primary)]"
                      />
                    </label>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>

        <ResponsiveModalOrSheet
          open={discardOpen}
          onClose={() => setDiscardOpen(false)}
          title="Unsaved Permission Changes"
        >
          <div className="space-y-4">
            <p className="font-inter text-[13px] text-[var(--text-secondary)]">
              You have unapplied access changes. Save or discard them before leaving.
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => setDiscardOpen(false)}>
                Keep Editing
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setDiscardOpen(false);
                  setDraft(null);
                  router.push(`/trainer/clients/${clientId}` as Route);
                }}
              >
                Discard Changes
              </Button>
            </div>
          </div>
        </ResponsiveModalOrSheet>
      </Container>
    </TrainerPackGate>
  );
}

/**
 * Shared Records (`/trainer/clients/[clientId]/shared`):
 * - Whole card opens original real record
 * - Separate Manage Sharing sheet (Can View / Can Comment / Can Edit / Revoke)
 * - Share Existing Record modal picking strictly NON-PRIVATE records (never Private Notes)
 * - Sharing History audit trail.
 */
export function ClientSharedRecordsView({ clientId }: { readonly clientId: string }) {
  const accountCtx = useActiveAccountContext();
  const [manageEntry, setManageEntry] = useState<SharedRecordEntry | null>(null);
  const [sharePickerOpen, setSharePickerOpen] = useState(false);
  const [selectedAccess, setSelectedAccess] =
    useState<SharedRecordAccessLevel>("can_view");

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [client, dogs, sessions, goals, competitions, shared, audit] =
      await Promise.all([
        db.clientRelations.get(clientId),
        db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
        db.sessions.filter((s) => !s.isDeleted && !s.isDraft && !s.isScheduled).toArray(),
        db.goals.filter((g) => !g.isDeleted && !g.isArchived).toArray(),
        db.competitions.filter((c) => !c.isDeleted && !c.isArchived).toArray(),
        db.sharedRecords
          .where("clientId")
          .equals(clientId)
          .filter((s) => !s.isDeleted)
          .toArray(),
        db.sharingAuditEvents
          .where("clientId")
          .equals(clientId)
          .filter((e) => !e.isDeleted)
          .toArray(),
      ]);
    const clientDogs = resolveEligibleClientDogs(client, dogs);
    const dogIds = new Set(clientDogs.map((d) => d.id));
    return {
      client: client ?? null,
      clientDogs,
      sessions: sessions.filter((s) => dogIds.has(s.dogId)),
      goals: goals.filter((g) => dogIds.has(g.dogId)),
      competitions: competitions.filter((c) => dogIds.has(c.dogId)),
      shared: shared.sort((a, b) => b.sharedAtIso.localeCompare(a.sharedAtIso)),
      audit: audit.sort((a, b) => b.occurredAtIso.localeCompare(a.occurredAtIso)),
    };
  }, [clientId]);

  const writeCtx = {
    ownerUserId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
  };

  const resolveHref = (entry: SharedRecordEntry): string => {
    if (entry.sourceType === "report") return `/trainer/reports?clientId=${clientId}`;
    if (entry.sourceType === "homework") {
      return `/trainer/clients/${clientId}/homework/${entry.sourceId}`;
    }
    if (entry.sourceType === "media") return `/dogs/${entry.dogId}/media/${entry.sourceId}`;
    return getAuthoritativeRecordHref(
      entry.sourceType === "session"
        ? "session"
        : entry.sourceType === "health"
          ? "health"
          : entry.sourceType === "goal"
            ? "goal"
            : "competition",
      entry.sourceId,
      entry.dogId,
    );
  };

  const shareCandidate = (
    sourceType: SharedRecordSourceType,
    sourceId: string,
    dogId: string,
    title: string,
  ) =>
    shareRecordWithClient(writeCtx, {
      clientId,
      dogId,
      sourceType,
      sourceId,
      recordTitleSnapshot: title,
      accessLevel: selectedAccess,
      recipientLabel: bundle?.client?.clientName ?? "Client",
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
                Shared Records
              </h1>
            </div>
          </div>

          <Button
            actionIcon="action.add"
            onClick={() => setSharePickerOpen(true)}
            disabled={(bundle?.clientDogs.length ?? 0) === 0}
          >
            Share Existing Record
          </Button>
        </div>

        {(bundle?.shared ?? []).length === 0 ? (
          <EmptyState
            icon="history"
            title="No Shared Records Yet"
            description="Share non-private sessions, goals or competitions directly with this client."
          />
        ) : (
          <div className="space-y-2.5">
            {bundle!.shared.map((entry) => (
              <Card key={entry.id} className="flex flex-wrap items-center justify-between gap-3">
                <Link
                  href={resolveHref(entry) as Route}
                  className="min-w-0 flex-1 hover:text-[var(--accent-mint)]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-inter text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                      {entry.sourceType}
                    </span>
                    <span className="font-inter text-[11px] text-[var(--text-muted)]">
                      {entry.shareStatus.replace("_", " ")} ·{" "}
                      {entry.accessLevel.replace("_", " ")}
                    </span>
                  </div>
                  <p className="mt-1 truncate font-inter text-[14px] font-semibold">
                    {entry.recordTitleSnapshot}
                  </p>
                </Link>

                <Button
                  variant="secondary"
                  onClick={() => {
                    setSelectedAccess(entry.accessLevel);
                    setManageEntry(entry);
                  }}
                >
                  Manage Sharing
                </Button>
              </Card>
            ))}
          </div>
        )}

        {/* Sharing Audit Trail */}
        <section className="space-y-3">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Sharing History
          </h2>
          {!bundle?.audit.length ? (
            <Card>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Access changes, shares and revocations appear chronologically here.
              </p>
            </Card>
          ) : (
            <div className="space-y-2">
              {bundle.audit.slice(0, 15).map((ev) => (
                <Card key={ev.id} padding="sm" className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-inter text-[13px] font-medium">
                      {ev.actionLabel}: {ev.recordTitleSnapshot}
                    </p>
                    <p className="font-inter text-[11px] text-[var(--text-muted)]">
                      {ev.actorLabel} → {ev.recipientLabel}
                      {ev.newAccess ? ` · ${ev.newAccess.replace("_", " ")}` : ""}
                    </p>
                  </div>
                  <span className="font-inter text-[11px] text-[var(--text-muted)]">
                    {formatRegionalDate(ev.occurredAtIso, "DD/MM/YYYY", "UTC")}
                  </span>
                </Card>
              ))}
            </div>
          )}
        </section>

        <ResponsiveModalOrSheet
          open={Boolean(manageEntry)}
          onClose={() => setManageEntry(null)}
          title="Manage Sharing"
        >
          {manageEntry ? (
            <div className="space-y-4">
              <p className="font-inter text-[14px] font-semibold">
                {manageEntry.recordTitleSnapshot}
              </p>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Access Level
                </label>
                <select
                  value={selectedAccess}
                  onChange={(e) =>
                    setSelectedAccess(e.target.value as SharedRecordAccessLevel)
                  }
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                >
                  <option value="can_view">Can View</option>
                  <option value="can_comment">Can Comment</option>
                  <option value="can_edit">Can Edit</option>
                </select>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <Button
                  variant="danger"
                  onClick={async () => {
                    await revokeSharedRecord(
                      writeCtx,
                      manageEntry.id,
                      bundle?.client?.clientName ?? "Client",
                    );
                    setManageEntry(null);
                  }}
                >
                  Revoke Access
                </Button>
                <Button
                  onClick={async () => {
                    await shareRecordWithClient(writeCtx, {
                      clientId,
                      dogId: manageEntry.dogId,
                      sourceType: manageEntry.sourceType,
                      sourceId: manageEntry.sourceId,
                      recordTitleSnapshot: manageEntry.recordTitleSnapshot,
                      accessLevel: selectedAccess,
                      recipientLabel: bundle?.client?.clientName ?? "Client",
                    });
                    setManageEntry(null);
                  }}
                >
                  Update Access
                </Button>
              </div>
            </div>
          ) : null}
        </ResponsiveModalOrSheet>

        <ResponsiveModalOrSheet
          open={sharePickerOpen}
          onClose={() => setSharePickerOpen(false)}
          title="Share Existing Record"
        >
          <div className="space-y-4">
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Private Trainer Notes are automatically excluded and cannot be shared.
            </p>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Grant Access Level
              </label>
              <select
                value={selectedAccess}
                onChange={(e) =>
                  setSelectedAccess(e.target.value as SharedRecordAccessLevel)
                }
                className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
              >
                <option value="can_view">Can View</option>
                <option value="can_comment">Can Comment</option>
                <option value="can_edit">Can Edit</option>
              </select>
            </div>
            <div className="max-h-[50vh] space-y-2 overflow-y-auto">
              {(bundle?.sessions ?? []).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={async () => {
                    await shareCandidate("session", s.id, s.dogId, s.title);
                    setSharePickerOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-left hover:border-[var(--accent-moss)]"
                >
                  <span className="truncate font-inter text-[13px] font-medium">
                    Session: {s.title}
                  </span>
                  <span className="font-inter text-[11px] text-[var(--accent-mint)]">
                    Share
                  </span>
                </button>
              ))}
              {(bundle?.goals ?? []).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={async () => {
                    await shareCandidate("goal", g.id, g.dogId, g.title);
                    setSharePickerOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-left hover:border-[var(--accent-moss)]"
                >
                  <span className="truncate font-inter text-[13px] font-medium">
                    Goal: {g.title}
                  </span>
                  <span className="font-inter text-[11px] text-[var(--accent-mint)]">
                    Share
                  </span>
                </button>
              ))}
              {(bundle?.competitions ?? []).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={async () => {
                    await shareCandidate("competition", c.id, c.dogId, c.title);
                    setSharePickerOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-left hover:border-[var(--accent-moss)]"
                >
                  <span className="truncate font-inter text-[13px] font-medium">
                    Competition: {c.title}
                  </span>
                  <span className="font-inter text-[11px] text-[var(--accent-mint)]">
                    Share
                  </span>
                </button>
              ))}
            </div>
          </div>
        </ResponsiveModalOrSheet>
      </Container>
    </TrainerPackGate>
  );
}

/**
 * Client Analytics (`/trainer/clients/[clientId]/analytics`):
 * Reuses approved Ulvenik Training & S&C chart families cleanly per real client dog.
 */
export function ClientAnalyticsView({ clientId }: { readonly clientId: string }) {
  const [selectedDogId, setSelectedDogId] = useState("");
  const [modeTab, setModeTab] = useState<"training" | "sc">("training");
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>("lifetime");
  const [periodOpen, setPeriodOpen] = useState(false);

  const tabRef = useRef<HTMLDivElement | null>(null);
  const indRef = useRef<HTMLSpanElement | null>(null);
  useSlidingIndicator(tabRef, indRef, modeTab);

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [client, dogs, sessions, skills, exercises, scActivities] =
      await Promise.all([
        db.clientRelations.get(clientId),
        db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
        db.sessions.filter((s) => !s.isDeleted).toArray(),
        db.skills.filter((sk) => !sk.isDeleted).toArray(),
        db.exercises.filter((ex) => !ex.isDeleted).toArray(),
        db.scActivities.filter((ac) => !ac.isDeleted).toArray(),
      ]);
    return {
      client: client ?? null,
      clientDogs: resolveEligibleClientDogs(client, dogs),
      sessions,
      skills,
      exercises,
      scActivities,
      todayYmd: new Date().toISOString().slice(0, 10),
    };
  }, [clientId]);

  const dogs = bundle?.clientDogs ?? [];
  const activeDogId = dogs.some((d) => d.id === selectedDogId)
    ? selectedDogId
    : (dogs[0]?.id ?? "");

  const trainingAnalytics =
    bundle && activeDogId
      ? computeTrainingTabAnalytics({
          dogId: activeDogId,
          sessions: bundle.sessions,
          skills: bundle.skills,
          exercises: bundle.exercises,
          range: dateRange,
          now: new Date(`${bundle.todayYmd}T12:00:00Z`),
        })
      : null;

  const scAnalytics =
    bundle && activeDogId
      ? computeSCAnalytics({
          dogId: activeDogId,
          sessions: bundle.sessions,
          activities: bundle.scActivities,
          range: dateRange,
          now: new Date(`${bundle.todayYmd}T12:00:00Z`),
        })
      : null;

  const initParts = (bundle?.todayYmd || "2026-11-01").split("-").map(Number);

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
                Client Progress
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPeriodOpen(true)}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[12px] font-medium"
          >
            <UlvenikIcon action="module.calendar" size={14} className="text-[var(--accent-mint)]" />
            <span>{formatTimePeriodLabel(dateRange)}</span>
          </button>
        </div>

        {dogs.length === 0 ? (
          <EmptyState
            icon="dogs"
            title="No Client Dogs Yet"
            description="Add a client dog and record sessions to inspect analytics."
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              {dogs.length > 1 ? (
                <select
                  value={activeDogId}
                  onChange={(e) => setSelectedDogId(e.target.value)}
                  className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
                >
                  {dogs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              ) : null}

              <div
                ref={tabRef}
                className="relative flex w-fit border-b border-[var(--border-hairline)]"
                role="tablist"
              >
                <span
                  ref={indRef}
                  aria-hidden="true"
                  className="ulv-sliding-indicator pointer-events-none absolute bottom-0 start-0 h-[2px] rounded-full bg-[var(--accent-mint)] opacity-0"
                />
                {(
                  [
                    { id: "training", label: "Training" },
                    { id: "sc", label: "S&C" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    data-sliding-item={t.id}
                    aria-selected={modeTab === t.id}
                    onClick={() => setModeTab(t.id)}
                    className={`min-h-[38px] border-b-2 border-transparent px-4 font-inter text-[13px] font-medium ${
                      modeTab === t.id
                        ? "text-[var(--text-primary)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <AnimatedSwap transitionKey={`${activeDogId}-${modeTab}-${dateRange}`} direction="rise">
              {modeTab === "training" && trainingAnalytics ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Card>
                      <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                        {trainingAnalytics.overview.primaryStatLabel}
                      </p>
                      <p className="mt-1 font-barlow text-[28px] font-bold">
                        {trainingAnalytics.overview.primaryStatValue}
                      </p>
                    </Card>
                    <Card>
                      <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                        {trainingAnalytics.overview.secondaryStatLabel}
                      </p>
                      <p className="mt-1 font-barlow text-[28px] font-bold text-[var(--accent-mint)]">
                        {trainingAnalytics.overview.secondaryStatValue}
                      </p>
                    </Card>
                  </div>
                  <AnalyticsLineGraph
                    title="Training Sessions"
                    subtitle="Completed client training sessions over time."
                    points={trainingAnalytics.overview.monthlySeries.map((pt) => ({
                      key: pt.monthKey,
                      label: pt.label,
                      value: pt.count,
                    }))}
                    unitLabel="sessions"
                  />
                  <MonthlyActivityHeatmap
                    heading="Activity Heatmap"
                    dayCountsByYmd={trainingAnalytics.allTimeDailyOverview}
                    initialYear={initParts[0] || 2026}
                    initialMonthZeroBased={(initParts[1] || 11) - 1}
                    unitNoun="session"
                  />
                  <WeekdayPatternsChart
                    heading="Weekday Patterns"
                    weekdayCountsMonToSun={trainingAnalytics.overview.weekdayCountsMonToSun}
                    mostActiveWeekdayLabel={trainingAnalytics.overview.mostActiveWeekdayLabel}
                    unitNoun="session"
                  />
                </div>
              ) : modeTab === "sc" && scAnalytics ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Card>
                      <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                        Total S&amp;C Sessions
                      </p>
                      <p className="mt-1 font-barlow text-[28px] font-bold">
                        {scAnalytics.overviewTotalSessions}
                      </p>
                    </Card>
                    <Card>
                      <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                        Total Duration
                      </p>
                      <p className="mt-1 font-barlow text-[28px] font-bold text-[var(--accent-mint)]">
                        {scAnalytics.overviewTotalDurationSeconds > 0
                          ? `${Math.round(scAnalytics.overviewTotalDurationSeconds / 60)}m`
                          : "0m"}
                      </p>
                    </Card>
                  </div>
                  <AnalyticsLineGraph
                    title="S&C Sessions"
                    subtitle="Conditioning frequency over time."
                    points={scAnalytics.overviewMonthlySeries.map((pt) => ({
                      key: pt.monthKey,
                      label: pt.label,
                      value: pt.count,
                    }))}
                    unitLabel="sessions"
                  />
                  <WeekdayPatternsChart
                    heading="S&C Weekday Patterns"
                    weekdayCountsMonToSun={scAnalytics.overviewWeekdayCounts}
                    mostActiveWeekdayLabel={scAnalytics.overviewMostActiveWeekday}
                    unitNoun="session"
                  />
                </div>
              ) : null}
            </AnimatedSwap>
          </>
        )}

        <TimePeriodSheet
          open={periodOpen}
          onClose={() => setPeriodOpen(false)}
          value={dateRange}
          onChange={setDateRange}
        />
      </Container>
    </TrainerPackGate>
  );
}
