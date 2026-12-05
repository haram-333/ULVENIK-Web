"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import type { DogRecord, SkillRecord } from "@/core/db/schema";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { upsertSkill } from "@/core/repositories/training-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { DogPhoto } from "@/features/dogs/DogPhoto";
import { ImageCropperModal } from "@/features/dogs/ImageCropperModal";

/**
 * New Skill / Edit Skill Form (Training Tab v58 pp. 9-14):
 * Cancel left, centered title, NO top-right Save, NO Information heading, NO Tags section,
 * single full-width bottom Save Skill button with floppy-disk Save icon.
 */
export function SkillFormView({
  dog,
  existingSkill,
}: {
  dog: DogRecord;
  existingSkill?: SkillRecord | null;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const [name, setName] = useState(existingSkill?.name ?? "");
  const [description, setDescription] = useState(
    existingSkill?.description ?? "",
  );
  const [notes, setNotes] = useState(existingSkill?.notes ?? "");
  const [isFocusArea, setIsFocusArea] = useState(
    Boolean(existingSkill?.isFocusArea),
  );
  const [keepCoverId, setKeepCoverId] = useState<string | null | undefined>(
    existingSkill?.coverMediaId ?? undefined,
  );
  const [coverBlob, setCoverBlob] = useState<Blob | null>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);

  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBack = () => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    router.push(
      (existingSkill
        ? `/dogs/${dog.id}/skills/${existingSkill.id}`
        : `/dogs/${dog.id}/skills`) as Route,
    );
  };

  const handlePickPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCropSrc(URL.createObjectURL(file));
    e.target.value = "";
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter a skill name.");
      return;
    }
    if (saving) return;

    setSaving(true);
    setError(null);
    try {
      const saved = await upsertSkill(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          id: existingSkill?.id,
          dogId: dog.id,
          name,
          description,
          notes,
          isFocusArea,
          coverBlob,
          keepExistingCoverId: keepCoverId,
        },
      );
      router.replace(
        (existingSkill
          ? `/dogs/${dog.id}/skills/${saved.id}`
          : `/dogs/${dog.id}/skills`) as Route,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save skill.");
    } finally {
      setSaving(false);
    }
  };

  const previewMediaId =
    keepCoverId !== undefined
      ? (keepCoverId ?? dog.coverMediaId ?? dog.thumbnailMediaId)
      : (dog.coverMediaId ?? dog.thumbnailMediaId);

  return (
    <Container preset="settings" className="space-y-6 pb-10">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium"
        >
          Cancel
        </button>
        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none">
          {existingSkill ? "Edit Skill" : "New Skill"}
        </h1>
        <span className="w-[74px]" aria-hidden="true" />
      </div>

      <Card padding="lg">
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="skill-name"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Skill Name
            </label>
            <input
              id="skill-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
              }}
              placeholder="Enter skill name"
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="skill-desc"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Description
            </label>
            <input
              id="skill-desc"
              type="text"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setDirty(true);
              }}
              placeholder="Briefly describe the skill... (optional)"
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
          </div>

          {/* Skill Photo Section (v58 p. 10) */}
          <div className="space-y-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
              Skill Photo
            </p>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Optional photo specific to this skill. Crop, zoom and reposition before saving. If omitted, shows {dog.name}&apos;s profile photo.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              {coverBlob ? (
                <span className="inline-flex h-16 w-24 items-center justify-center rounded-[12px] bg-[var(--accent-primary)]/20 font-inter text-[11px] font-medium text-[var(--accent-mint)]">
                  Cropped
                </span>
              ) : (
                <DogPhoto
                  mediaId={previewMediaId}
                  alt={name || dog.name}
                  shape="wide"
                  className="h-16 w-24 rounded-[12px]"
                  iconSize={20}
                />
              )}

              <label className="inline-flex min-h-[40px] cursor-pointer items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[12px] font-medium hover:border-[var(--accent-moss)]">
                <span>Take Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePickPhoto}
                  className="sr-only"
                />
              </label>

              <label className="inline-flex min-h-[40px] cursor-pointer items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[12px] font-medium hover:border-[var(--accent-moss)]">
                <span>Choose Library</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePickPhoto}
                  className="sr-only"
                />
              </label>

              {keepCoverId || coverBlob ? (
                <button
                  type="button"
                  onClick={() => {
                    setCoverBlob(null);
                    setKeepCoverId(null);
                    setDirty(true);
                  }}
                  className="font-inter text-[12px] text-[var(--accent-mint)] hover:underline"
                >
                  Use {dog.name}&apos;s Photo
                </button>
              ) : null}
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-3 font-inter text-[13px] text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={isFocusArea}
              onChange={(e) => {
                setIsFocusArea(e.target.checked);
                setDirty(true);
              }}
              className="h-4 w-4 rounded accent-[var(--accent-primary)]"
            />
            <span>Mark as Focus Area</span>
          </label>

          {/* Notes (v58 p. 12) */}
          <div className="space-y-1.5">
            <label
              htmlFor="skill-notes"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Notes
            </label>
            <textarea
              id="skill-notes"
              rows={4}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setDirty(true);
              }}
              placeholder="Add training cues, observations or reminders..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
          </div>

          {error ? (
            <p className="font-inter text-[12px] text-[var(--danger-text)]">
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            variant="primary"
            actionIcon="action.save"
            fullWidth
            disabled={saving}
          >
            {saving
              ? "Saving…"
              : existingSkill
                ? "Save Changes"
                : "Save Skill"}
          </Button>
        </form>
      </Card>

      {cropSrc ? (
        <ImageCropperModal
          open
          onClose={() => {
            URL.revokeObjectURL(cropSrc);
            setCropSrc(null);
          }}
          imageSrc={cropSrc}
          aspectMode="wide"
          title="Adjust Skill Photo"
          onSaveCrop={(blob) => {
            setCoverBlob(blob);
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
            Discard your changes to this skill?
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDiscardOpen(false)}>
              Keep Editing
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                router.push(
                  (existingSkill
                    ? `/dogs/${dog.id}/skills/${existingSkill.id}`
                    : `/dogs/${dog.id}/skills`) as Route,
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
