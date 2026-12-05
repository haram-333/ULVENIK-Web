"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import type { ExerciseRecord, SkillRecord } from "@/core/db/schema";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { upsertExercise } from "@/core/repositories/training-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "@/features/dogs/DogPhoto";
import { ImageCropperModal } from "@/features/dogs/ImageCropperModal";

/**
 * Approved New / Edit Exercise Form (Training Tab v58 pp. 17-24 & 43):
 * - Read-only Linked Skill card with Skills stacked-layers icon + "This exercise belongs to [Skill]."
 * - Exercise Name (required, no red *), Description ("Describe how this exercise is performed..."),
 * - Exercise Photo ("Using [Skill]'s photo" / "Automatically uses the skill's photo." / "Choose Different Photo" / "Use Skill Photo")
 * - Zero Organisation / Tags fields, single bottom Save Exercise / Save Changes button.
 */
export function ExerciseFormView({
  dogId,
  parentSkill,
  existingExercise,
}: {
  dogId: string;
  parentSkill: SkillRecord;
  existingExercise?: ExerciseRecord | null;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const [name, setName] = useState(existingExercise?.name ?? "");
  const [description, setDescription] = useState(
    existingExercise?.description ?? "",
  );
  const [notes, setNotes] = useState(existingExercise?.notes ?? "");
  const [coverBlob, setCoverBlob] = useState<Blob | null>(null);
  const [revertToSkillPhoto, setRevertToSkillPhoto] = useState(false);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);

  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEdit = Boolean(existingExercise);

  const handleBackOrCancel = () => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    router.push(
      (existingExercise
        ? `/dogs/${dogId}/exercises/${existingExercise.id}`
        : `/dogs/${dogId}/skills/${parentSkill.id}`) as Route,
    );
  };

  const handlePhotoPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCropSourceUrl(URL.createObjectURL(file));
    e.target.value = "";
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter an exercise name.");
      return;
    }
    if (saving) return;

    setSaving(true);
    setError(null);
    try {
      const saved = await upsertExercise(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          id: existingExercise?.id,
          dogId,
          skillId: parentSkill.id,
          name,
          description,
          notes,
          coverBlob,
          keepExistingCoverId: revertToSkillPhoto
            ? null
            : existingExercise?.coverMediaId,
        },
      );

      router.replace(
        (existingExercise
          ? `/dogs/${dogId}/exercises/${saved.id}`
          : `/dogs/${dogId}/skills/${parentSkill.id}`) as Route,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save exercise.");
    } finally {
      setSaving(false);
    }
  };

  const hasCustomPhoto =
    Boolean(coverBlob) ||
    (Boolean(existingExercise?.coverMediaId) && !revertToSkillPhoto);

  return (
    <Container preset="settings" className="space-y-6 pb-10">
      {/* Header: Cancel (New) or Back Arrow (Edit) top-left, NO top-right Save! */}
      <div className="flex items-center justify-between gap-3">
        {isEdit ? (
          <button
            type="button"
            onClick={handleBackOrCancel}
            aria-label="Back"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleBackOrCancel}
            className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium hover:border-[var(--accent-moss)]"
          >
            Cancel
          </button>
        )}

        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[32px]">
          {isEdit ? "Edit Exercise" : "New Exercise"}
        </h1>
        <span className="w-[72px]" aria-hidden="true" />
      </div>

      <Card padding="lg">
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {/* Read-only Linked Skill Section */}
          <div className="space-y-1.5">
            <p className="font-inter text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Linked Skill
            </p>
            <div className="flex items-center gap-3.5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]">
                <UlvenikIcon action="module.skills" size={18} />
              </div>
              <div className="min-w-0">
                <p className="truncate font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                  {parentSkill.name}
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  This exercise belongs to {parentSkill.name}.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="exercise-name"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Exercise Name
            </label>
            <input
              id="exercise-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
                if (error) setError(null);
              }}
              placeholder="e.g. Recall through distractions"
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
            {error ? (
              <p className="font-inter text-[12px] text-[var(--danger-text)]">
                {error}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="exercise-desc"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Description (Optional)
            </label>
            <textarea
              id="exercise-desc"
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setDirty(true);
              }}
              placeholder="Describe how this exercise is performed..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
          </div>

          {/* Exercise Photo (Exact approved copy v58 Page 19) */}
          <div className="space-y-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <p className="font-barlow text-[15px] font-bold uppercase tracking-[0.06em]">
              Exercise Photo
            </p>
            <div>
              <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
                {hasCustomPhoto
                  ? "Custom exercise photo selected"
                  : `Using ${parentSkill.name}'s photo`}
              </p>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                {hasCustomPhoto
                  ? "Crop, zoom, reposition, or revert to the parent skill photo."
                  : "Automatically uses the skill's photo."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {coverBlob ? (
                <span className="inline-flex h-12 items-center rounded-[10px] bg-[var(--accent-primary)]/18 px-3 font-inter text-[12px] font-medium text-[var(--accent-mint)]">
                  Cropped Photo Ready
                </span>
              ) : existingExercise?.coverMediaId && !revertToSkillPhoto ? (
                <DogPhoto
                  mediaId={existingExercise.coverMediaId}
                  alt="Exercise cover"
                  shape="wide"
                  className="h-14 w-24 rounded-[10px]"
                  iconSize={18}
                />
              ) : null}

              <label className="inline-flex min-h-[40px] cursor-pointer items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium hover:border-[var(--accent-moss)]">
                <span>Choose Different Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoPick}
                  className="sr-only"
                />
              </label>

              {hasCustomPhoto ? (
                <button
                  type="button"
                  onClick={() => {
                    setCoverBlob(null);
                    setRevertToSkillPhoto(true);
                    setDirty(true);
                  }}
                  className="font-inter text-[12px] text-[var(--accent-mint)] hover:underline"
                >
                  Use Skill Photo
                </button>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="exercise-notes"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Notes (Optional)
            </label>
            <textarea
              id="exercise-notes"
              rows={3}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setDirty(true);
              }}
              placeholder="Add criteria cues or reminders..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            actionIcon="action.save"
            fullWidth
            disabled={saving}
          >
            {saving
              ? "Saving…"
              : isEdit
                ? "Save Changes"
                : "Save Exercise"}
          </Button>
        </form>
      </Card>

      {cropSourceUrl ? (
        <ImageCropperModal
          open
          onClose={() => {
            URL.revokeObjectURL(cropSourceUrl);
            setCropSourceUrl(null);
          }}
          imageSrc={cropSourceUrl}
          aspectMode="wide"
          onSaveCrop={(blob) => {
            setCoverBlob(blob);
            setRevertToSkillPhoto(false);
            setDirty(true);
          }}
        />
      ) : null}

      <ResponsiveModalOrSheet
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title="Unsaved Changes"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            You have unsaved edits to this exercise.
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDiscardOpen(false)}>
              Keep Editing
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                router.push(
                  (existingExercise
                    ? `/dogs/${dogId}/exercises/${existingExercise.id}`
                    : `/dogs/${dogId}/skills/${parentSkill.id}`) as Route,
                )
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
