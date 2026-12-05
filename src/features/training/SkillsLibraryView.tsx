"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { ExerciseRecord, SessionRecord, SkillRecord } from "@/core/db/schema";
import { formatRegionalDate } from "@/core/domain/datetime";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveExercise,
  archiveSkillWithExercises,
  softDeleteExercisePreservingSessions,
  softDeleteSkillPreservingSessions,
} from "@/core/repositories/training-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "@/features/dogs/DogPhoto";
import { DogPickerSheet } from "@/features/dogs/DogPickerSheet";

type SkillFilterTab = "all" | "recent" | "focus";
type SkillSortMode = "alphabetical" | "recent" | "created";

function findLastTrainedIso(
  sessions: readonly SessionRecord[],
  skillId: string,
): string | null {
  let latest: string | null = null;
  for (const s of sessions) {
    if (s.isDeleted || s.isDraft || s.isScheduled || s.category !== "training") {
      continue;
    }
    if (!s.trainingItems.some((item) => item.skillId === skillId)) continue;
    if (!latest || s.originalDate > latest) latest = s.originalDate;
  }
  return latest;
}

export function SkillsLibraryView({ dogId }: { dogId: string }) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const data = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [allDogs, dog, skills, exercises, sessions] = await Promise.all([
      db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
      db.dogs.get(dogId),
      db.skills.where("dogId").equals(dogId).filter((s) => !s.isDeleted).toArray(),
      db.exercises.where("dogId").equals(dogId).filter((e) => !e.isDeleted).toArray(),
      db.sessions.where("dogId").equals(dogId).filter((s) => !s.isDeleted).toArray(),
    ]);
    return {
      allDogs: allDogs.sort((a, b) => a.name.localeCompare(b.name)),
      dog: dog && !dog.isDeleted ? dog : null,
      skills,
      exercises,
      sessions,
    };
  }, [dogId]);

  const [search, setSearch] = useState("");
  const [filterTab, setFilterTab] = useState<SkillFilterTab>("all");
  const [sortMode, setSortMode] = useState<SkillSortMode>("alphabetical");

  const [dogSheetOpen, setDogSheetOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [exercisesModalOpen, setExercisesModalOpen] = useState(false);
  const [manageMode, setManageMode] = useState<"skills" | "exercises" | null>(
    null,
  );
  const [sortSheetOpen, setSortSheetOpen] = useState(false);

  const dog = data?.dog ?? null;
  const allSkills = data?.skills ?? [];
  const allExercises = data?.exercises ?? [];
  const activeSkills = allSkills.filter((s) => !s.isArchived);
  const activeExercises = allExercises.filter((e) => !e.isArchived);
  const sessions = data?.sessions ?? [];

  const q = search.trim().toLowerCase();

  const skillMeta = activeSkills.map((sk) => {
    const childExercises = activeExercises.filter((ex) => ex.skillId === sk.id);
    const lastTrainedIso = findLastTrainedIso(sessions, sk.id);
    return { skill: sk, exerciseCount: childExercises.length, lastTrainedIso };
  });

  const filteredSkills = skillMeta
    .filter((entry) => {
      if (filterTab === "focus" && !entry.skill.isFocusArea) return false;
      if (filterTab === "recent" && !entry.lastTrainedIso) return false;
      if (q) {
        const hay = `${entry.skill.name} ${entry.skill.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (filterTab === "recent" || sortMode === "recent") {
        const ta = a.lastTrainedIso ?? "";
        const tb = b.lastTrainedIso ?? "";
        if (ta !== tb) return tb.localeCompare(ta);
      }
      if (sortMode === "created") {
        return b.skill.createdAt.localeCompare(a.skill.createdAt);
      }
      return a.skill.name.localeCompare(b.skill.name);
    });

  if (data !== undefined && !dog) {
    return (
      <Container preset="workspace" className="space-y-6">
        <EmptyState
          icon="dogs"
          title="Dog Not Found"
          description="Select an active dog to view Skills & Exercises."
          action={
            <Link
              href="/dogs"
              className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Back to Dogs
            </Link>
          }
        />
      </Container>
    );
  }

  return (
    <Container preset="workspace" className="space-y-6">
      {/* Header: Back arrow left, centered Skills & Exercises, Overflow menu right (v58 p. 2) */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/dogs/${dogId}?tab=training` as Route}
          aria-label="Back to Dog Profile"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>

        <h1 className="truncate text-center font-barlow text-[24px] font-extrabold uppercase leading-none sm:text-[32px]">
          Skills &amp; Exercises
        </h1>

        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Skills options"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.overflow" size={18} />
        </button>
      </div>

      {/* Selected Dog Selector Card (v58 p. 3) */}
      {dog ? (
        <button
          type="button"
          onClick={() => setDogSheetOpen(true)}
          className="flex w-full items-center justify-between gap-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 py-3 text-left transition-colors hover:border-[var(--accent-moss)]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <DogPhoto
              mediaId={dog.thumbnailMediaId}
              alt={dog.name}
              className="h-11 w-11 shrink-0 rounded-[10px]"
              iconSize={18}
            />
            <div className="min-w-0">
              <p className="truncate font-inter text-[15px] font-semibold">
                {dog.name}
              </p>
              <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                {dog.breed || "Mixed"} ·{" "}
                {dog.ownershipGroup === "client_dogs" ? "Client Dog" : "My Dog"}
              </p>
            </div>
          </div>
          <span className="font-inter text-[12px] font-medium text-[var(--accent-mint)]">
            Switch Dog
          </span>
        </button>
      ) : null}

      {/* Two Equal Interactive Stat Cards: Skills & Exercises (v58 p. 4) */}
      <div className="grid grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={() => setFilterTab("all")}
          className="flex flex-col items-center justify-center rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 py-4 text-center transition-colors hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon
            action="module.skills"
            size={22}
            className="text-[var(--accent-mint)]"
          />
          <span className="mt-2 font-barlow text-[28px] font-extrabold leading-none">
            {activeSkills.length}
          </span>
          <span className="mt-1 font-inter text-[12px] text-[var(--text-muted)]">
            Skills
          </span>
        </button>

        <button
          type="button"
          onClick={() => setExercisesModalOpen(true)}
          className="flex flex-col items-center justify-center rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 py-4 text-center transition-colors hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon
            action="module.exercises"
            size={22}
            className="text-[var(--accent-mint)]"
          />
          <span className="mt-2 font-barlow text-[28px] font-extrabold leading-none">
            {activeExercises.length}
          </span>
          <span className="mt-1 font-inter text-[12px] text-[var(--text-muted)]">
            Exercises
          </span>
        </button>
      </div>

      {/* Non-sticky Full-Width Forest-Green + Add Skill CTA (v58 p. 8) */}
      <Link
        href={`/dogs/${dogId}/skills/new` as Route}
        className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[12px] bg-[var(--accent-primary)] px-6 font-inter text-[14px] font-medium text-[var(--text-on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)]"
      >
        <UlvenikIcon action="action.add" size={18} />
        <span>Add Skill</span>
      </Link>

      {/* Search & Approved Filter Tabs: All | Recent | Focus Areas (v58 pp. 5 & 8) */}
      <div className="space-y-3">
        <div className="relative">
          <UlvenikIcon
            action="action.search"
            size={17}
            className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search skills..."
            aria-label="Search skills"
            className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] pe-4 ps-10 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "all", label: "All" },
              { id: "recent", label: "Recent" },
              { id: "focus", label: "Focus Areas" },
            ] as const
          ).map((f) => {
            const active = filterTab === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterTab(f.id)}
                className={`min-h-[38px] rounded-[10px] border px-4 font-inter text-[13px] font-medium transition-colors ${
                  active
                    ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Skill Cards List (v58 p. 6) */}
      {filteredSkills.length === 0 ? (
        <EmptyState
          icon="skills"
          title={
            search || filterTab !== "all"
              ? "No Matching Skills"
              : "No Skills Yet"
          }
          description={
            search || filterTab !== "all"
              ? "No skills match the active search or filter."
              : "Add your first skill for this dog to start building exercises and training records."
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filteredSkills.map(({ skill, exerciseCount, lastTrainedIso }) => (
            <Link
              key={skill.id}
              href={`/dogs/${dogId}/skills/${skill.id}` as Route}
              className="block"
            >
              <Card
                interactive
                padding="sm"
                className="flex items-center justify-between gap-3"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]">
                    <UlvenikIcon action="module.skills" size={20} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                        {skill.name}
                      </p>
                      {skill.isFocusArea ? (
                        <span
                          title="Focus Area"
                          className="inline-block h-2 w-2 shrink-0 rounded-full bg-[var(--accent-mint)]"
                        />
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate font-inter text-[12px] text-[var(--text-muted)]">
                      {exerciseCount}{" "}
                      {exerciseCount === 1 ? "Exercise" : "Exercises"}
                      {lastTrainedIso
                        ? ` · Last trained ${formatRegionalDate(
                            lastTrainedIso,
                            "DD/MM/YYYY",
                            "UTC",
                          )}`
                        : ""}
                    </p>
                  </div>
                </div>
                <UlvenikIcon
                  action="action.details"
                  size={16}
                  className="shrink-0 text-[var(--text-muted)]"
                />
              </Card>
            </Link>
          ))}
        </div>
      )}

      {/* Dog Picker */}
      <DogPickerSheet
        open={dogSheetOpen}
        onClose={() => setDogSheetOpen(false)}
        dogs={data?.allDogs ?? []}
        selectedDogId={dogId}
        onSelectDog={(selected) => {
          router.push(`/dogs/${selected.id}/skills` as Route);
        }}
      />

      {/* Exercises List Modal (Opened by clicking Exercises stat card) */}
      <ResponsiveModalOrSheet
        open={exercisesModalOpen}
        onClose={() => setExercisesModalOpen(false)}
        title="All Exercises"
      >
        {activeExercises.length === 0 ? (
          <EmptyState
            icon="exercises"
            title="No Exercises Yet"
            description="Open a parent skill to create exercises underneath it."
          />
        ) : (
          <div className="space-y-2">
            {activeExercises.map((ex) => {
              const parentSkill = allSkills.find((s) => s.id === ex.skillId);
              return (
                <Link
                  key={ex.id}
                  href={`/dogs/${dogId}/exercises/${ex.id}` as Route}
                  onClick={() => setExercisesModalOpen(false)}
                  className="flex min-h-[52px] items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2.5 hover:border-[var(--accent-moss)]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-inter text-[14px] font-medium">
                      {ex.name}
                    </p>
                    {parentSkill ? (
                      <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                        {parentSkill.name}
                      </p>
                    ) : null}
                  </div>
                  <UlvenikIcon
                    action="action.details"
                    size={16}
                    className="text-[var(--text-muted)]"
                  />
                </Link>
              );
            })}
          </div>
        )}
      </ResponsiveModalOrSheet>

      {/* Overflow Menu (v58 p. 54: Manage Skills | Manage Exercises | Sort Skills) */}
      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Skills & Exercises Options"
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setManageMode("skills");
            }}
            className="flex min-h-[46px] w-full items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <span>Manage Skills</span>
            <UlvenikIcon action="action.details" size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setManageMode("exercises");
            }}
            className="flex min-h-[46px] w-full items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <span>Manage Exercises</span>
            <UlvenikIcon action="action.details" size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setSortSheetOpen(true);
            }}
            className="flex min-h-[46px] w-full items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
          >
            <span>Sort Skills</span>
            <UlvenikIcon action="action.sort" size={16} />
          </button>
        </div>
      </ResponsiveModalOrSheet>

      {/* Sort Skills Sheet */}
      <ResponsiveModalOrSheet
        open={sortSheetOpen}
        onClose={() => setSortSheetOpen(false)}
        title="Sort Skills"
      >
        <div className="space-y-2">
          {(
            [
              { value: "alphabetical", label: "Alphabetical (A–Z)" },
              { value: "recent", label: "Most Recently Trained" },
              { value: "created", label: "Date Created" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                setSortMode(opt.value);
                setSortSheetOpen(false);
              }}
              className={`flex min-h-[46px] w-full items-center justify-between rounded-[12px] border px-4 font-inter text-[14px] ${
                sortMode === opt.value
                  ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
              }`}
            >
              <span>{opt.label}</span>
              {sortMode === opt.value ? (
                <UlvenikIcon
                  action="action.completed"
                  size={17}
                  className="text-[var(--accent-mint)]"
                />
              ) : null}
            </button>
          ))}
        </div>
      </ResponsiveModalOrSheet>

      {/* Manage Skills / Exercises Sheet (Archive / Restore / Edit / Delete) */}
      <ResponsiveModalOrSheet
        open={manageMode !== null}
        onClose={() => setManageMode(null)}
        title={manageMode === "skills" ? "Manage Skills" : "Manage Exercises"}
      >
        <ManageEntitiesList
          mode={manageMode ?? "skills"}
          dogId={dogId}
          skills={allSkills}
          exercises={allExercises}
          ctx={{
            ownerUserId: accountCtx.ownerUserId,
            deviceId: accountCtx.deviceId,
          }}
          onClose={() => setManageMode(null)}
        />
      </ResponsiveModalOrSheet>
    </Container>
  );
}

function ManageEntitiesList({
  mode,
  dogId,
  skills,
  exercises,
  ctx,
  onClose,
}: {
  mode: "skills" | "exercises";
  dogId: string;
  skills: readonly SkillRecord[];
  exercises: readonly ExerciseRecord[];
  ctx: { ownerUserId: string; deviceId: string };
  onClose: () => void;
}) {
  const [confirmTarget, setConfirmTarget] = useState<
    | { kind: "skill"; action: "archive" | "delete"; item: SkillRecord }
    | { kind: "exercise"; action: "archive" | "delete"; item: ExerciseRecord }
    | null
  >(null);

  const executeConfirmedAction = async () => {
    if (!confirmTarget) return;
    if (confirmTarget.kind === "skill") {
      if (confirmTarget.action === "archive") {
        await archiveSkillWithExercises(
          ctx,
          confirmTarget.item.id,
          !confirmTarget.item.isArchived,
        );
      } else {
        await softDeleteSkillPreservingSessions(ctx, confirmTarget.item.id);
      }
    } else if (confirmTarget.action === "archive") {
      await archiveExercise(
        ctx,
        confirmTarget.item.id,
        !confirmTarget.item.isArchived,
      );
    } else {
      await softDeleteExercisePreservingSessions(ctx, confirmTarget.item.id);
    }
    setConfirmTarget(null);
  };

  if (mode === "skills") {
    if (skills.length === 0) {
      return (
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          No skills created yet.
        </p>
      );
    }
    return (
      <div className="space-y-3">
        {confirmTarget ? (
          <div className="space-y-3 rounded-[12px] border border-[var(--accent-mint)]/50 bg-[var(--bg-section)] p-4">
            <p className="font-inter text-[14px] font-semibold text-[var(--text-primary)]">
              {confirmTarget.action === "delete"
                ? `Delete ${confirmTarget.item.name}?`
                : confirmTarget.item.isArchived
                  ? `Restore ${confirmTarget.item.name}?`
                  : `Archive ${confirmTarget.item.name}?`}
            </p>
            <p className="font-inter text-[12px] text-[var(--text-secondary)]">
              {confirmTarget.action === "delete"
                ? "This skill and its linked exercises will be permanently deleted. Your previous training sessions and their records will remain intact."
                : confirmTarget.item.isArchived
                  ? "This skill and any jointly archived exercises will return to active lists."
                  : "This skill will be removed from your active skills, along with its linked exercises. Your training history will be preserved, and you can restore the skill at any time."}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmTarget(null)}>
                Cancel
              </Button>
              <Button
                variant={confirmTarget.action === "delete" ? "danger" : "primary"}
                onClick={() => void executeConfirmedAction()}
              >
                {confirmTarget.action === "delete"
                  ? "Delete Skill"
                  : confirmTarget.item.isArchived
                    ? "Restore"
                    : "Archive Skill"}
              </Button>
            </div>
          </div>
        ) : null}

        <div className="space-y-2.5">
          {skills.map((sk) => (
            <div
              key={sk.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3"
            >
              <div>
                <p className="font-inter text-[14px] font-medium">
                  {sk.name}
                  {sk.isArchived ? " (Archived)" : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/dogs/${dogId}/skills/${sk.id}/edit` as Route}
                  onClick={onClose}
                  className="rounded-[8px] border border-[var(--border-hairline)] px-2.5 py-1 font-inter text-[12px]"
                >
                  Edit
                </Link>
                <Button
                  variant="secondary"
                  className="min-h-[32px] px-2.5 py-1 text-[12px]"
                  onClick={() => {
                    if (sk.isArchived) {
                      void archiveSkillWithExercises(ctx, sk.id, false);
                    } else {
                      setConfirmTarget({ kind: "skill", action: "archive", item: sk });
                    }
                  }}
                >
                  {sk.isArchived ? "Restore" : "Archive"}
                </Button>
                <Button
                  variant="danger"
                  className="min-h-[32px] px-2.5 py-1 text-[12px]"
                  onClick={() =>
                    setConfirmTarget({ kind: "skill", action: "delete", item: sk })
                  }
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (exercises.length === 0) {
    return (
      <p className="font-inter text-[13px] text-[var(--text-muted)]">
        No exercises created yet.
      </p>
    );
  }

  // Group exercises cleanly beneath each parent Skill (`Training Tab v58 p. 54`)
  const groups = skills
    .map((sk) => ({
      skill: sk,
      children: exercises.filter((ex) => ex.skillId === sk.id),
    }))
    .filter((g) => g.children.length > 0);
  const orphans = exercises.filter((ex) => !skills.some((s) => s.id === ex.skillId));

  return (
    <div className="space-y-4">
      {confirmTarget ? (
        <div className="space-y-3 rounded-[12px] border border-[var(--accent-mint)]/50 bg-[var(--bg-section)] p-4">
          <p className="font-inter text-[14px] font-semibold text-[var(--text-primary)]">
            {confirmTarget.action === "delete"
              ? "Delete Exercise?"
              : "Archive Exercise?"}
          </p>
          <p className="font-inter text-[12px] text-[var(--text-secondary)]">
            {confirmTarget.action === "delete"
              ? "This exercise will be permanently deleted. Your previous training sessions and their records will remain intact."
              : "This exercise will be removed from your active exercises. Your training history will be preserved, and you can restore it at any time."}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={confirmTarget.action === "delete" ? "danger" : "primary"}
              onClick={() => void executeConfirmedAction()}
            >
              {confirmTarget.action === "delete"
                ? "Delete Exercise"
                : "Archive Exercise"}
            </Button>
          </div>
        </div>
      ) : null}

      {groups.map(({ skill, children }) => (
        <div key={skill.id} className="space-y-2">
          <p className="font-barlow text-[15px] font-bold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
            {skill.name}
            {skill.isArchived ? " (Archived)" : ""}
          </p>
          <div className="space-y-2">
            {children.map((ex) => (
              <div
                key={ex.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3"
              >
                <p className="font-inter text-[14px] font-medium">
                  {ex.name}
                  {ex.isArchived ? " (Archived)" : ""}
                </p>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/dogs/${dogId}/exercises/${ex.id}/edit` as Route}
                    onClick={onClose}
                    className="rounded-[8px] border border-[var(--border-hairline)] px-2.5 py-1 font-inter text-[12px]"
                  >
                    Edit
                  </Link>
                  <Button
                    variant="secondary"
                    className="min-h-[32px] px-2.5 py-1 text-[12px]"
                    onClick={() => {
                      if (ex.isArchived) {
                        void archiveExercise(ctx, ex.id, false);
                      } else {
                        setConfirmTarget({ kind: "exercise", action: "archive", item: ex });
                      }
                    }}
                  >
                    {ex.isArchived ? "Restore" : "Archive"}
                  </Button>
                  <Button
                    variant="danger"
                    className="min-h-[32px] px-2.5 py-1 text-[12px]"
                    onClick={() =>
                      setConfirmTarget({ kind: "exercise", action: "delete", item: ex })
                    }
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {orphans.length > 0 ? (
        <div className="space-y-2">
          {orphans.map((ex) => (
            <div
              key={ex.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3"
            >
              <p className="font-inter text-[14px] font-medium">
                {ex.name}
                {ex.isArchived ? " (Archived)" : ""}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="danger"
                  className="min-h-[32px] px-2.5 py-1 text-[12px]"
                  onClick={() =>
                    setConfirmTarget({ kind: "exercise", action: "delete", item: ex })
                  }
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
