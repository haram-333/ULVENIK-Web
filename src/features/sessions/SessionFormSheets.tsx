"use client";

import Link from "next/link";
import type { Route } from "next";
import { useState } from "react";
import type {
  ExerciseRecord,
  MediaItemRecord,
  SCActivityRecord,
  SessionSCItem,
  SessionSkillItem,
  SkillRecord,
} from "@/core/db/schema";
import { Button } from "@/design-system/components/Button";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "@/features/dogs/DogPhoto";

/**
 * Grouped Skills & Exercises Selector Sheet (Training Tab v58 Version 42).
 * Groups exercises cleanly under their parent Skill so multi-select stays fast & clear.
 */
export function SkillsExercisesPickerSheet({
  open,
  onClose,
  dogId,
  skills,
  exercises,
  selectedItems,
  onChangeSelectedItems,
}: {
  open: boolean;
  onClose: () => void;
  dogId: string;
  skills: readonly SkillRecord[];
  exercises: readonly ExerciseRecord[];
  selectedItems: readonly SessionSkillItem[];
  onChangeSelectedItems: (next: SessionSkillItem[]) => void;
}) {
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();

  const activeSkills = skills.filter(
    (s) => !s.isDeleted && !s.isArchived && s.dogId === dogId,
  );
  const activeExercises = exercises.filter(
    (e) => !e.isDeleted && !e.isArchived && e.dogId === dogId,
  );

  const isSkillSelectedOnly = (skillId: string) =>
    selectedItems.some((item) => item.skillId === skillId && !item.exerciseId);

  const isExerciseSelected = (skillId: string, exerciseId: string) =>
    selectedItems.some(
      (item) => item.skillId === skillId && item.exerciseId === exerciseId,
    );

  const toggleSkillOnly = (skill: SkillRecord) => {
    if (isSkillSelectedOnly(skill.id)) {
      onChangeSelectedItems(
        selectedItems.filter(
          (i) => !(i.skillId === skill.id && !i.exerciseId),
        ),
      );
    } else {
      onChangeSelectedItems([
        ...selectedItems,
        {
          skillId: skill.id,
          skillNameSnapshot: skill.name,
          exerciseId: null,
          successRatePercent: null,
        },
      ]);
    }
  };

  const toggleExercise = (skill: SkillRecord, ex: ExerciseRecord) => {
    if (isExerciseSelected(skill.id, ex.id)) {
      onChangeSelectedItems(
        selectedItems.filter(
          (i) => !(i.skillId === skill.id && i.exerciseId === ex.id),
        ),
      );
    } else {
      onChangeSelectedItems([
        ...selectedItems,
        {
          skillId: skill.id,
          skillNameSnapshot: skill.name,
          exerciseId: ex.id,
          exerciseNameSnapshot: ex.name,
          successRatePercent: null,
        },
      ]);
    }
  };

  const filteredSkills = activeSkills.filter((sk) => {
    if (!q) return true;
    if (sk.name.toLowerCase().includes(q)) return true;
    return activeExercises.some(
      (ex) => ex.skillId === sk.id && ex.name.toLowerCase().includes(q),
    );
  });

  return (
    <ResponsiveModalOrSheet
      open={open}
      onClose={onClose}
      title="Add Skills / Exercises"
      maxWidthClass="md:max-w-[740px]"
    >
      <div className="space-y-4">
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
            placeholder="Search skills or exercises..."
            aria-label="Search skills or exercises"
            className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pe-3.5 ps-10 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
          />
        </div>

        {activeSkills.length === 0 ? (
          <EmptyState
            icon="skills"
            title="No Skills Yet"
            description="Create a skill for this dog to link it inside training sessions."
            action={
              <Link
                href={`/dogs/${dogId}/skills/new` as Route}
                onClick={onClose}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
              >
                <UlvenikIcon action="action.add" size={18} />
                <span>Add Skill</span>
              </Link>
            }
          />
        ) : (
          <div className="max-h-[48vh] space-y-4 overflow-y-auto pe-1">
            {filteredSkills.map((sk) => {
              const children = activeExercises.filter(
                (ex) =>
                  ex.skillId === sk.id &&
                  (!q ||
                    sk.name.toLowerCase().includes(q) ||
                    ex.name.toLowerCase().includes(q)),
              );
              const skillChecked = isSkillSelectedOnly(sk.id);

              return (
                <div
                  key={sk.id}
                  className="space-y-2 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleSkillOnly(sk)}
                    className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-[10px] px-3 text-left transition-colors ${
                      skillChecked
                        ? "bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                        : "hover:bg-[var(--bg-section)]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <UlvenikIcon
                        action="module.skills"
                        size={17}
                        className="text-[var(--accent-mint)]"
                      />
                      <span className="font-barlow text-[17px] font-bold uppercase tracking-[0.04em]">
                        {sk.name}
                      </span>
                    </div>
                    {skillChecked ? (
                      <UlvenikIcon
                        action="action.completed"
                        size={18}
                        className="text-[var(--accent-mint)]"
                      />
                    ) : (
                      <span className="font-inter text-[11px] text-[var(--text-muted)]">
                        General Skill
                      </span>
                    )}
                  </button>

                  {children.length > 0 ? (
                    <div className="space-y-1.5 ps-3">
                      {children.map((ex) => {
                        const checked = isExerciseSelected(sk.id, ex.id);
                        return (
                          <button
                            key={ex.id}
                            type="button"
                            onClick={() => toggleExercise(sk, ex)}
                            className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-[10px] border px-3 text-left text-[13px] transition-colors ${
                              checked
                                ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15 text-[var(--text-primary)]"
                                : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)] hover:border-[var(--accent-moss)]"
                            }`}
                          >
                            <span>{ex.name}</span>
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
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        <div className="flex justify-end">
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </ResponsiveModalOrSheet>
  );
}

/**
 * Multi-Select User S&C Activities Sheet (S&C Handover v53 p. 3).
 */
export function SCActivitiesPickerSheet({
  open,
  onClose,
  dogId,
  activities,
  selectedItems,
  onChangeSelectedItems,
}: {
  open: boolean;
  onClose: () => void;
  dogId: string;
  activities: readonly SCActivityRecord[];
  selectedItems: readonly SessionSCItem[];
  onChangeSelectedItems: (next: SessionSCItem[]) => void;
}) {
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();

  const active = activities.filter(
    (a) =>
      !a.isDeleted &&
      !a.isArchived &&
      a.dogId === dogId &&
      (!q || a.name.toLowerCase().includes(q)),
  );

  const toggleActivity = (act: SCActivityRecord) => {
    const exists = selectedItems.some((item) => item.activityId === act.id);
    if (exists) {
      onChangeSelectedItems(selectedItems.filter((i) => i.activityId !== act.id));
    } else {
      const distanceSpec = act.enabledMetrics.find((m) => m.kind === "distance");
      const weightSpec = act.enabledMetrics.find(
        (m) => m.kind === "resistance_weight",
      );
      onChangeSelectedItems([
        ...selectedItems,
        {
          activityId: act.id,
          activityNameSnapshot: act.name,
          measurements: {
            distanceUnit:
              distanceSpec?.unit === "km" ||
              distanceSpec?.unit === "mi" ||
              distanceSpec?.unit === "m"
                ? distanceSpec.unit
                : "m",
            weightUnit:
              weightSpec?.unit === "lb" || weightSpec?.unit === "kg"
                ? weightSpec.unit
                : "kg",
          },
        },
      ]);
    }
  };

  return (
    <ResponsiveModalOrSheet
      open={open}
      onClose={onClose}
      title="Select S&C Activities"
      maxWidthClass="md:max-w-[740px]"
    >
      <div className="space-y-4">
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
            placeholder="Search activities..."
            aria-label="Search S&C activities"
            className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pe-3.5 ps-10 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
          />
        </div>

        {active.length === 0 ? (
          <EmptyState
            icon="strength_conditioning"
            title="No Activities Yet"
            description="Create your first strength and conditioning activity to get started."
            action={
              <Link
                href={`/dogs/${dogId}/sc/activities/new` as Route}
                onClick={onClose}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
              >
                <UlvenikIcon action="action.add" size={18} />
                <span>Add Activity</span>
              </Link>
            }
          />
        ) : (
          <div className="max-h-[48vh] space-y-2 overflow-y-auto pe-1">
            {active.map((act) => {
              const checked = selectedItems.some((i) => i.activityId === act.id);
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => toggleActivity(act)}
                  className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-[12px] border px-4 py-2.5 text-left transition-colors ${
                    checked
                      ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-moss)]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-inter text-[14px] font-medium text-[var(--text-primary)]">
                      {act.name}
                    </p>
                    {act.description ? (
                      <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                        {act.description}
                      </p>
                    ) : null}
                  </div>
                  {checked ? (
                    <UlvenikIcon
                      action="action.completed"
                      size={18}
                      className="shrink-0 text-[var(--accent-mint)]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex justify-end">
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </ResponsiveModalOrSheet>
  );
}

/**
 * Existing Dog Media Library Multi-Select Sheet for Session Attachments.
 */
export function MediaLibraryPickerSheet({
  open,
  onClose,
  mediaItems,
  selectedMediaIds,
  onChangeSelectedMediaIds,
}: {
  open: boolean;
  onClose: () => void;
  mediaItems: readonly MediaItemRecord[];
  selectedMediaIds: readonly string[];
  onChangeSelectedMediaIds: (next: string[]) => void;
}) {
  const candidates = mediaItems.filter(
    (m) => !m.isDeleted && (m.kind === "photo" || m.kind === "video"),
  );

  const toggle = (id: string) => {
    if (selectedMediaIds.includes(id)) {
      onChangeSelectedMediaIds(selectedMediaIds.filter((x) => x !== id));
    } else {
      onChangeSelectedMediaIds([...selectedMediaIds, id]);
    }
  };

  return (
    <ResponsiveModalOrSheet
      open={open}
      onClose={onClose}
      title="Choose Library Media"
      maxWidthClass="md:max-w-[740px]"
    >
      <div className="space-y-4">
        {candidates.length === 0 ? (
          <EmptyState
            icon="card_view"
            title="No Media Yet"
            description="Photos and videos uploaded for this dog will appear here for linking to sessions."
          />
        ) : (
          <div className="grid max-h-[50vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
            {candidates.map((m) => {
              const checked = selectedMediaIds.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggle(m.id)}
                  className={`relative overflow-hidden rounded-[12px] border text-left transition-all ${
                    checked
                      ? "border-[var(--accent-mint)] ring-2 ring-[var(--accent-mint)]"
                      : "border-[var(--border-hairline)]"
                  }`}
                >
                  <DogPhoto
                    mediaId={m.kind === "photo" ? m.id : null}
                    alt={m.title ?? m.fileName}
                    className="h-28 w-full"
                    iconSize={22}
                  />
                  {m.kind === "video" ? (
                    <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-medium text-white">
                      <UlvenikIcon action="action.play" size={11} />
                      Video
                    </span>
                  ) : null}
                  <div className="truncate bg-[var(--bg-canvas)] px-2.5 py-1.5 font-inter text-[11px] text-[var(--text-secondary)]">
                    {m.title || m.fileName}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex justify-end">
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </ResponsiveModalOrSheet>
  );
}
