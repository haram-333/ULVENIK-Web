"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  HealthCategory,
  HealthReminderRecord,
  NotificationTimingOption,
  ReminderRepeatRule,
} from "@/core/db/schema";
import { formatRegionalDate, formatRegionalTime } from "@/core/domain/datetime";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  completeHealthReminderWithRecurrence,
  softDeleteHealthReminder,
  upsertHealthReminder,
} from "@/core/repositories/health-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

const REMINDER_TYPES: ReadonlyArray<{
  readonly value: HealthCategory | "titre_test" | "custom";
  readonly label: string;
}> = [
  { value: "medication", label: "Medication" },
  { value: "supplement", label: "Supplement" },
  { value: "vaccination", label: "Vaccination" },
  { value: "titre_test", label: "Titre Test" },
  { value: "parasite_prevention", label: "Parasite Prevention" },
  { value: "vet_visit", label: "Vet Appointment" },
  { value: "other", label: "Other" },
];

export function HealthRemindersView({
  dogId,
  initialAddOpen = false,
}: {
  dogId: string;
  initialAddOpen?: boolean;
}) {
  const accountCtx = useActiveAccountContext();
  const dateFmt = accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY";
  const timeFmt = accountCtx.account?.regional.timeFormat ?? "24h";
  const tzIana = accountCtx.account?.regional.timeZoneIana ?? "UTC";

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, reminders, healthRecords] = await Promise.all([
      db.dogs.get(dogId),
      db.healthReminders
        .where("dogId")
        .equals(dogId)
        .filter((r) => !r.isDeleted)
        .toArray(),
      db.healthRecords
        .where("dogId")
        .equals(dogId)
        .filter((h) => !h.isDeleted && !h.isArchived)
        .toArray(),
    ]);
    return {
      dog,
      reminders,
      healthRecords,
      todayDateInput: new Date().toISOString().slice(0, 10),
    };
  }, [dogId]);

  const [formOpen, setFormOpen] = useState<boolean>(initialAddOpen);
  const [editing, setEditing] = useState<HealthReminderRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HealthReminderRecord | null>(null);

  const [title, setTitle] = useState("");
  const [remType, setRemType] = useState<HealthCategory | "titre_test" | "custom">("medication");
  const [dateInput, setDateInput] = useState("");
  const [timeInput, setTimeInput] = useState("09:00");
  const [repeatRule, setRepeatRule] = useState<ReminderRepeatRule>("none");
  const [customDays, setCustomDays] = useState("7");
  const [linkedRecordId, setLinkedRecordId] = useState("");
  const [notes, setNotes] = useState("");
  const [notifEnabled, setNotifEnabled] = useState(true);
  const [notifTiming, setNotifTiming] =
    useState<NotificationTimingOption>("at_time");
  const [saving, setSaving] = useState(false);

  const openForEdit = (rem: HealthReminderRecord | null) => {
    setEditing(rem);
    if (rem) {
      setTitle(rem.title);
      setRemType(rem.category);
      setDateInput(rem.dueAtIso.slice(0, 10));
      setTimeInput(rem.dueAtIso.slice(11, 16) || "09:00");
      setRepeatRule(rem.repeatRule);
      setCustomDays(String(rem.customIntervalDays ?? 7));
      setLinkedRecordId(rem.linkedHealthRecordId ?? "");
      setNotes(rem.notes ?? "");
      setNotifEnabled(rem.notificationsEnabled ?? true);
      setNotifTiming(rem.notificationTiming ?? "at_time");
    } else {
      setTitle("");
      setRemType("medication");
      setDateInput(snapshot?.todayDateInput ?? "");
      setTimeInput("09:00");
      setRepeatRule("none");
      setCustomDays("7");
      setLinkedRecordId("");
      setNotes("");
      setNotifEnabled(true);
      setNotifTiming("at_time");
    }
    setFormOpen(true);
  };

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dStr = dateInput || snapshot?.todayDateInput;
    if (!title.trim() || !dStr || saving) return;

    setSaving(true);
    try {
      const dueAtIso = new Date(`${dStr}T${timeInput || "09:00"}:00Z`).toISOString();
      await upsertHealthReminder(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          id: editing?.id,
          dogId,
          title,
          category: remType,
          linkedHealthRecordId: linkedRecordId || null,
          dueAtIso,
          repeatRule,
          customIntervalDays:
            repeatRule === "custom" ? Math.max(1, Number(customDays) || 7) : null,
          notes,
          notificationsEnabled: notifEnabled,
          notificationTiming: notifTiming,
        },
      );
      setFormOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const dog = snapshot?.dog;
  const reminders = snapshot?.reminders ?? [];
  const upcoming = reminders
    .filter((r) => r.actionStatus === "pending")
    .sort((a, b) => a.dueAtIso.localeCompare(b.dueAtIso));
  const completed = reminders
    .filter((r) => r.actionStatus !== "pending")
    .sort((a, b) =>
      (b.completedAtIso ?? b.dueAtIso).localeCompare(a.completedAtIso ?? a.dueAtIso),
    );

  return (
    <Container preset="workspace" className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={`/dogs/${dogId}?tab=health` as Route}
            aria-label="Back to Health Tab"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>
          <div>
            <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
              Health Reminders
            </h1>
            {dog ? (
              <p className="mt-1 font-inter text-[13px] text-[var(--text-secondary)]">
                {dog.name}
              </p>
            ) : null}
          </div>
        </div>

        <Button
          variant="primary"
          actionIcon="action.add"
          onClick={() => openForEdit(null)}
        >
          Add Reminder
        </Button>
      </div>

      {/* Upcoming Reminders (Soonest First) */}
      <section className="space-y-3">
        <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
          Upcoming Reminders
        </h2>
        {upcoming.length === 0 ? (
          <EmptyState
            icon="notifications"
            title="No Upcoming Reminders"
            description="Add reminders for medications, supplements, vaccinations, parasite prevention, or vet appointments."
            action={
              <Button
                variant="primary"
                actionIcon="action.add"
                onClick={() => openForEdit(null)}
              >
                Add Reminder
              </Button>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {upcoming.map((rem) => (
              <Card
                key={rem.id}
                padding="sm"
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-inter text-[15px] font-semibold">
                    {rem.title}
                  </p>
                  <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                    {formatRegionalDate(rem.dueAtIso, dateFmt, tzIana)} ·{" "}
                    {formatRegionalTime(rem.dueAtIso, timeFmt, tzIana)}
                    {rem.repeatRule !== "none" ? ` · Repeats ${rem.repeatRule}` : ""}
                  </p>
                  {rem.linkedHealthRecordId ? (
                    <Link
                      href={`/dogs/${dogId}/health/records/${rem.linkedHealthRecordId}` as Route}
                      className="mt-1 inline-block font-inter text-[12px] text-[var(--accent-mint)] hover:underline"
                    >
                      View Linked Record
                    </Link>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    actionIcon="action.completed"
                    className="min-h-[34px] px-3 py-1 text-[12px]"
                    onClick={() =>
                      void completeHealthReminderWithRecurrence(
                        {
                          ownerUserId: accountCtx.ownerUserId,
                          deviceId: accountCtx.deviceId,
                        },
                        rem.id,
                        "completed",
                      )
                    }
                  >
                    Complete
                  </Button>
                  <Button
                    variant="secondary"
                    className="min-h-[34px] px-2.5 py-1 text-[12px]"
                    onClick={() => openForEdit(rem)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="danger"
                    className="min-h-[34px] px-2.5 py-1 text-[12px]"
                    onClick={() => setDeleteTarget(rem)}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Completed Reminders History */}
      {completed.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Completed Reminders
          </h2>
          <div className="space-y-2">
            {completed.map((rem) => (
              <Card
                key={rem.id}
                padding="sm"
                className="flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-inter text-[14px] font-medium">
                    {rem.title}
                  </p>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    {formatRegionalDate(rem.completedAtIso ?? rem.dueAtIso, dateFmt, tzIana)} ·{" "}
                    <span className="capitalize">{rem.actionStatus}</span>
                  </p>
                </div>
                <Button
                  variant="danger"
                  className="min-h-[32px] px-2.5 py-1 text-[12px]"
                  onClick={() => setDeleteTarget(rem)}
                >
                  Delete
                </Button>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      {/* Add / Edit Reminder Modal */}
      <ResponsiveModalOrSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit Reminder" : "Add Reminder"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="rem-title"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Reminder Title
            </label>
            <input
              id="rem-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Booster Vaccination"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block font-inter text-[12px] text-[var(--text-secondary)]">
                Type
              </label>
              <select
                value={remType}
                onChange={(e) =>
                  setRemType(e.target.value as HealthCategory | "titre_test" | "custom")
                }
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[14px]"
              >
                {REMINDER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block font-inter text-[12px] text-[var(--text-secondary)]">
                Repeat
              </label>
              <select
                value={repeatRule}
                onChange={(e) => setRepeatRule(e.target.value as ReminderRepeatRule)}
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[14px]"
              >
                <option value="none">None</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>

          {repeatRule === "custom" ? (
            <div className="space-y-1.5">
              <label className="block font-inter text-[12px] text-[var(--text-secondary)]">
                Repeat Every (Days)
              </label>
              <input
                type="number"
                min={1}
                value={customDays}
                onChange={(e) => setCustomDays(e.target.value)}
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[14px]"
              />
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="rem-date"
                className="block font-inter text-[12px] text-[var(--text-secondary)]"
              >
                Date
              </label>
              <input
                id="rem-date"
                type="date"
                required
                value={dateInput || snapshot?.todayDateInput || ""}
                onChange={(e) => setDateInput(e.target.value)}
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[14px]"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="rem-time"
                className="block font-inter text-[12px] text-[var(--text-secondary)]"
              >
                Time (Optional)
              </label>
              <input
                id="rem-time"
                type="time"
                value={timeInput}
                onChange={(e) => setTimeInput(e.target.value)}
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[14px]"
              />
            </div>
          </div>

          {(snapshot?.healthRecords?.length ?? 0) > 0 ? (
            <select
              aria-label="Linked health record"
              value={linkedRecordId}
              onChange={(e) => setLinkedRecordId(e.target.value)}
              className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[14px]"
            >
              <option value="">Linked Health Record (Optional)</option>
              {snapshot!.healthRecords.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.title}
                </option>
              ))}
            </select>
          ) : null}

          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 text-[14px]"
          />

          <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
            <label className="flex cursor-pointer items-center justify-between gap-2 font-inter text-[13px]">
              <span>Enable Notification</span>
              <input
                type="checkbox"
                checked={notifEnabled}
                onChange={(e) => setNotifEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
            {notifEnabled ? (
              <select
                value={notifTiming}
                onChange={(e) =>
                  setNotifTiming(e.target.value as NotificationTimingOption)
                }
                className="min-h-[38px] w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[13px]"
              >
                <option value="at_time">At scheduled time</option>
                <option value="1_hour_before">1 hour before</option>
                <option value="1_day_before">1 day before</option>
                <option value="custom">Custom</option>
              </select>
            ) : null}
          </div>

          <Button
            type="submit"
            variant="primary"
            actionIcon="action.save"
            fullWidth
            disabled={saving || !title.trim()}
          >
            {saving ? "Saving…" : "Save Reminder"}
          </Button>
        </form>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Reminder?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Remove &ldquo;{deleteTarget?.title}&rdquo; permanently?
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (!deleteTarget) return;
                await softDeleteHealthReminder(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  deleteTarget.id,
                );
                setDeleteTarget(null);
              }}
            >
              Delete Reminder
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
