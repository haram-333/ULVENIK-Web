"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  GoalAutoSourceKey,
  GoalCategoryKey,
  GoalLinkedRecordRef,
  GoalMilestoneItem,
  GoalPriority,
  GoalRecord,
  NotificationTimingOption,
  ReminderRepeatRule,
} from "@/core/db/schema";
import {
  GOAL_CATEGORIES,
  detectSimilarGoalTitle,
  normalizeGoalLinkedRefs,
} from "@/core/domain/goals";
import { hasSportPack, hasTrainerPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { upsertGoalRecord } from "@/core/repositories/goals-repository";
import { generateRecordId } from "@/core/sync/offline-engine";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "@/features/dogs/DogPhoto";
import { DogPickerSheet } from "@/features/dogs/DogPickerSheet";

const AUTO_SOURCES: ReadonlyArray<{
  readonly key: GoalAutoSourceKey;
  readonly label: string;
  readonly defaultUnit: string;
}> = [
  { key: "training_sessions", label: "Training Sessions", defaultUnit: "Sessions" },
  { key: "skill_sessions", label: "Specific Skill Sessions", defaultUnit: "Sessions" },
  { key: "exercise_sessions", label: "Specific Exercise Sessions", defaultUnit: "Sessions" },
  { key: "sc_sessions", label: "S&C Sessions", defaultUnit: "Sessions" },
  { key: "sc_activity_sessions", label: "Specific S&C Activity", defaultUnit: "Sessions" },
  { key: "weight_records", label: "Weight Records", defaultUnit: "Records" },
  { key: "health_records", label: "Health Records", defaultUnit: "Records" },
  { key: "photos_uploaded", label: "Photos Uploaded", defaultUnit: "Photos" },
  { key: "videos_uploaded", label: "Videos Uploaded", defaultUnit: "Videos" },
];

export function GoalFormView({
  initialDogId,
  existingGoal,
}: {
  initialDogId?: string | null;
  existingGoal?: GoalRecord | null;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const trainerEnabled = hasTrainerPack(accountCtx.entitlements);
  const sportEnabled = hasSportPack(accountCtx.entitlements);

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dogs, goals, skills, exercises, scActivities, healthRecords] =
      await Promise.all([
        db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
        db.goals.filter((g) => !g.isDeleted).toArray(),
        db.skills.filter((s) => !s.isDeleted && !s.isArchived).toArray(),
        db.exercises.filter((e) => !e.isDeleted && !e.isArchived).toArray(),
        db.scActivities.filter((a) => !a.isDeleted && !a.isArchived).toArray(),
        db.healthRecords.filter((h) => !h.isDeleted && !h.isArchived).toArray(),
      ]);
    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      goals,
      skills,
      exercises,
      scActivities,
      healthRecords,
    };
  }, []);

  const accessibleDogs = (snapshot?.dogs ?? []).filter(
    (d) => trainerEnabled || d.ownershipGroup === "my_dogs",
  );

  const [dogId, setDogId] = useState<string>(
    existingGoal?.dogId ?? initialDogId ?? "",
  );
  const activeDogId = accessibleDogs.some((d) => d.id === dogId)
    ? dogId
    : (accessibleDogs[0]?.id ?? "");
  const activeDog = accessibleDogs.find((d) => d.id === activeDogId) ?? null;

  const [title, setTitle] = useState<string>(existingGoal?.title ?? "");
  const [description, setDescription] = useState<string>(
    existingGoal?.description ?? "",
  );
  const [category, setCategory] = useState<GoalCategoryKey>(
    existingGoal?.category ?? "training",
  );
  const [customCategoryLabel, setCustomCategoryLabel] = useState<string>(
    existingGoal?.customCategoryLabel ?? "",
  );
  const [method, setMethod] = useState<"automatic" | "manual">(
    existingGoal?.autoTrackQualifyingSessions ? "automatic" : "manual",
  );
  const [manualMode, setManualMode] = useState<"measurable" | "milestone">(
    existingGoal?.mode ?? "measurable",
  );
  const [autoSource, setAutoSource] = useState<GoalAutoSourceKey>(
    existingGoal?.autoSource ?? "training_sessions",
  );
  const [targetValue, setTargetValue] = useState<string>(
    existingGoal?.targetValue ? String(existingGoal.targetValue) : "20",
  );
  const [unit, setUnit] = useState<string>(existingGoal?.unit ?? "Sessions");
  const [milestones, setMilestones] = useState<GoalMilestoneItem[]>(
    existingGoal?.milestones ? [...existingGoal.milestones] : [],
  );
  const [newMilestoneText, setNewMilestoneText] = useState("");
  const [linkedRefs, setLinkedRefs] = useState<GoalLinkedRecordRef[]>(
    existingGoal ? [...normalizeGoalLinkedRefs(existingGoal)] : [],
  );
  const [priority, setPriority] = useState<GoalPriority | null>(
    existingGoal?.priority ?? null,
  );
  const [dueDateIso, setDueDateIso] = useState<string>(
    existingGoal?.dueDateIso?.slice(0, 10) ?? "",
  );
  const [reminderEnabled, setReminderEnabled] = useState<boolean>(
    Boolean(existingGoal?.reminderEnabled),
  );
  const [reminderRepeat, setReminderRepeat] = useState<ReminderRepeatRule>(
    existingGoal?.reminderRepeatRule ?? "none",
  );
  const [reminderLead, setReminderLead] = useState<NotificationTimingOption>(
    existingGoal?.reminderLeadOption ?? "1_day_before",
  );
  const [notes, setNotes] = useState<string>(existingGoal?.notes ?? "");

  const [dogPickerOpen, setDogPickerOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkSearch, setLinkSearch] = useState("");
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const duplicateMatch =
    activeDogId && title.trim()
      ? detectSimilarGoalTitle(
          snapshot?.goals ?? [],
          activeDogId,
          title,
          existingGoal?.id,
        )
      : null;

  const dogSkills = (snapshot?.skills ?? []).filter((s) => s.dogId === activeDogId);
  const dogExercises = (snapshot?.exercises ?? []).filter(
    (e) => e.dogId === activeDogId,
  );
  const dogSC = (snapshot?.scActivities ?? []).filter((a) => a.dogId === activeDogId);
  const dogHealth = (snapshot?.healthRecords ?? []).filter(
    (h) => h.dogId === activeDogId,
  );

  const availableLinkCandidates: readonly GoalLinkedRecordRef[] = [
    ...dogSkills.map((s) => ({
      refType: "skill" as const,
      refId: s.id,
      labelSnapshot: `Skill: ${s.name}`,
    })),
    ...dogExercises.map((ex) => ({
      refType: "exercise" as const,
      refId: ex.id,
      labelSnapshot: `Exercise: ${ex.name}`,
    })),
    ...dogSC.map((act) => ({
      refType: "sc_activity" as const,
      refId: act.id,
      labelSnapshot: `S&C: ${act.name}`,
    })),
    ...dogHealth.map((h) => ({
      refType: "health_record" as const,
      refId: h.id,
      labelSnapshot: `Health: ${h.title}`,
    })),
  ].filter(
    (item) =>
      !linkSearch.trim() ||
      (item.labelSnapshot ?? "").toLowerCase().includes(linkSearch.trim().toLowerCase()),
  );

  const toggleLinkRef = (candidate: GoalLinkedRecordRef) => {
    const exists = linkedRefs.some((r) => r.refId === candidate.refId);
    setLinkedRefs((prev) =>
      exists ? prev.filter((r) => r.refId !== candidate.refId) : [...prev, candidate],
    );
    setDirty(true);
  };

  const handleBack = () => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    router.push((existingGoal ? `/goals/${existingGoal.id}` : "/goals") as Route);
  };

  const isSubmitDisabled =
    saving ||
    !activeDogId ||
    !title.trim() ||
    (method === "automatic" && (!targetValue.trim() || Number(targetValue) <= 0));

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Please enter a goal title.");
      return;
    }
    if (method === "automatic" && (!targetValue.trim() || Number(targetValue) <= 0)) {
      setError("Please enter a positive numeric target for an Automatic Goal.");
      return;
    }
    if (saving) return;

    setSaving(true);
    setError(null);
    try {
      const resolvedMode = method === "automatic" ? "measurable" : manualMode;
      const numTarget =
        resolvedMode === "measurable" ? Math.max(1, Number(targetValue) || 100) : null;

      const saved = await upsertGoalRecord(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          id: existingGoal?.id,
          dogId: activeDogId,
          title,
          description,
          category,
          customCategoryLabel:
            category === "custom" ? customCategoryLabel : null,
          mode: resolvedMode,
          targetValue: numTarget,
          unit:
            resolvedMode === "measurable"
              ? unit.trim() || (method === "manual" ? "%" : "Sessions")
              : null,
          milestones: resolvedMode === "milestone" ? milestones : undefined,
          dueDateIso: dueDateIso ? new Date(`${dueDateIso}T12:00:00Z`).toISOString() : null,
          priority,
          linkedRefs,
          autoSource: method === "automatic" ? autoSource : null,
          autoTrackQualifyingSessions: method === "automatic",
          notes,
          reminderEnabled,
          reminderDueIso: dueDateIso
            ? new Date(`${dueDateIso}T09:00:00Z`).toISOString()
            : null,
          reminderRepeatRule: reminderRepeat,
          reminderLeadOption: reminderLead,
        },
      );
      router.replace(`/goals/${saved.id}` as Route);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save goal.");
    } finally {
      setSaving(false);
    }
  };

  if (snapshot !== undefined && accessibleDogs.length === 0) {
    return (
      <Container preset="settings" className="space-y-6">
        <EmptyState
          icon="dogs"
          title="No Dogs Yet"
          description="Add a dog first so your goals stay linked to a profile."
          action={
            <Link
              href="/dogs/new"
              className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Add Dog
            </Link>
          }
        />
      </Container>
    );
  }

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium"
        >
          Cancel
        </button>
        <h1 className="truncate font-barlow text-[26px] font-extrabold uppercase leading-none sm:text-[32px]">
          {existingGoal ? "Edit Goal" : "Create Goal"}
        </h1>
        <span className="w-[70px]" aria-hidden="true" />
      </div>

      {/* Selected Dog Card (Zero subscription promo badges per `Dogs & Goals p. 2`) */}
      {activeDog ? (
        <button
          type="button"
          onClick={() => setDogPickerOpen(true)}
          className="flex w-full items-center justify-between gap-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 py-3 text-left hover:border-[var(--accent-moss)]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <DogPhoto
              mediaId={activeDog.thumbnailMediaId}
              alt={activeDog.name}
              className="h-11 w-11 shrink-0 rounded-[10px]"
              iconSize={18}
            />
            <div className="min-w-0">
              <p className="truncate font-inter text-[15px] font-semibold">
                {activeDog.name}
              </p>
              <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                {activeDog.breed || "Mixed"} ·{" "}
                {activeDog.ownershipGroup === "client_dogs"
                  ? "Client Dog"
                  : "My Dog"}
              </p>
            </div>
          </div>
          <span className="font-inter text-[12px] font-medium text-[var(--accent-mint)]">
            Switch Dog
          </span>
        </button>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <Card padding="lg" className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="goal-title-input"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Goal Title
            </label>
            <input
              id="goal-title-input"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setDirty(true);
                if (error) setError(null);
              }}
              placeholder="e.g. Complete 20 Recall Sessions"
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[15px]"
            />
            {duplicateMatch ? (
              <div className="rounded-[10px] border border-[var(--accent-mint)]/50 bg-[var(--accent-primary)]/12 px-3 py-2 font-inter text-[12px] text-[var(--text-secondary)]">
                A Goal with a similar title already exists.{" "}
                <Link
                  href={`/goals/${duplicateMatch.id}/edit` as Route}
                  className="font-medium text-[var(--accent-mint)] underline"
                >
                  Edit Existing Goal
                </Link>{" "}
                or continue creating another.
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="goal-desc-input"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Description (Optional)
            </label>
            <textarea
              id="goal-desc-input"
              rows={2}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setDirty(true);
              }}
              placeholder="Why this goal matters and what success looks like..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[14px]"
            />
          </div>

          {/* Goal Category */}
          <div className="space-y-2">
            <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Goal Category
            </label>
            <div className="flex flex-wrap gap-2">
              {GOAL_CATEGORIES.filter((c) => !c.sportOnly || sportEnabled).map(
                (c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => {
                      setCategory(c.key);
                      setDirty(true);
                    }}
                    className={`min-h-[38px] rounded-[10px] border px-3.5 font-inter text-[13px] font-medium ${
                      category === c.key
                        ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {c.label}
                  </button>
                ),
              )}
            </div>
            {category === "custom" ? (
              <input
                type="text"
                value={customCategoryLabel}
                onChange={(e) => {
                  setCustomCategoryLabel(e.target.value);
                  setDirty(true);
                }}
                placeholder="Enter custom category name"
                className="mt-2 min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
              />
            ) : null}
          </div>

          {/* Completion Method: Manual vs Automatic */}
          <div className="space-y-2.5">
            <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Progress Tracking
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setMethod("manual");
                  if (!existingGoal) setUnit("%");
                  setDirty(true);
                }}
                className={`rounded-[12px] border p-3.5 text-left transition-colors ${
                  method === "manual"
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                    : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                }`}
              >
                <p className="font-inter text-[14px] font-semibold">Manual</p>
                <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                  Track and update your progress manually.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMethod("automatic");
                  if (unit === "%") setUnit("Sessions");
                  setDirty(true);
                }}
                className={`rounded-[12px] border p-3.5 text-left transition-colors ${
                  method === "automatic"
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                    : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                }`}
              >
                <p className="font-inter text-[14px] font-semibold">Automatic</p>
                <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                  Progress updates automatically from qualifying linked sessions and activities.
                </p>
              </button>
            </div>
          </div>

          {/* Automatic Source & Target OR Manual Mode Target/Milestones */}
          {method === "automatic" ? (
            <div className="space-y-4 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
              <div className="space-y-1.5">
                <label className="block font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                  Qualifying Activity Source
                </label>
                <select
                  value={autoSource}
                  onChange={(e) => {
                    const nextKey = e.target.value as GoalAutoSourceKey;
                    setAutoSource(nextKey);
                    const found = AUTO_SOURCES.find((a) => a.key === nextKey);
                    if (found) setUnit(found.defaultUnit);
                    setDirty(true);
                  }}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[14px]"
                >
                  {AUTO_SOURCES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] text-[var(--text-secondary)]">
                    Target Value
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={targetValue}
                    onChange={(e) => {
                      setTargetValue(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[14px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block font-inter text-[12px] text-[var(--text-secondary)]">
                    Unit
                  </label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => {
                      setUnit(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Sessions"
                    className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[14px]"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setManualMode("measurable");
                    setDirty(true);
                  }}
                  className={`min-h-[42px] rounded-[10px] border px-3 font-inter text-[13px] font-medium ${
                    manualMode === "measurable"
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-section)]"
                  }`}
                >
                  Measurable Target
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManualMode("milestone");
                    setDirty(true);
                  }}
                  className={`min-h-[42px] rounded-[10px] border px-3 font-inter text-[13px] font-medium ${
                    manualMode === "milestone"
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-section)]"
                  }`}
                >
                  Open-Ended / Milestones
                </button>
              </div>

              {manualMode === "measurable" ? (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] text-[var(--text-secondary)]">
                      Target Value
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={targetValue}
                      onChange={(e) => {
                        setTargetValue(e.target.value);
                        setDirty(true);
                      }}
                      className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[14px]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block font-inter text-[12px] text-[var(--text-secondary)]">
                      Unit (%, Sessions, etc.)
                    </label>
                    <input
                      type="text"
                      value={unit}
                      onChange={(e) => {
                        setUnit(e.target.value);
                        setDirty(true);
                      }}
                      placeholder="%"
                      className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[14px]"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    Add optional user-defined milestones (no fake percentages will be added).
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newMilestoneText}
                      onChange={(e) => setNewMilestoneText(e.target.value)}
                      placeholder="Add milestone step..."
                      className="min-h-[40px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[13px]"
                    />
                    <Button
                      variant="secondary"
                      onClick={() => {
                        if (!newMilestoneText.trim()) return;
                        setMilestones((prev) => [
                          ...prev,
                          {
                            id: generateRecordId(),
                            title: newMilestoneText.trim(),
                            completed: false,
                          },
                        ]);
                        setNewMilestoneText("");
                        setDirty(true);
                      }}
                    >
                      Add
                    </Button>
                  </div>
                  {milestones.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 py-2 text-[13px]"
                    >
                      <span>{m.title}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setMilestones((prev) => prev.filter((x) => x.id !== m.id))
                        }
                        className="text-[12px] text-[var(--danger-text)] hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Link a Record (Searchable Multi-Select across Dog's Skills, Exercises, S&C, Health) */}
          <div className="space-y-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
                  Link a Record (Optional)
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  Linking alone does not advance progress; qualifying events count automatically when enabled.
                </p>
              </div>
              <Button variant="secondary" className="w-full shrink-0 whitespace-nowrap sm:w-auto" onClick={() => setLinkModalOpen(true)}>
                Select ({linkedRefs.length})
              </Button>
            </div>
            {linkedRefs.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {linkedRefs.map((ref) => (
                  <button
                    key={ref.refId}
                    type="button"
                    onClick={() => toggleLinkRef(ref)}
                    className="rounded-full border border-[var(--accent-mint)]/50 bg-[var(--accent-primary)]/15 px-3 py-1 font-inter text-[12px] text-[var(--accent-mint)]"
                  >
                    {ref.labelSnapshot ?? ref.refType} ×
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Priority (Optional — STRICTLY no default selection per `Dogs & Goals p. 3`) */}
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Priority (Optional)
            </label>
            <div className="flex gap-2">
              {(["low", "medium", "high"] as const).map((p) => {
                const selected = priority === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setPriority((prev) => (prev === p ? null : p));
                      setDirty(true);
                    }}
                    className={`min-h-[38px] flex-1 rounded-[10px] border font-inter text-[13px] font-medium capitalize ${
                      selected
                        ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Due Date + Clear */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="goal-due-date"
                className="font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Due Date (Optional)
              </label>
              {dueDateIso ? (
                <button
                  type="button"
                  onClick={() => {
                    setDueDateIso("");
                    setDirty(true);
                  }}
                  className="font-inter text-[12px] text-[var(--accent-mint)] hover:underline"
                >
                  Clear Date
                </button>
              ) : null}
            </div>
            <input
              id="goal-due-date"
              type="date"
              value={dueDateIso}
              onChange={(e) => {
                setDueDateIso(e.target.value);
                setDirty(true);
              }}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
            />
          </div>

          {/* Optional Reminder (OFF by default per `Dogs & Goals p. 3`) */}
          <div className="space-y-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <UlvenikIcon
                  action="meta.notifications"
                  size={17}
                  className="text-[var(--accent-mint)]"
                />
                <span className="font-inter text-[13px] font-medium">
                  Reminder Notification (Optional)
                </span>
              </div>
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => {
                  setReminderEnabled(e.target.checked);
                  setDirty(true);
                }}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
            {reminderEnabled ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  aria-label="Goal reminder repeat"
                  value={reminderRepeat}
                  onChange={(e) => {
                    setReminderRepeat(e.target.value as ReminderRepeatRule);
                    setDirty(true);
                  }}
                  className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[13px]"
                >
                  <option value="none">Repeat: None</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
                <select
                  aria-label="Goal reminder timing"
                  value={reminderLead}
                  onChange={(e) => {
                    setReminderLead(e.target.value as NotificationTimingOption);
                    setDirty(true);
                  }}
                  className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[13px]"
                >
                  <option value="at_time">At scheduled time</option>
                  <option value="1_hour_before">1 hour before</option>
                  <option value="1_day_before">1 day before</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="goal-notes-input"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Notes (Optional)
            </label>
            <textarea
              id="goal-notes-input"
              rows={3}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setDirty(true);
              }}
              placeholder="Progress observations, challenges, or future ideas..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[14px]"
            />
          </div>
        </Card>

        {error ? (
          <p className="font-inter text-[13px] text-[var(--danger-text)]">{error}</p>
        ) : null}

        <Button
          type="submit"
          variant="primary"
          actionIcon="action.save"
          fullWidth
          disabled={isSubmitDisabled}
        >
          {saving ? "Saving…" : existingGoal ? "Save Changes" : "Save Goal"}
        </Button>
      </form>

      <DogPickerSheet
        open={dogPickerOpen}
        onClose={() => setDogPickerOpen(false)}
        dogs={accessibleDogs}
        selectedDogId={activeDogId}
        onSelectDog={(d) => {
          setDogId(d.id);
          setLinkedRefs([]);
          setDirty(true);
        }}
      />

      {/* Searchable Multi-Select Link Records Sheet */}
      <ResponsiveModalOrSheet
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        title="Link a Record"
      >
        <div className="space-y-4">
          <input
            type="search"
            value={linkSearch}
            onChange={(e) => setLinkSearch(e.target.value)}
            placeholder="Search skills, exercises, S&C, or health..."
            className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
          />

          {availableLinkCandidates.length === 0 ? (
            <p className="py-6 text-center font-inter text-[13px] text-[var(--text-muted)]">
              No user-created records found for this dog yet.
            </p>
          ) : (
            <div className="max-h-[45vh] space-y-2 overflow-y-auto">
              {availableLinkCandidates.map((cand) => {
                const checked = linkedRefs.some((r) => r.refId === cand.refId);
                return (
                  <button
                    key={cand.refId}
                    type="button"
                    onClick={() => toggleLinkRef(cand)}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] border px-3.5 text-left text-[13px] ${
                      checked
                        ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <span className="truncate font-medium">
                      {cand.labelSnapshot}
                    </span>
                    {checked ? (
                      <UlvenikIcon
                        action="action.completed"
                        size={17}
                        className="text-[var(--accent-mint)]"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}

          <Button variant="primary" fullWidth onClick={() => setLinkModalOpen(false)}>
            Done
          </Button>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title="Unsaved Changes"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Discard your changes to this goal?
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDiscardOpen(false)}>
              Keep Editing
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                router.push((existingGoal ? `/goals/${existingGoal.id}` : "/goals") as Route)
              }
            >
              Discard Changes
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
