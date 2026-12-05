"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  DogRecord,
  SessionCategory,
  SessionRecord,
} from "@/core/db/schema";
import { hasSportPack } from "@/core/permissions/rbac";
import type { ActiveUserContext } from "@/core/repositories/account-repository";
import {
  addToSchedule,
  type ScheduleEntryKind,
} from "@/core/repositories/home-repository";
import { generateRecordId } from "@/core/sync/offline-engine";
import {
  commitLocalEntityMutation,
  createBaseFields,
} from "@/core/sync/sync-engine";
import { Button } from "@/design-system/components/Button";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

export function StartSessionModal({
  open,
  onClose,
  dogs,
  accountCtx,
  onStartedCategory,
}: {
  open: boolean;
  onClose: () => void;
  dogs: readonly DogRecord[];
  accountCtx: ActiveUserContext;
  onStartedCategory: (category: SessionCategory) => void;
}) {
  const sportActive = hasSportPack(accountCtx.entitlements);

  return (
    <ResponsiveModalOrSheet
      open={open}
      onClose={onClose}
      title="Start Session"
    >
      {dogs.length === 0 ? (
        <EmptyState
          icon="dogs"
          title="No Dogs Yet"
          description="Add a dog before starting a session so your training records belong to the right profile."
          action={
            <Link
              href="/dogs/new"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
            >
              <UlvenikIcon action="action.add" size={18} />
              <span>Add Dog</span>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Choose what type of session you want to record:
          </p>

          <button
            type="button"
            onClick={() => {
              onClose();
              onStartedCategory("training");
            }}
            className="flex min-h-[64px] w-full items-center justify-between rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-left transition-colors hover:border-[var(--accent-moss)]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--accent-primary)]/15 text-[var(--accent-mint)]">
                <UlvenikIcon action="nav.training" size={20} />
              </div>
              <div>
                <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
                  Training Session
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  Skills, exercises, notes, media and optional timer
                </p>
              </div>
            </div>
            <UlvenikIcon
              action="action.details"
              size={18}
              className="text-[var(--text-muted)]"
            />
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onStartedCategory("sc");
            }}
            className="flex min-h-[64px] w-full items-center justify-between rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-left transition-colors hover:border-[var(--accent-moss)]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                <UlvenikIcon action="module.sc" size={20} />
              </div>
              <div>
                <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
                  Strength &amp; Conditioning
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  Conditioning activities, measurements and notes
                </p>
              </div>
            </div>
            <UlvenikIcon
              action="action.details"
              size={18}
              className="text-[var(--text-muted)]"
            />
          </button>

          {sportActive ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartedCategory("sport");
              }}
              className="flex min-h-[64px] w-full items-center justify-between rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-left transition-colors hover:border-[var(--accent-moss)]"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--accent-primary)]/15 text-[var(--accent-mint)]">
                  <UlvenikIcon action="module.goals" size={20} />
                </div>
                <div>
                  <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
                    Sport Session
                  </p>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    User-created sports, sport skills and session notes
                  </p>
                </div>
              </div>
              <UlvenikIcon
                action="action.details"
                size={18}
                className="text-[var(--text-muted)]"
              />
            </button>
          ) : null}
        </div>
      )}
    </ResponsiveModalOrSheet>
  );
}

