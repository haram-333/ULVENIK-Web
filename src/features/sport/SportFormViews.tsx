"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  CompetitionRecord,
  CompetitionScoreField,
  NotificationTimingOption,
  SportRecord,
} from "@/core/db/schema";
import { filterDogSports } from "@/core/domain/sport";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { saveSessionMediaFile } from "@/core/repositories/media-repository";
import {
  archiveSport,
  softDeleteSport,
  upsertCompetition,
  upsertSport,
} from "@/core/repositories/sport-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

export function SportFormView({
  dogId,
  existingSport,
}: {
  readonly dogId: string;
  readonly existingSport?: SportRecord | null;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, skills] = await Promise.all([
      db.dogs.get(dogId),
      db.skills
        .where("dogId")
        .equals(dogId)
        .filter((s) => !s.isDeleted && !s.isArchived)
        .toArray(),
    ]);
    return {
      dog: dog ?? null,
      skills: skills.sort((a, b) => a.name.localeCompare(b.name)),
    };
  }, [dogId]);

  const [name, setName] = useState(existingSport?.name ?? "");
  const [description, setDescription] = useState(
    existingSport?.description ?? "",
  );
  const [notes, setNotes] = useState(existingSport?.notes ?? "");
  const [linkedSkillIds, setLinkedSkillIds] = useState<string[]>(
    existingSport?.linkedSkillIds ? [...existingSport.linkedSkillIds] : [],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const toggleSkill = (id: string) => {
    setLinkedSkillIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) {
      setError("Please enter a sport name.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await upsertSport(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          id: existingSport?.id,
          dogId,
          name: name.trim(),
          description: description.trim() || null,
          notes: notes.trim() || null,
          linkedSkillIds,
        },
      );
      router.replace(`/dogs/${dogId}/sport/${saved.id}` as Route);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save sport.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={
            (existingSport
              ? `/dogs/${dogId}/sport/${existingSport.id}`
              : `/dogs/${dogId}?tab=sport`) as Route
          }
          className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          Cancel
        </Link>
        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none">
          {existingSport ? "Edit Sport" : "Add Sport"}
        </h1>
        <span className="w-[70px]" aria-hidden="true" />
      </div>

      {bundle?.dog ? (
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Dog: <strong className="text-[var(--text-primary)]">{bundle.dog.name}</strong>
        </p>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card padding="lg" className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="sport-name"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Sport Name *
            </label>
            <input
              id="sport-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Agility, Obedience, Scent Work, Field Trials"
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sport-desc"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Description (Optional)
            </label>
            <input
              id="sport-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional class, level or discipline summary"
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sport-notes"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Notes (Optional)
            </label>
            <textarea
              id="sport-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional rules, club notes or focus reminders"
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
          </div>
        </Card>

        {bundle && bundle.skills.length > 0 ? (
          <Card padding="lg" className="space-y-3">
            <div>
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
                Link Existing Core Skills (Optional)
              </h2>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Reuses your existing Core Training skills directly without creating duplicates.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {bundle.skills.map((sk) => {
                const selected = linkedSkillIds.includes(sk.id);
                return (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => toggleSkill(sk.id)}
                    className={`min-h-[38px] rounded-[10px] border px-3 font-inter text-[13px] font-medium transition-colors ${
                      selected
                        ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent-moss)]"
                    }`}
                  >
                    {sk.name}
                  </button>
                );
              })}
            </div>
          </Card>
        ) : null}

        {error ? (
          <p className="font-inter text-[13px] text-[var(--danger-text)]">{error}</p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          {existingSport ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={async () => {
                  await archiveSport(
                    {
                      ownerUserId: accountCtx.ownerUserId,
                      deviceId: accountCtx.deviceId,
                    },
                    existingSport.id,
                    !existingSport.isArchived,
                  );
                  router.push(`/dogs/${dogId}?tab=sport` as Route);
                }}
              >
                {existingSport.isArchived ? "Restore Sport" : "Archive Sport"}
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => setDeleteOpen(true)}
              >
                Delete Sport
              </Button>
            </div>
          ) : (
            <span />
          )}

          <Button
            type="submit"
            disabled={saving || !name.trim()}
            actionIcon="action.save"
          >
            {saving
              ? "Saving…"
              : existingSport
                ? "Save Changes"
                : "Create Sport"}
          </Button>
        </div>
      </form>

      <ResponsiveModalOrSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Sport"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] leading-[1.6] text-[var(--text-secondary)]">
            Deleting this sport removes it from My Sports while preserving saved historical sessions, competitions and your Core Training skills &amp; exercises.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (!existingSport) return;
                await softDeleteSport(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  existingSport.id,
                );
                router.replace(`/dogs/${dogId}?tab=sport` as Route);
              }}
            >
              Delete Sport
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}

