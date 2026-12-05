"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { TimelineAnnotationRecord } from "@/core/db/schema";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { saveSessionMediaFile } from "@/core/repositories/media-repository";
import { upsertManualMilestone } from "@/core/repositories/timeline-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { DogPhoto } from "@/features/dogs/DogPhoto";

export function ManualMilestoneFormView({
  initialDogId,
  initialDate,
  existingMilestone,
}: {
  readonly initialDogId?: string | null;
  readonly initialDate?: string | null;
  readonly existingMilestone?: TimelineAnnotationRecord | null;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const dogs = await db.dogs
      .filter((d) => !d.isDeleted && !d.isArchived)
      .toArray();
    const mediaItems = await db.mediaItems.filter((m) => !m.isDeleted).toArray();
    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      mediaItems,
      todayYmd: new Date().toISOString().slice(0, 10),
    };
  }, []);

  const [selectedDogId, setSelectedDogId] = useState<string>(
    existingMilestone?.dogId ?? initialDogId ?? "",
  );
  const [title, setTitle] = useState<string>(existingMilestone?.title ?? "");
  const [dateYmd, setDateYmd] = useState<string>(
    existingMilestone?.originalDate?.slice(0, 10) ??
      (initialDate && /^\d{4}-\d{2}-\d{2}/.test(initialDate)
        ? initialDate.slice(0, 10)
        : ""),
  );
  const [timeHm, setTimeHm] = useState<string>(
    existingMilestone?.originalDate?.includes("T")
      ? existingMilestone.originalDate.slice(11, 16)
      : "",
  );
  const [notes, setNotes] = useState<string>(existingMilestone?.notes ?? "");
  const [locationLabel, setLocationLabel] = useState<string>(
    existingMilestone?.locationLabel ?? "",
  );
  const [latitudeStr, setLatitudeStr] = useState<string>(
    typeof existingMilestone?.latitude === "number"
      ? String(existingMilestone.latitude)
      : "",
  );
  const [longitudeStr, setLongitudeStr] = useState<string>(
    typeof existingMilestone?.longitude === "number"
      ? String(existingMilestone.longitude)
      : "",
  );
  const [mediaIds, setMediaIds] = useState<string[]>(
    existingMilestone?.mediaIds ? [...existingMilestone.mediaIds] : [],
  );
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeDogId = selectedDogId || snapshot?.dogs[0]?.id || "";
  const activeDog = snapshot?.dogs.find((d) => d.id === activeDogId) ?? null;
  const effectiveDateYmd = dateYmd || snapshot?.todayYmd || "";

  const handleAttach = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length || !activeDogId) return;
    e.target.value = "";
    const origIso = timeHm ? `${effectiveDateYmd}T${timeHm}:00` : effectiveDateYmd;
    const added: string[] = [];
    for (const file of files) {
      const saved = await saveSessionMediaFile({
        ctx: { ownerUserId: accountCtx.ownerUserId, deviceId: accountCtx.deviceId },
        dogId: activeDogId,
        file,
        fileName: file.name,
        kind: file.type.startsWith("video/")
          ? "video"
          : file.type === "application/pdf"
            ? "document"
            : "photo",
        originalDateIso: origIso,
      });
      added.push(saved.id);
    }
    setMediaIds((prev) => [...prev, ...added]);
    setDirty(true);
  };

  const handleBack = () => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    router.push(
      (existingMilestone
        ? `/timeline/milestones/${existingMilestone.id}`
        : `/timeline${activeDogId ? `?dogId=${encodeURIComponent(activeDogId)}` : ""}`) as Route,
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeDogId) {
      setError("Please select a dog first.");
      return;
    }
    if (!title.trim()) {
      setError("Enter a milestone title.");
      return;
    }
    if (!effectiveDateYmd) {
      setError("Select a milestone date.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const origDate = timeHm ? `${effectiveDateYmd}T${timeHm}:00` : effectiveDateYmd;
      const lat =
        latitudeStr.trim() !== "" && Number.isFinite(Number(latitudeStr))
          ? Number(latitudeStr)
          : null;
      const lng =
        longitudeStr.trim() !== "" && Number.isFinite(Number(longitudeStr))
          ? Number(longitudeStr)
          : null;

      const saved = await upsertManualMilestone(
        { ownerUserId: accountCtx.ownerUserId, deviceId: accountCtx.deviceId },
        {
          id: existingMilestone?.id,
          dogId: activeDogId,
          title: title.trim(),
          originalDate: origDate,
          notes,
          mediaIds,
          locationLabel,
          latitude: lat !== null && lng !== null ? lat : null,
          longitude: lat !== null && lng !== null ? lng : null,
        },
      );
      router.replace(`/timeline/milestones/${saved.id}` as Route);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save milestone.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container preset="settings" className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleBack}
          className="font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          ← Back
        </button>
      </div>

      <SectionHeader
        eyebrow="Manual Milestone"
        title={existingMilestone ? "Edit Milestone" : "Add Milestone"}
        subtitle="Save a distinct personal milestone directly to your dog's Timeline."
      />

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card className="space-y-4">
          {snapshot && snapshot.dogs.length > 0 ? (
            <div className="space-y-2">
              <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
                Dog
              </label>
              <div className="flex items-center gap-3">
                {activeDog ? (
                  <DogPhoto
                    mediaId={activeDog.thumbnailMediaId}
                    alt={activeDog.name}
                    className="h-10 w-10 shrink-0 rounded-[10px]"
                    iconSize={18}
                  />
                ) : null}
                <select
                  value={activeDogId}
                  onChange={(e) => {
                    setSelectedDogId(e.target.value);
                    setDirty(true);
                  }}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
                >
                  {snapshot.dogs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <label
              htmlFor="milestone-title-input"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Milestone Title
            </label>
            <input
              id="milestone-title-input"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setDirty(true);
              }}
              placeholder="e.g. First off-lead forest walk"
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label
                htmlFor="milestone-date-input"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Date
              </label>
              <input
                id="milestone-date-input"
                type="date"
                value={effectiveDateYmd}
                onChange={(e) => {
                  setDateYmd(e.target.value);
                  setDirty(true);
                }}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
              />
            </div>
            <div className="space-y-2">
              <label
                htmlFor="milestone-time-input"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Time (Optional)
              </label>
              <div className="flex gap-2">
                <input
                  id="milestone-time-input"
                  type="time"
                  value={timeHm}
                  onChange={(e) => {
                    setTimeHm(e.target.value);
                    setDirty(true);
                  }}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
                />
                {timeHm ? (
                  <Button type="button" variant="ghost" onClick={() => setTimeHm("")}>
                    Clear
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="milestone-notes-input"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Notes (Optional)
            </label>
            <textarea
              id="milestone-notes-input"
              rows={4}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setDirty(true);
              }}
              placeholder="Write what happened cleanly in your own words..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="space-y-2">
            <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Location & Optional Map Pin
            </label>
            <input
              type="text"
              value={locationLabel}
              onChange={(e) => {
                setLocationLabel(e.target.value);
                setDirty(true);
              }}
              placeholder="Location name (optional)"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                value={latitudeStr}
                onChange={(e) => {
                  setLatitudeStr(e.target.value);
                  setDirty(true);
                }}
                placeholder="Latitude (optional)"
                className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              <input
                type="number"
                step="any"
                value={longitudeStr}
                onChange={(e) => {
                  setLongitudeStr(e.target.value);
                  setDirty(true);
                }}
                placeholder="Longitude (optional)"
                className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Add Attachments ({mediaIds.length})
            </label>
            <input
              type="file"
              multiple
              accept="image/*,video/*,application/pdf"
              onChange={handleAttach}
              className="block w-full font-inter text-[13px] text-[var(--text-secondary)]"
            />
          </div>
        </Card>

        {error ? (
          <p className="rounded-[12px] border border-[#B45353]/50 bg-[#B45353]/12 px-4 py-2.5 font-inter text-[13px] text-[#E06C6C]">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" onClick={handleBack}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : existingMilestone ? "Save Changes" : "Save Milestone"}
          </Button>
        </div>
      </form>

      <ResponsiveModalOrSheet
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title="Discard Unsaved Changes?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[14px] text-[var(--text-secondary)]">
            Your unsaved milestone entries will not be kept.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDiscardOpen(false)}>
              Keep Editing
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setDiscardOpen(false);
                router.back();
              }}
            >
              Discard Changes
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