export function QuickLogModal({
  open,
  onClose,
  dogs,
  accountCtx,
  initialCategory = "training",
  defaultIso,
}: {
  open: boolean;
  onClose: () => void;
  dogs: readonly DogRecord[];
  accountCtx: ActiveUserContext;
  initialCategory?: SessionCategory;
  defaultIso?: string;
}) {
  const sportActive = hasSportPack(accountCtx.entitlements);
  const [dogId, setDogId] = useState<string>(() => dogs[0]?.id ?? "");
  const [category, setCategory] = useState<SessionCategory>(initialCategory);
  const [title, setTitle] = useState("");
  const [originalDate, setOriginalDate] = useState<string>(() =>
    (defaultIso ? new Date(defaultIso) : new Date()).toISOString().slice(0, 16),
  );
  const [durationMinutes, setDurationMinutes] = useState<string>("15");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedDogId =
    dogs.some((d) => d.id === dogId) ? dogId : (dogs[0]?.id ?? "");

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedDogId || saving) return;

    setSaving(true);
    setError(null);
    try {
      const db = getUlvenikDb();
      const ctx = {
        ownerUserId: accountCtx.ownerUserId,
        deviceId: accountCtx.deviceId,
      };
      const parsedDate = new Date(originalDate);
      const isoDate = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();
      const mins = Math.max(0, Number(durationMinutes) || 0);
      const fallbackTitle =
        category === "sc"
          ? "S&C Session"
          : category === "sport"
            ? "Sport Session"
            : "Training Session";

      const record: SessionRecord = {
        ...createBaseFields(ctx, new Date().toISOString(), generateRecordId()),
        dogId: selectedDogId,
        category,
        title: title.trim() || fallbackTitle,
        originalDate: isoDate,
        durationSeconds: Math.round(mins * 60),
        timerUsed: false,
        notes: notes.trim() || null,
        trainingItems: [],
        scItems: [],
        sportItems: [],
        rewardIds: [],
        equipmentIds: [],
        mediaIds: [],
        isDraft: false,
      };

      await commitLocalEntityMutation(db.sessions, "session", record, "create", 1);
      setTitle("");
      setNotes("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save session.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModalOrSheet open={open} onClose={onClose} title="Quick Log">
      {dogs.length === 0 ? (
        <EmptyState
          icon="dogs"
          title="No Dogs Yet"
          description="Add a dog before logging a completed session."
          action={
            <Link
              href={APP_ROUTES.dogs}
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Go to Dogs
            </Link>
          }
        />
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="ql-dog"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Dog
            </label>
            <select
              id="ql-dog"
              value={selectedDogId}
              onChange={(e) => setDogId(e.target.value)}
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
            >
              {dogs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.breed || "Dog"})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Session Type
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[
                { value: "training" as const, label: "Training" },
                { value: "sc" as const, label: "S&C" },
                ...(sportActive ? [{ value: "sport" as const, label: "Sport" }] : []),
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCategory(opt.value)}
                  className={`min-h-[42px] rounded-[10px] border px-3 font-inter text-[13px] font-medium transition-colors ${
                    category === opt.value
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ql-title"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Session Name (Optional)
            </label>
            <input
              id="ql-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Evening Recall Work"
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="ql-date"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Date &amp; Time
              </label>
              <input
                id="ql-date"
                type="datetime-local"
                value={originalDate}
                onChange={(e) => setOriginalDate(e.target.value)}
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ql-duration"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Duration (Minutes)
              </label>
              <input
                id="ql-duration"
                type="number"
                min={0}
                max={1440}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ql-notes"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Session Notes (Optional)
            </label>
            <textarea
              id="ql-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observations, conditions, breakthroughs..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
            />
          </div>

          {error ? (
            <p className="font-inter text-[12px] text-[var(--danger-text)]">
              {error}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              actionIcon="action.save"
              disabled={saving}
            >
              {saving ? "Saving…" : "Save Session"}
            </Button>
          </div>
        </form>
      )}
    </ResponsiveModalOrSheet>
  );
}

export function AddToScheduleModal({
  open,
  onClose,
  dogs,
  accountCtx,
  defaultIso,
}: {
  open: boolean;
  onClose: () => void;
  dogs: readonly DogRecord[];
  accountCtx: ActiveUserContext;
  defaultIso?: string;
}) {
  const [kind, setKind] = useState<ScheduleEntryKind>("training");
  const [dogId, setDogId] = useState<string>(() => dogs[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [scheduledAt, setScheduledAt] = useState<string>(() => {
    const dt = defaultIso ? new Date(defaultIso) : new Date();
    dt.setHours(dt.getHours() + 2, 0, 0, 0);
    return dt.toISOString().slice(0, 16);
  });
  const [saving, setSaving] = useState(false);

  const selectedDogId =
    dogs.some((d) => d.id === dogId) ? dogId : (dogs[0]?.id ?? "");

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedDogId || !title.trim() || saving) return;

    setSaving(true);
    try {
      const parsed = new Date(scheduledAt);
      const iso = Number.isNaN(parsed.getTime())
        ? new Date().toISOString()
        : parsed.toISOString();

      await addToSchedule(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          kind,
          dogId: selectedDogId,
          title,
          scheduledAtIso: iso,
        },
      );
      setTitle("");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModalOrSheet
      open={open}
      onClose={onClose}
      title="Add to Schedule"
    >
      {dogs.length === 0 ? (
        <EmptyState
          icon="dogs"
          title="No Dogs Yet"
          description="Add a dog before adding scheduled sessions or reminders."
        />
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <span className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Type
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                { value: "training" as const, label: "Training" },
                { value: "sc" as const, label: "S&C" },
                { value: "custom_reminder" as const, label: "Custom Reminder" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setKind(opt.value)}
                  className={`min-h-[42px] rounded-[10px] border px-3 font-inter text-[13px] font-medium transition-colors ${
                    kind === opt.value
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sched-dog"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Dog
            </label>
            <select
              id="sched-dog"
              value={selectedDogId}
              onChange={(e) => setDogId(e.target.value)}
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
            >
              {dogs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sched-title"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Title
            </label>
            <input
              id="sched-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === "custom_reminder"
                  ? "e.g. Medication dose or vet follow-up"
                  : "e.g. Morning Heelwork"
              }
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sched-dt"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Date &amp; Time
            </label>
            <input
              id="sched-dt"
              type="datetime-local"
              required
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              actionIcon="action.save"
              disabled={saving || !title.trim()}
            >
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      )}
    </ResponsiveModalOrSheet>
  );
}