export function ArchivedSportsView({ dogId }: { readonly dogId: string }) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const sports = useLiveQuery(async () => {
    const all = await getUlvenikDb().sports.toArray();
    return filterDogSports(all, dogId, { includeArchived: true }).filter(
      (s) => s.isArchived,
    );
  }, [dogId]);

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={`/dogs/${dogId}?tab=sport` as Route}
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
          aria-label="Back to Sport"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>
        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none">
          Archived Sports
        </h1>
        <span className="w-10" aria-hidden="true" />
      </div>

      {!sports || sports.length === 0 ? (
        <EmptyState
          icon="history"
          title="No Archived Sports"
          description="Archived sports retain their past sessions and competitions cleanly and can be restored anytime."
        />
      ) : (
        <div className="space-y-3">
          {sports.map((sport) => (
            <Card
              key={sport.id}
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="font-barlow text-[20px] font-bold uppercase tracking-[0.03em]">
                  {sport.name}
                </p>
                {sport.description ? (
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    {sport.description}
                  </p>
                ) : null}
              </div>
              <Button
                variant="secondary"
                onClick={async () => {
                  await archiveSport(
                    {
                      ownerUserId: accountCtx.ownerUserId,
                      deviceId: accountCtx.deviceId,
                    },
                    sport.id,
                    false,
                  );
                  router.refresh();
                }}
              >
                Restore Sport
              </Button>
            </Card>
          ))}
        </div>
      )}
    </Container>
  );
}

export function CompetitionFormView({
  dogId,
  initialSportId,
  existingCompetition,
}: {
  readonly dogId: string;
  readonly initialSportId?: string | null;
  readonly existingCompetition?: CompetitionRecord | null;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, allSports, mediaItems] = await Promise.all([
      db.dogs.get(dogId),
      db.sports.toArray(),
      db.mediaItems
        .where("dogId")
        .equals(dogId)
        .filter((m) => !m.isDeleted)
        .toArray(),
    ]);
    return {
      dog: dog ?? null,
      sports: filterDogSports(allSports, dogId),
      mediaItems,
    };
  }, [dogId]);

  const sports = bundle?.sports ?? [];

  const [title, setTitle] = useState(existingCompetition?.title ?? "");
  const [sportId, setSportId] = useState(
    existingCompetition?.sportId ?? initialSportId ?? "",
  );
  const resolvedSportId = sports.some((s) => s.id === sportId)
    ? sportId
    : (sports[0]?.id ?? "");

  const [competitionDate, setCompetitionDate] = useState(
    existingCompetition?.originalDate?.slice(0, 10) ??
      new Date().toISOString().slice(0, 10),
  );
  const [startTime, setStartTime] = useState(existingCompetition?.startTime ?? "");
  const [statusOverride, setStatusOverride] = useState<
    "upcoming" | "completed" | "cancelled" | "withdrawn"
  >(
    existingCompetition?.statusOverride === "completed" ||
      existingCompetition?.statusOverride === "cancelled" ||
      existingCompetition?.statusOverride === "withdrawn"
      ? existingCompetition.statusOverride
      : "upcoming",
  );
  const [locationName, setLocationName] = useState(
    existingCompetition?.locationName ?? "",
  );
  const [venueName, setVenueName] = useState(existingCompetition?.venueName ?? "");
  const [organisationClub, setOrganisationClub] = useState(
    existingCompetition?.organisationClub ?? "",
  );
  const [competitionClass, setCompetitionClass] = useState(
    existingCompetition?.competitionClass ?? "",
  );
  const [judgeName, setJudgeName] = useState(existingCompetition?.judgeName ?? "");
  const [overallResult, setOverallResult] = useState(
    existingCompetition?.overallResult ?? "",
  );
  const [placement, setPlacement] = useState(existingCompetition?.placement ?? "");
  const [notes, setNotes] = useState(existingCompetition?.notes ?? "");
  const [customScores, setCustomScores] = useState<CompetitionScoreField[]>(
    existingCompetition?.customScores ? [...existingCompetition.customScores] : [],
  );
  const [mediaIds, setMediaIds] = useState<string[]>(
    existingCompetition?.mediaIds ? [...existingCompetition.mediaIds] : [],
  );
  const [reminderEnabled, setReminderEnabled] = useState(
    Boolean(existingCompetition?.reminderEnabled),
  );
  const [reminderLeadOption, setReminderLeadOption] =
    useState<NotificationTimingOption>(
      existingCompetition?.reminderLeadOption ?? "1_day_before",
    );
  const [customLeadMinutes, setCustomLeadMinutes] = useState(
    typeof existingCompetition?.customLeadMinutes === "number"
      ? String(existingCompetition.customLeadMinutes)
      : "180",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAttachFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    const ctx = {
      ownerUserId: accountCtx.ownerUserId,
      deviceId: accountCtx.deviceId,
    };
    const isoDate = startTime
      ? `${competitionDate}T${startTime}:00Z`
      : `${competitionDate}T09:00:00Z`;
    const added: string[] = [];
    for (const file of files) {
      const kind = file.type.startsWith("video/")
        ? "video"
        : file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
          ? "document"
          : "photo";
      const savedMedia = await saveSessionMediaFile({
        ctx,
        dogId,
        file,
        fileName: file.name,
        kind,
        originalDateIso: isoDate,
      });
      added.push(savedMedia.id);
    }
    setMediaIds((prev) => [...new Set([...prev, ...added])]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !resolvedSportId || !competitionDate || saving) {
      setError("Competition Name, Sport and Competition Date are required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const originalIso = startTime
        ? `${competitionDate}T${startTime}:00`
        : `${competitionDate}T09:00:00`;
      const saved = await upsertCompetition(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          id: existingCompetition?.id,
          dogId,
          sportId: resolvedSportId,
          title: title.trim(),
          originalDate: originalIso,
          startTime: startTime || null,
          locationName: locationName.trim() || null,
          venueName: venueName.trim() || null,
          organisationClub: organisationClub.trim() || null,
          competitionClass: competitionClass.trim() || null,
          judgeName: judgeName.trim() || null,
          overallResult: overallResult.trim() || null,
          placement: placement.trim() || null,
          statusOverride,
          notes: notes.trim() || null,
          customScores,
          mediaIds,
          reminderEnabled,
          reminderLeadOption,
          customLeadMinutes:
            reminderLeadOption === "custom" ? Number(customLeadMinutes) || 180 : null,
        },
      );
      router.replace(`/dogs/${dogId}/sport/competitions/${saved.id}` as Route);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save competition.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (bundle !== undefined && sports.length === 0) {
    return (
      <Container preset="settings" className="space-y-6 pb-12">
        <div className="flex items-center justify-between gap-3">
          <Link
            href={`/dogs/${dogId}/sport/competitions` as Route}
            className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px]"
          >
            Back
          </Link>
          <h1 className="font-barlow text-[26px] font-extrabold uppercase leading-none">
            Add Competition
          </h1>
          <span className="w-16" aria-hidden="true" />
        </div>
        <EmptyState
          icon="goals"
          title="Add a Sport First"
          description="Create at least one user-defined sport before recording a competition or trial."
          action={
            <Link href={`/dogs/${dogId}/sport/new` as Route}>
              <Button actionIcon="action.add">Add Sport</Button>
            </Link>
          }
        />
      </Container>
    );
  }

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={
            (existingCompetition
              ? `/dogs/${dogId}/sport/competitions/${existingCompetition.id}`
              : `/dogs/${dogId}/sport/competitions`) as Route
          }
          className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          Cancel
        </Link>
        <h1 className="font-barlow text-[26px] font-extrabold uppercase leading-none sm:text-[30px]">
          {existingCompetition ? "Edit Competition" : "Add Competition"}
        </h1>
        <span className="w-16" aria-hidden="true" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Required Information */}
        <Card padding="lg" className="space-y-4">
          <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
            Competition Information
          </h2>

          <div className="space-y-1.5">
            <label
              htmlFor="comp-name"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Competition Name *
            </label>
            <input
              id="comp-name"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Autumn Regional Trial"
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="comp-sport"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Sport *
              </label>
              <select
                id="comp-sport"
                value={resolvedSportId}
                onChange={(e) => setSportId(e.target.value)}
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
              >
                {sports.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="comp-date"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Competition Date *
              </label>
              <input
                id="comp-date"
                type="date"
                required
                value={competitionDate}
                onChange={(e) => setCompetitionDate(e.target.value)}
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="comp-status"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Status
              </label>
              <select
                id="comp-status"
                value={statusOverride}
                onChange={(e) =>
                  setStatusOverride(
                    e.target.value as
                      | "upcoming"
                      | "completed"
                      | "cancelled"
                      | "withdrawn",
                  )
                }
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
              >
                <option value="upcoming">Upcoming</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="withdrawn">Withdrawn</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="comp-time"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Start Time (Optional)
              </label>
              <input
                id="comp-time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="comp-location"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Location (Optional)
              </label>
              <input
                id="comp-location"
                type="text"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="City / Grounds"
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="comp-club"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Organisation / Club (Optional)
              </label>
              <input
                id="comp-club"
                type="text"
                value={organisationClub}
                onChange={(e) => setOrganisationClub(e.target.value)}
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="comp-level"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Competition Level / Class (Optional)
              </label>
              <input
                id="comp-level"
                type="text"
                value={competitionClass}
                onChange={(e) => setCompetitionClass(e.target.value)}
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="comp-result"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Result / Score (Optional)
              </label>
              <input
                id="comp-result"
                type="text"
                value={overallResult}
                onChange={(e) => setOverallResult(e.target.value)}
                placeholder="e.g. Pass, 276/300, Clear round"
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="comp-placement"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Placement (Optional)
              </label>
              <input
                id="comp-placement"
                type="text"
                value={placement}
                onChange={(e) => setPlacement(e.target.value)}
                placeholder="e.g. 1st Place"
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="comp-venue"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Venue (Optional)
              </label>
              <input
                id="comp-venue"
                type="text"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="comp-judge"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Judge (Optional)
              </label>
              <input
                id="comp-judge"
                type="text"
                value={judgeName}
                onChange={(e) => setJudgeName(e.target.value)}
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="comp-notes"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Notes (Optional)
            </label>
            <textarea
              id="comp-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Judge feedback, course conditions, handler reflections..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[14px] text-[var(--text-primary)]"
            />
          </div>
        </Card>

        {/* Unlimited Flexible Custom Score Fields */}
        <Card padding="lg" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
                Custom Result / Score Fields
              </h2>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Add any custom label and value pairs (e.g. Tracking Score, Run Time, Points).
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              actionIcon="action.add"
              onClick={() =>
                setCustomScores((prev) => [...prev, { label: "", value: "" }])
              }
            >
              Add Score Field
            </Button>
          </div>

          {customScores.map((row, idx) => (
            <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                type="text"
                value={row.label}
                onChange={(e) =>
                  setCustomScores((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, label: e.target.value } : item,
                    ),
                  )
                }
                placeholder="Score label"
                className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px] text-[var(--text-primary)]"
              />
              <input
                type="text"
                value={row.value}
                onChange={(e) =>
                  setCustomScores((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, value: e.target.value } : item,
                    ),
                  )
                }
                placeholder="Value / score"
                className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px] text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={() =>
                  setCustomScores((prev) => prev.filter((_, i) => i !== idx))
                }
                className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] px-3 font-inter text-[12px] text-[var(--danger-text)] hover:bg-[var(--bg-canvas)]"
              >
                Remove
              </button>
            </div>
          ))}
        </Card>

        {/* Attachments & Reminder */}
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
                Attachments &amp; Reminder
              </h2>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Attach score sheets, certificates, photos or set a future event reminder.
              </p>
            </div>
            <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[12px] font-medium hover:border-[var(--accent-moss)]">
              <UlvenikIcon action="action.add" size={14} />
              <span>Attach File ({mediaIds.length})</span>
              <input
                type="file"
                multiple
                accept="image/*,video/*,application/pdf"
                onChange={handleAttachFile}
                className="sr-only"
              />
            </label>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3">
            <div>
              <p className="font-inter text-[14px] font-medium">
                Set Event Reminder
              </p>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Creates an inbox reminder prior to this competition date.
              </p>
            </div>
            <input
              type="checkbox"
              checked={reminderEnabled}
              onChange={(e) => setReminderEnabled(e.target.checked)}
              className="h-5 w-5 accent-[var(--accent-primary)]"
            />
          </label>

          {reminderEnabled ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                value={reminderLeadOption}
                onChange={(e) =>
                  setReminderLeadOption(e.target.value as NotificationTimingOption)
                }
                aria-label="Reminder timing"
                className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
              >
                <option value="at_time">At Event Time</option>
                <option value="1_hour_before">1 Hour Before</option>
                <option value="1_day_before">1 Day Before</option>
                <option value="custom">Custom Lead Minutes</option>
              </select>

              {reminderLeadOption === "custom" ? (
                <input
                  type="number"
                  min={5}
                  value={customLeadMinutes}
                  onChange={(e) => setCustomLeadMinutes(e.target.value)}
                  placeholder="Minutes before"
                  className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                />
              ) : null}
            </div>
          ) : null}
        </Card>

        {error ? (
          <p className="font-inter text-[13px] text-[var(--danger-text)]">{error}</p>
        ) : null}

        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={saving || !title.trim() || !resolvedSportId}
            actionIcon="action.save"
          >
            {saving
              ? "Saving…"
              : existingCompetition
                ? "Save Changes"
                : "Save Competition"}
          </Button>
        </div>
      </form>
    </Container>
  );
}
