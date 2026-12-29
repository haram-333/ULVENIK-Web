"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  DistanceUnit,
  SessionCategory,
  SessionRating,
  SessionRecord,
  SessionSCItem,
  SessionSkillItem,
  SessionSportItem,
  WeightUnit,
} from "@/core/db/schema";
import { filterDogSports, resolveLinkedWorkForSport } from "@/core/domain/sport";
import { formatDurationCompact } from "@/core/domain/datetime";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { saveSessionMediaFile } from "@/core/repositories/media-repository";
import {
  formatDefaultSessionTitle,
  saveOrUpdateSession,
} from "@/core/repositories/session-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "@/features/dogs/DogPhoto";
import { DogPickerSheet } from "@/features/dogs/DogPickerSheet";
import { MultiItemSelectionSheet } from "./RewardsEquipmentSheets";
import {
  MediaLibraryPickerSheet,
  SCActivitiesPickerSheet,
  SkillsExercisesPickerSheet,
} from "./SessionFormSheets";
import { SessionRatingSheet, formatSessionRatingLabel } from "./SessionPickers";

export interface RecordSessionViewProps {
  readonly existingSession?: SessionRecord | null;
  readonly initialCategory?: SessionCategory;
  readonly initialDogId?: string | null;
  readonly initialSkillId?: string | null;
  readonly initialExerciseId?: string | null;
  readonly initialActivityId?: string | null;
  readonly initialSportId?: string | null;
  readonly initialDate?: string | null;
}

export function RecordSessionView({
  existingSession,
  initialCategory = "training",
  initialDogId,
  initialSkillId,
  initialExerciseId,
  initialActivityId,
  initialSportId,
  initialDate,
}: RecordSessionViewProps) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const category: SessionCategory =
    existingSession?.category ??
    (initialCategory === "sc"
      ? "sc"
      : initialCategory === "sport"
        ? "sport"
        : "training");

  const data = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [
      dogs,
      skills,
      exercises,
      scActivities,
      sports,
      rewards,
      equipment,
      mediaItems,
      allSessions,
    ] = await Promise.all([
      db.dogs.filter((d) => !d.isDeleted && !d.isArchived).toArray(),
      db.skills.filter((s) => !s.isDeleted).toArray(),
      db.exercises.filter((e) => !e.isDeleted).toArray(),
      db.scActivities.filter((a) => !a.isDeleted).toArray(),
      db.sports.filter((sp) => !sp.isDeleted && !sp.isArchived).toArray(),
      db.rewards.filter((r) => !r.isDeleted && !r.isArchived).toArray(),
      db.equipment.filter((e) => !e.isDeleted && !e.isArchived).toArray(),
      db.mediaItems.filter((m) => !m.isDeleted).toArray(),
      db.sessions.filter((s) => !s.isDeleted && !s.isDraft).toArray(),
    ]);

    return {
      dogs: dogs.sort((a, b) => a.name.localeCompare(b.name)),
      skills,
      exercises,
      scActivities,
      sports,
      rewards: rewards.sort((a, b) => a.name.localeCompare(b.name)),
      equipment: equipment.sort((a, b) => a.name.localeCompare(b.name)),
      mediaItems,
      allSessions,
      nowLocalIso: new Date().toISOString().slice(0, 16),
    };
  }, []);

  const [selectedDogId, setSelectedDogId] = useState<string>(
    existingSession?.dogId ?? initialDogId ?? "",
  );
  const [title, setTitle] = useState<string>(existingSession?.title ?? "");
  const [dateTimeLocal, setDateTimeLocal] = useState<string>(
    existingSession?.originalDate?.slice(0, 16) ??
      (initialDate && /^\d{4}-\d{2}-\d{2}/.test(initialDate)
        ? `${initialDate.slice(0, 10)}T09:00`
        : ""),
  );
  const [purpose, setPurpose] = useState<string>(existingSession?.purpose ?? "");
  const [locationName, setLocationName] = useState<string>(
    existingSession?.locationName ?? "",
  );
  const [latitudeStr, setLatitudeStr] = useState<string>(
    typeof existingSession?.latitude === "number"
      ? String(existingSession.latitude)
      : "",
  );
  const [longitudeStr, setLongitudeStr] = useState<string>(
    typeof existingSession?.longitude === "number"
      ? String(existingSession.longitude)
      : "",
  );
  const [notes, setNotes] = useState<string>(existingSession?.notes ?? "");
  const [rating, setRating] = useState<SessionRating | null>(
    existingSession?.rating ?? null,
  );

  // Duration: Shared Timer + Manual Duration field
  const [manualMinutes, setManualMinutes] = useState<string>(
    existingSession && existingSession.durationSeconds > 0
      ? String(Math.round(existingSession.durationSeconds / 60))
      : "",
  );
  const [timerSeconds, setTimerSeconds] = useState<number>(
    existingSession?.timerUsed ? existingSession.durationSeconds : 0,
  );
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerUsed, setTimerUsed] = useState<boolean>(
    Boolean(existingSession?.timerUsed),
  );

  // Selected items
  const [trainingItems, setTrainingItems] = useState<SessionSkillItem[]>(
    existingSession?.trainingItems ? [...existingSession.trainingItems] : [],
  );
  const [scItems, setScItems] = useState<SessionSCItem[]>(
    existingSession?.scItems ? [...existingSession.scItems] : [],
  );
  const [sportItems, setSportItems] = useState<SessionSportItem[]>(
    existingSession?.sportItems ? [...existingSession.sportItems] : [],
  );
  const [rewardIds, setRewardIds] = useState<string[]>(
    existingSession?.rewardIds ? [...existingSession.rewardIds] : [],
  );
  const [equipmentIds, setEquipmentIds] = useState<string[]>(
    existingSession?.equipmentIds ? [...existingSession.equipmentIds] : [],
  );
  const [mediaIds, setMediaIds] = useState<string[]>(
    existingSession?.mediaIds ? [...existingSession.mediaIds] : [],
  );

  // Pre-seed context defaults cleanly once data loads on client
  const preseededRef = useRef(false);
  useEffect(() => {
    if (!data || preseededRef.current) return;
    preseededRef.current = true;

    const frame = requestAnimationFrame(() => {
      if (!dateTimeLocal) {
        setDateTimeLocal(data.nowLocalIso);
      }
      if (!selectedDogId && data.dogs[0]) {
        setSelectedDogId(data.dogs[0].id);
      }
      if (!existingSession && category === "training" && initialSkillId) {
        const sk = data.skills.find((s) => s.id === initialSkillId);
        const ex = initialExerciseId
          ? data.exercises.find((e) => e.id === initialExerciseId)
          : undefined;
        if (sk && trainingItems.length === 0) {
          setTrainingItems([
            {
              skillId: sk.id,
              skillNameSnapshot: sk.name,
              exerciseId: ex?.id ?? null,
              exerciseNameSnapshot: ex?.name ?? null,
              successRatePercent: null,
            },
          ]);
        }
      }
      if (!existingSession && category === "sc" && initialActivityId) {
        const act = data.scActivities.find((a) => a.id === initialActivityId);
        if (act && scItems.length === 0) {
          const dSpec = act.enabledMetrics.find((m) => m.kind === "distance");
          const wSpec = act.enabledMetrics.find(
            (m) => m.kind === "resistance_weight",
          );
          setScItems([
            {
              activityId: act.id,
              activityNameSnapshot: act.name,
              measurements: {
                distanceUnit:
                  dSpec?.unit === "km" || dSpec?.unit === "mi" || dSpec?.unit === "m"
                    ? dSpec.unit
                    : "m",
                weightUnit:
                  wSpec?.unit === "lb" || wSpec?.unit === "kg" ? wSpec.unit : "kg",
              },
            },
          ]);
        }
      }
      if (!existingSession && category === "sport" && initialSportId) {
        const sp = data.sports.find((s) => s.id === initialSportId);
        if (sp && sportItems.length === 0) {
          setSportItems([
            {
              sportId: sp.id,
              skillIds: [],
              exerciseIds: [],
              optionalDurationSeconds: null,
            },
          ]);
        }
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [
    data,
    dateTimeLocal,
    selectedDogId,
    existingSession,
    category,
    initialSkillId,
    initialExerciseId,
    initialActivityId,
    initialSportId,
    trainingItems.length,
    scItems.length,
    sportItems.length,
  ]);

  // Live Timer Tick
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // Sheet & Dialog states
  const [dogPickerOpen, setDogPickerOpen] = useState(false);
  const [skillsSheetOpen, setSkillsSheetOpen] = useState(false);
  const [scSheetOpen, setScSheetOpen] = useState(false);
  const [rewardsSheetOpen, setRewardsSheetOpen] = useState(false);
  const [equipmentSheetOpen, setEquipmentSheetOpen] = useState(false);
  const [mediaLibraryOpen, setMediaLibraryOpen] = useState(false);
  const [ratingSheetOpen, setRatingSheetOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dogs = data?.dogs ?? [];
  const activeDogId =
    dogs.some((d) => d.id === selectedDogId) ? selectedDogId : (dogs[0]?.id ?? "");
  const activeDog = dogs.find((d) => d.id === activeDogId) ?? null;

  // Automatic IndexedDB draft recovery while editing a resumed draft (Bottom Nav Training p. 10)
  useEffect(() => {
    if (!existingSession?.isDraft || !dirty || saving || !activeDogId) return;
    const timeout = window.setTimeout(async () => {
      try {
        const parsed = new Date(dateTimeLocal);
        const isoDate = Number.isNaN(parsed.getTime())
          ? new Date().toISOString()
          : parsed.toISOString();
        const manualNum = Number(manualMinutes);
        const effSeconds =
          manualMinutes.trim() !== "" && !Number.isNaN(manualNum) && manualNum >= 0
            ? Math.round(manualNum * 60)
            : timerUsed
              ? timerSeconds
              : 0;
        await saveOrUpdateSession(
          {
            ownerUserId: accountCtx.ownerUserId,
            deviceId: accountCtx.deviceId,
          },
          {
            id: existingSession.id,
            dogId: activeDogId,
            category,
            title,
            originalDate: isoDate,
            durationSeconds: effSeconds,
            timerUsed,
            purpose: category === "training" ? purpose : null,
            locationName: category === "training" ? locationName : null,
            notes,
            rating,
            trainingItems: category === "training" ? trainingItems : [],
            scItems: category === "sc" ? scItems : [],
            sportItems: category === "sport" ? sportItems : [],
            rewardIds,
            equipmentIds,
            mediaIds,
            isDraft: true,
          },
        );
        setDirty(false);
      } catch {
        // Silent draft autosave retry on next edit
      }
    }, 900);
    return () => window.clearTimeout(timeout);
  }, [
    existingSession,
    dirty,
    saving,
    activeDogId,
    accountCtx.ownerUserId,
    accountCtx.deviceId,
    category,
    title,
    dateTimeLocal,
    manualMinutes,
    timerUsed,
    timerSeconds,
    purpose,
    locationName,
    notes,
    rating,
    trainingItems,
    scItems,
    sportItems,
    rewardIds,
    equipmentIds,
    mediaIds,
  ]);

  const savedLocations = Array.from(
    new Set(
      (data?.allSessions ?? [])
        .filter((s) => s.dogId === activeDogId && s.locationName?.trim())
        .map((s) => s.locationName!.trim()),
    ),
  ).sort((a, b) => a.localeCompare(b));

  const dogMedia = (data?.mediaItems ?? []).filter((m) => m.dogId === activeDogId);

  const computeEffectiveDurationSeconds = (): number => {
    const manualNum = Number(manualMinutes);
    if (manualMinutes.trim() !== "" && !Number.isNaN(manualNum) && manualNum >= 0) {
      return Math.round(manualNum * 60);
    }
    return timerUsed ? timerSeconds : 0;
  };

  const handleBack = () => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    if (existingSession) {
      router.push(`/sessions/${existingSession.id}` as Route);
    } else if (activeDogId) {
      router.push(`/dogs/${activeDogId}?tab=${category}` as Route);
    } else {
      router.push("/training");
    }
  };

  const handleFileAttach = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0 || !activeDogId) return;
    e.target.value = "";
    const ctx = {
      ownerUserId: accountCtx.ownerUserId,
      deviceId: accountCtx.deviceId,
    };
    const isoDate = dateTimeLocal
      ? new Date(dateTimeLocal).toISOString()
      : new Date().toISOString();

    const createdIds: string[] = [];
    for (const file of files) {
      const savedMedia = await saveSessionMediaFile({
        ctx,
        dogId: activeDogId,
        file,
        fileName: file.name,
        kind: file.type.startsWith("video/") ? "video" : "photo",
        originalDateIso: isoDate,
      });
      createdIds.push(savedMedia.id);
    }
    setMediaIds((prev) => [...prev, ...createdIds]);
    setDirty(true);
  };

  const submitSession = async (asDraft: boolean) => {
    if (!activeDogId || saving) return;
    setSaving(true);
    setError(null);
    try {
      const parsed = new Date(dateTimeLocal);
      const isoDate = Number.isNaN(parsed.getTime())
        ? new Date().toISOString()
        : parsed.toISOString();

      const parsedLat =
        latitudeStr.trim() !== "" && Number.isFinite(Number(latitudeStr))
          ? Number(latitudeStr)
          : null;
      const parsedLng =
        longitudeStr.trim() !== "" && Number.isFinite(Number(longitudeStr))
          ? Number(longitudeStr)
          : null;

      const saved = await saveOrUpdateSession(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          id: existingSession?.id,
          dogId: activeDogId,
          category,
          title,
          originalDate: isoDate,
          durationSeconds: computeEffectiveDurationSeconds(),
          timerUsed,
          purpose: category === "training" ? purpose : null,
          locationName: category === "training" ? locationName : null,
          latitude:
            parsedLat !== null && parsedLng !== null ? parsedLat : null,
          longitude:
            parsedLat !== null && parsedLng !== null ? parsedLng : null,
          notes,
          rating,
          trainingItems: category === "training" ? trainingItems : [],
          scItems: category === "sc" ? scItems : [],
          sportItems: category === "sport" ? sportItems : [],
          rewardIds,
          equipmentIds,
          mediaIds,
          isDraft: asDraft,
        },
      );

      setTimerRunning(false);
      if (asDraft) {
        router.push(`/dogs/${activeDogId}` as Route);
      } else {
        router.replace(`/sessions/${saved.id}` as Route);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save session.");
    } finally {
      setSaving(false);
    }
  };

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitSession(false);
  };

  const resolvedSkillName = (item: SessionSkillItem) =>
    data?.skills.find((s) => s.id === item.skillId)?.name ??
    item.skillNameSnapshot ??
    "Skill";

  const resolvedExerciseName = (item: SessionSkillItem) =>
    item.exerciseId
      ? (data?.exercises.find((e) => e.id === item.exerciseId)?.name ??
        item.exerciseNameSnapshot ??
        "Exercise")
      : null;

  const headingTitle = existingSession
    ? category === "sc"
      ? "Edit S&C Session"
      : category === "sport"
        ? "Edit Sport Session"
        : "Edit Training Session"
    : category === "sc"
      ? "Record S&C Session"
      : category === "sport"
        ? "Record Sport Session"
        : "New Training Session";

  if (data !== undefined && dogs.length === 0) {
    return (
      <Container preset="settings" className="space-y-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px] font-medium"
          >
            Cancel
          </button>
          <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none">
            {headingTitle}
          </h1>
        </div>
        <EmptyState
          icon="dogs"
          title="No Dogs Yet"
          description="Add a dog first so your session belongs to a profile."
          action={
            <Link
              href="/dogs/new"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              <UlvenikIcon action="action.add" size={18} />
              <span>Add Dog</span>
            </Link>
          }
        />
      </Container>
    );
  }

  return (
    <Container preset="settings" className="space-y-6 pb-10">
      {/* Header: Cancel top-left, Centered Title (NO duplicate top-right Save!) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:flex-nowrap sm:gap-3">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          Cancel
        </button>

        <h1 className="order-3 w-full text-center font-barlow text-[24px] font-extrabold uppercase leading-none sm:order-none sm:w-auto sm:truncate sm:text-[32px]">
          {headingTitle}
        </h1>

        {!existingSession || existingSession.isDraft ? (
          <button
            type="button"
            disabled={saving || !activeDogId}
            onClick={() => submitSession(true)}
            className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[13px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
          >
            Save Draft
          </button>
        ) : (
          <span className="hidden w-[84px] sm:inline-block" aria-hidden="true" />
        )}
      </div>

      {/* Selected Dog Selector */}
      {activeDog ? (
        <button
          type="button"
          disabled={Boolean(existingSession && !existingSession.isDraft)}
          onClick={() => setDogPickerOpen(true)}
          className="flex w-full items-center justify-between gap-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 py-3 text-left transition-colors hover:border-[var(--accent-moss)] disabled:cursor-default disabled:hover:border-[var(--border-hairline)]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <DogPhoto
              mediaId={activeDog.thumbnailMediaId}
              alt={activeDog.name}
              className="h-11 w-11 shrink-0 rounded-[10px]"
              iconSize={18}
            />
            <div className="min-w-0">
              <p className="truncate font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                {activeDog.name}
              </p>
              <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                {activeDog.breed || "Mixed"}
              </p>
            </div>
          </div>
          {!existingSession || existingSession.isDraft ? (
            <span className="font-inter text-[12px] font-medium text-[var(--accent-mint)]">
              Change Dog
            </span>
          ) : null}
        </button>
      ) : null}

      <form onSubmit={handleFormSubmit} className="space-y-6">
        <Card padding="lg" className="space-y-5">
          {/* Session Name (Optional) */}
          <div className="space-y-1.5">
            <label
              htmlFor="session-title"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Session Name
            </label>
            <input
              id="session-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setDirty(true);
              }}
              placeholder={
                dateTimeLocal
                  ? `Default: ${formatDefaultSessionTitle(category, dateTimeLocal)}`
                  : "Optional — auto-generated title"
              }
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
          </div>

          {/* Date & Time (Pre-filled & Editable for Backdating) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="session-datetime"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Date &amp; Time
              </label>
              <input
                id="session-datetime"
                type="datetime-local"
                value={dateTimeLocal}
                onChange={(e) => {
                  setDateTimeLocal(e.target.value);
                  setDirty(true);
                }}
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
              />
            </div>

            {category === "training" ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="session-location"
                  className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
                >
                  Training Location (Optional)
                </label>
                <input
                  id="session-location"
                  type="text"
                  list="saved-dog-locations"
                  value={locationName}
                  onChange={(e) => {
                    setLocationName(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Choose or enter location"
                  className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
                />
                <datalist id="saved-dog-locations">
                  {savedLocations.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
                <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                  <input
                    type="number"
                    step="any"
                    value={latitudeStr}
                    onChange={(e) => {
                      setLatitudeStr(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Latitude (optional)"
                    aria-label="Map latitude"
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
                    aria-label="Map longitude"
                    className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>
              </div>
            ) : null}
          </div>

          {/* Session Duration: Shared Optional Live Timer + Manual Entry */}
          <div className="space-y-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
                  Session Duration (Optional)
                </p>
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  Use the live timer or enter total minutes manually.
                </p>
              </div>
              <span className="font-barlow text-[24px] font-bold tracking-[0.04em] text-[var(--accent-mint)]">
                {formatDurationCompact(
                  manualMinutes.trim() !== ""
                    ? computeEffectiveDurationSeconds()
                    : timerSeconds,
                ) || "0m"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant={timerRunning ? "secondary" : "primary"}
                onClick={() => {
                  setTimerUsed(true);
                  setTimerRunning((prev) => !prev);
                  setDirty(true);
                }}
              >
                {timerRunning
                  ? "Pause"
                  : timerSeconds > 0
                    ? "Resume"
                    : "Start Timer"}
              </Button>
              {timerSeconds > 0 || timerRunning ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setTimerRunning(false);
                    setManualMinutes(
                      String(Math.max(1, Math.round(timerSeconds / 60))),
                    );
                    setDirty(true);
                  }}
                >
                  Stop &amp; Apply
                </Button>
              ) : null}

              <div className="flex items-center gap-2 sm:ms-auto">
                <input
                  type="number"
                  min={0}
                  max={720}
                  value={manualMinutes}
                  onChange={(e) => {
                    setManualMinutes(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Minutes"
                  aria-label="Duration minutes"
                  className="min-h-[42px] w-28 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[15px] text-[var(--text-primary)] md:text-[13px]"
                />
                <span className="font-inter text-[12px] text-[var(--text-muted)]">
                  min
                </span>
              </div>
            </div>
          </div>
        </Card>

        {/* Training Skills & Exercises OR S&C Activities */}
        {category === "training" ? (
          <Card padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
                Skills &amp; Exercises
              </h2>
              <Button
                variant="secondary"
                actionIcon="action.add"
                onClick={() => setSkillsSheetOpen(true)}
              >
                Add Skills / Exercises
              </Button>
            </div>

            {trainingItems.length === 0 ? (
              <p className="font-inter text-[13px] text-[var(--text-muted)]">
                Optionally link one or more skills and exercises practised in this session.
              </p>
            ) : (
              <div className="space-y-2.5">
                {trainingItems.map((item, idx) => {
                  const skName = resolvedSkillName(item);
                  const exName = resolvedExerciseName(item);
                  return (
                    <div
                      key={`${item.skillId}-${item.exerciseId ?? "skill"}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="font-inter text-[14px] font-medium text-[var(--text-primary)]">
                          {exName ? `${skName} › ${exName}` : skName}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        {item.exerciseId ? (
                          <label className="flex items-center gap-1.5 font-inter text-[12px] text-[var(--text-secondary)]">
                            <span>Success %</span>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={item.successRatePercent ?? ""}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const parsed =
                                  raw === ""
                                    ? null
                                    : Math.max(0, Math.min(100, Number(raw)));
                                setTrainingItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, successRatePercent: parsed }
                                      : row,
                                  ),
                                );
                                setDirty(true);
                              }}
                              placeholder="Optional"
                              className="min-h-[36px] w-20 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2 text-right font-inter text-[13px] text-[var(--text-primary)]"
                            />
                          </label>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => {
                            setTrainingItems((prev) =>
                              prev.filter((_, i) => i !== idx),
                            );
                            setDirty(true);
                          }}
                          className="font-inter text-[12px] text-[var(--danger-text)] hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        ) : category === "sport" ? (
          <Card padding="lg" className="space-y-4">
            <div>
              <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
                Sports Practised
              </h2>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Select one or more user-created sports in this single session record.
              </p>
            </div>

            {(() => {
              if (!data) {
                return (
                  <p className="font-inter text-[13px] text-[var(--text-muted)]">
                    Loading sports…
                  </p>
                );
              }
              const dogSports = filterDogSports(data.sports, activeDogId);
              if (dogSports.length === 0) {
                return (
                  <div className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                    <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                      No sports have been added for this dog yet.
                    </p>
                    {activeDogId ? (
                      <Link href={`/dogs/${activeDogId}/sport/new` as Route}>
                        <Button variant="secondary" actionIcon="action.add">
                          Add Sport
                        </Button>
                      </Link>
                    ) : (
                      <Link href={"/dogs/new" as Route}>
                        <Button variant="secondary" actionIcon="action.add">
                          Add Dog First
                        </Button>
                      </Link>
                    )}
                  </div>
                );
              }

              const dogSkills = data.skills.filter(
                (sk) => sk.dogId === activeDogId && !sk.isArchived,
              );
              const dogExercises = data.exercises.filter(
                (ex) => ex.dogId === activeDogId && !ex.isArchived,
              );

              return (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {dogSports.map((sp) => {
                      const active = sportItems.some((item) => item.sportId === sp.id);
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => {
                            setSportItems((prev) =>
                              active
                                ? prev.filter((item) => item.sportId !== sp.id)
                                : [
                                    ...prev,
                                    {
                                      sportId: sp.id,
                                      skillIds: [],
                                      exerciseIds: [],
                                      optionalDurationSeconds: null,
                                    },
                                  ],
                            );
                            setDirty(true);
                          }}
                          className={`min-h-[40px] rounded-[10px] border px-3.5 font-inter text-[13px] font-medium transition-colors ${
                            active
                              ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent-moss)]"
                          }`}
                        >
                          {sp.name}
                        </button>
                      );
                    })}
                  </div>

                  {sportItems.map((item) => {
                    const sp = dogSports.find((s) => s.id === item.sportId);
                    if (!sp) return null;
                    const linked = resolveLinkedWorkForSport(
                      sp,
                      dogSkills,
                      dogExercises,
                    );
                    const availableSkills =
                      linked.linkedSkills.length > 0 ? linked.linkedSkills : dogSkills;
                    const availableExercises =
                      linked.linkedExercises.length > 0
                        ? linked.linkedExercises
                        : dogExercises;

                    return (
                      <div
                        key={sp.id}
                        className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em]">
                            {sp.name}
                          </p>
                          {sportItems.length > 1 ? (
                            <label className="flex items-center gap-2 font-inter text-[12px] text-[var(--text-secondary)]">
                              <span>Sport time (optional min)</span>
                              <input
                                type="number"
                                min={0}
                                value={
                                  typeof item.optionalDurationSeconds === "number"
                                    ? Math.round(item.optionalDurationSeconds / 60)
                                    : ""
                                }
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  const sec =
                                    raw === ""
                                      ? null
                                      : Math.max(0, Math.round(Number(raw) * 60));
                                  setSportItems((prev) =>
                                    prev.map((row) =>
                                      row.sportId === sp.id
                                        ? { ...row, optionalDurationSeconds: sec }
                                        : row,
                                    ),
                                  );
                                  setDirty(true);
                                }}
                                placeholder="Auto"
                                className="min-h-[36px] w-20 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2 text-right font-inter text-[13px] text-[var(--text-primary)]"
                              />
                            </label>
                          ) : null}
                        </div>

                        {availableSkills.length > 0 ? (
                          <div className="space-y-1.5">
                            <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                              Skills Practised
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {availableSkills.map((sk) => {
                                const on = item.skillIds.includes(sk.id);
                                return (
                                  <button
                                    key={sk.id}
                                    type="button"
                                    onClick={() => {
                                      setSportItems((prev) =>
                                        prev.map((row) =>
                                          row.sportId === sp.id
                                            ? {
                                                ...row,
                                                skillIds: on
                                                  ? row.skillIds.filter((id) => id !== sk.id)
                                                  : [...row.skillIds, sk.id],
                                              }
                                            : row,
                                        ),
                                      );
                                      setDirty(true);
                                    }}
                                    className={`rounded-[8px] border px-2.5 py-1 font-inter text-[12px] ${
                                      on
                                        ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                                        : "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                                    }`}
                                  >
                                    {sk.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}

                        {availableExercises.length > 0 ? (
                          <div className="space-y-1.5">
                            <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                              Exercises Completed
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {availableExercises.map((ex) => {
                                const on = item.exerciseIds.includes(ex.id);
                                return (
                                  <button
                                    key={ex.id}
                                    type="button"
                                    onClick={() => {
                                      setSportItems((prev) =>
                                        prev.map((row) =>
                                          row.sportId === sp.id
                                            ? {
                                                ...row,
                                                exerciseIds: on
                                                  ? row.exerciseIds.filter(
                                                      (id) => id !== ex.id,
                                                    )
                                                  : [...row.exerciseIds, ex.id],
                                              }
                                            : row,
                                        ),
                                      );
                                      setDirty(true);
                                    }}
                                    className={`rounded-[8px] border px-2.5 py-1 font-inter text-[12px] ${
                                      on
                                        ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                                        : "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                                    }`}
                                  >
                                    {ex.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </Card>
        ) : (
          <Card padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
                S&amp;C Activities
              </h2>
              <Button
                variant="secondary"
                actionIcon="action.add"
                onClick={() => setScSheetOpen(true)}
              >
                Add Activities
              </Button>
            </div>

            {scItems.length === 0 ? (
              <p className="font-inter text-[13px] text-[var(--text-muted)]">
                Select one or more user-created activities to record measurements inside this session.
              </p>
            ) : (
              <div className="space-y-3">
                {scItems.map((item, idx) => {
                  const act = data?.scActivities.find(
                    (a) => a.id === item.activityId,
                  );
                  const actName =
                    act?.name ?? item.activityNameSnapshot ?? "Activity";
                  const metrics = act?.enabledMetrics ?? [];
                  const m = item.measurements;

                  const patchMeasurement = (
                    patch: Partial<SessionSCItem["measurements"]>,
                  ) => {
                    setScItems((prev) =>
                      prev.map((row, i) =>
                        i === idx
                          ? {
                              ...row,
                              measurements: { ...row.measurements, ...patch },
                            }
                          : row,
                      ),
                    );
                    setDirty(true);
                  };

                  return (
                    <div
                      key={`${item.activityId}-${idx}`}
                      className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-inter text-[15px] font-semibold">
                          {actName}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setScItems((prev) => prev.filter((_, i) => i !== idx));
                            setDirty(true);
                          }}
                          className="font-inter text-[12px] text-[var(--danger-text)] hover:underline"
                        >
                          Remove
                        </button>
                      </div>

                      {metrics.length === 0 ? (
                        <p className="font-inter text-[12px] text-[var(--text-muted)]">
                          No measurements configured on this activity.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {metrics.some((x) => x.kind === "repetitions") ? (
                            <label className="space-y-1 font-inter text-[12px] text-[var(--text-secondary)]">
                              <span>Repetitions</span>
                              <input
                                type="number"
                                min={0}
                                value={m.repetitions ?? ""}
                                onChange={(e) =>
                                  patchMeasurement({
                                    repetitions:
                                      e.target.value === ""
                                        ? null
                                        : Number(e.target.value),
                                  })
                                }
                                className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[14px] text-[var(--text-primary)]"
                              />
                            </label>
                          ) : null}

                          {metrics.some((x) => x.kind === "sets") ? (
                            <label className="space-y-1 font-inter text-[12px] text-[var(--text-secondary)]">
                              <span>Sets</span>
                              <input
                                type="number"
                                min={0}
                                value={m.sets ?? ""}
                                onChange={(e) =>
                                  patchMeasurement({
                                    sets:
                                      e.target.value === ""
                                        ? null
                                        : Number(e.target.value),
                                  })
                                }
                                className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[14px] text-[var(--text-primary)]"
                              />
                            </label>
                          ) : null}

                          {metrics.some((x) => x.kind === "duration_seconds") ? (
                            <label className="space-y-1 font-inter text-[12px] text-[var(--text-secondary)]">
                              <span>Activity Duration (seconds)</span>
                              <input
                                type="number"
                                min={0}
                                value={m.durationSeconds ?? ""}
                                onChange={(e) =>
                                  patchMeasurement({
                                    durationSeconds:
                                      e.target.value === ""
                                        ? null
                                        : Number(e.target.value),
                                  })
                                }
                                className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[14px] text-[var(--text-primary)]"
                              />
                            </label>
                          ) : null}

                          {metrics.some((x) => x.kind === "distance") ? (
                            <div className="space-y-1 font-inter text-[12px] text-[var(--text-secondary)]">
                              <span>Distance</span>
                              <div className="flex gap-2">
                                <input
                                  type="number"
                                  step="0.01"
                                  min={0}
                                  value={m.distanceValue ?? ""}
                                  onChange={(e) =>
                                    patchMeasurement({
                                      distanceValue:
                                        e.target.value === ""
                                          ? null
                                          : Number(e.target.value),
                                    })
                                  }
                                  className="min-h-[40px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[14px] text-[var(--text-primary)]"
                                />
                                <select
                                  value={m.distanceUnit ?? "m"}
                                  aria-label="Distance unit"
                                  onChange={(e) =>
                                    patchMeasurement({
                                      distanceUnit: e.target.value as DistanceUnit,
                                    })
                                  }
                                  className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2.5 text-[13px] text-[var(--text-primary)]"
                                >
                                  <option value="m">m</option>
                                  <option value="km">km</option>
                                  <option value="mi">mi</option>
                                </select>
                              </div>
                            </div>
                          ) : null}

                          {metrics.some((x) => x.kind === "resistance_weight") ? (
                            <div className="space-y-1 font-inter text-[12px] text-[var(--text-secondary)]">
                              <span>Resistance / Weight</span>
                              <div className="flex gap-2">
                                <input
                                  type="number"
                                  step="0.1"
                                  min={0}
                                  value={m.weightValue ?? ""}
                                  onChange={(e) =>
                                    patchMeasurement({
                                      weightValue:
                                        e.target.value === ""
                                          ? null
                                          : Number(e.target.value),
                                    })
                                  }
                                  className="min-h-[40px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 text-[14px] text-[var(--text-primary)]"
                                />
                                <select
                                  value={m.weightUnit ?? "kg"}
                                  aria-label="Weight unit"
                                  onChange={(e) =>
                                    patchMeasurement({
                                      weightUnit: e.target.value as WeightUnit,
                                    })
                                  }
                                  className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2.5 text-[13px] text-[var(--text-primary)]"
                                >
                                  <option value="kg">kg</option>
                                  <option value="lb">lb</option>
                                </select>
                              </div>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        )}

        {/* Shared Rewards, Equipment, Notes & Media */}
        <Card padding="lg" className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setRewardsSheetOpen(true)}
              className="flex min-h-[54px] items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 text-left hover:border-[var(--accent-moss)]"
            >
              <div className="flex items-center gap-3">
                <UlvenikIcon
                  action="module.rewards"
                  size={20}
                  className="text-[var(--accent-mint)]"
                />
                <div>
                  <p className="font-inter text-[14px] font-medium">
                    Rewards (Optional)
                  </p>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    {rewardIds.length > 0
                      ? `${rewardIds.length} selected`
                      : "Tap to select or add"}
                  </p>
                </div>
              </div>
              <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
            </button>

            <button
              type="button"
              onClick={() => setEquipmentSheetOpen(true)}
              className="flex min-h-[54px] items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 text-left hover:border-[var(--accent-moss)]"
            >
              <div className="flex items-center gap-3">
                <UlvenikIcon
                  action="module.equipment"
                  size={20}
                  className="text-[var(--accent-mint)]"
                />
                <div>
                  <p className="font-inter text-[14px] font-medium">
                    Equipment (Optional)
                  </p>
                  <p className="font-inter text-[12px] text-[var(--text-muted)]">
                    {equipmentIds.length > 0
                      ? `${equipmentIds.length} selected`
                      : "Tap to select or add"}
                  </p>
                </div>
              </div>
              <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
            </button>
          </div>

          {category === "training" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="session-purpose"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Purpose (Optional)
              </label>
              <input
                id="session-purpose"
                type="text"
                value={purpose}
                onChange={(e) => {
                  setPurpose(e.target.value);
                  setDirty(true);
                }}
                placeholder="Describe why this session was recorded..."
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
              />
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="session-notes"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Session Notes (Optional)
            </label>
            <textarea
              id="session-notes"
              rows={4}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setDirty(true);
              }}
              placeholder="Record your observations, progress or anything worth remembering..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
          </div>

          {/* Optional Photos & Videos */}
          <div className="space-y-3">
            <p className="font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Photos &amp; Videos (Optional)
            </p>
            <div className="flex flex-wrap gap-2.5">
              <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[13px] font-medium hover:border-[var(--accent-moss)]">
                <span>Take Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileAttach}
                  className="sr-only"
                />
              </label>

              <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[13px] font-medium hover:border-[var(--accent-moss)]">
                <span>Record Video</span>
                <input
                  type="file"
                  accept="video/*"
                  capture="environment"
                  onChange={handleFileAttach}
                  className="sr-only"
                />
              </label>

              <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[13px] font-medium hover:border-[var(--accent-moss)]">
                <span>Upload Files</span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  onChange={handleFileAttach}
                  className="sr-only"
                />
              </label>

              <Button
                variant="secondary"
                onClick={() => setMediaLibraryOpen(true)}
                className="min-h-[42px]"
              >
                Choose Library
              </Button>
            </div>

            {mediaIds.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {mediaIds.map((mId) => {
                  const m = dogMedia.find((item) => item.id === mId);
                  return (
                    <div
                      key={mId}
                      className="overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                    >
                      <DogPhoto
                        mediaId={m?.kind === "photo" ? m.id : null}
                        alt={m?.fileName ?? "Session media"}
                        className="h-24 w-full"
                        iconSize={20}
                      />
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                        <span className="truncate font-inter text-[11px] text-[var(--text-secondary)]">
                          {m?.title || m?.fileName || "Attached"}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setMediaIds((prev) => prev.filter((id) => id !== mId));
                            setDirty(true);
                          }}
                          className="shrink-0 font-inter text-[11px] text-[var(--danger-text)] hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Optional Session Rating */}
          <button
            type="button"
            onClick={() => setRatingSheetOpen(true)}
            className="flex min-h-[50px] w-full items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 text-left hover:border-[var(--accent-moss)]"
          >
            <div>
              <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
                Session Rating (Optional)
              </p>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                {rating ? formatSessionRatingLabel(rating) : "Unrated"}
              </p>
            </div>
            <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
          </button>
        </Card>

        {error ? (
          <p className="font-inter text-[13px] text-[var(--danger-text)]">{error}</p>
        ) : null}

        {/* Single Bottom Forest-Green Save CTA */}
        <Button
          type="submit"
          variant="primary"
          actionIcon="action.save"
          fullWidth
          disabled={saving || !activeDogId}
        >
          {saving
            ? "Saving…"
            : existingSession && !existingSession.isDraft
              ? "Save Changes"
              : category === "sc"
                ? "Save S&C Session"
                : category === "sport"
                  ? "Save Sport Session"
                  : "Save Session"}
        </Button>
      </form>

      {/* Supporting Sheets & Dialogs */}
      <DogPickerSheet
        open={dogPickerOpen}
        onClose={() => setDogPickerOpen(false)}
        dogs={dogs}
        selectedDogId={activeDogId}
        onSelectDog={(dog) => {
          setSelectedDogId(dog.id);
          setTrainingItems([]);
          setScItems([]);
          setSportItems([]);
          setDirty(true);
        }}
      />

      <SkillsExercisesPickerSheet
        open={skillsSheetOpen}
        onClose={() => setSkillsSheetOpen(false)}
        dogId={activeDogId}
        skills={data?.skills ?? []}
        exercises={data?.exercises ?? []}
        selectedItems={trainingItems}
        onChangeSelectedItems={(next) => {
          setTrainingItems(next);
          setDirty(true);
        }}
      />

      <SCActivitiesPickerSheet
        open={scSheetOpen}
        onClose={() => setScSheetOpen(false)}
        dogId={activeDogId}
        activities={data?.scActivities ?? []}
        selectedItems={scItems}
        onChangeSelectedItems={(next) => {
          setScItems(next);
          setDirty(true);
        }}
      />

      <MultiItemSelectionSheet
        kind="rewards"
        open={rewardsSheetOpen}
        onClose={() => setRewardsSheetOpen(false)}
        items={data?.rewards ?? []}
        selectedIds={rewardIds}
        onChangeSelectedIds={(next) => {
          setRewardIds(next);
          setDirty(true);
        }}
        writeCtx={{
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        }}
      />

      <MultiItemSelectionSheet
        kind="equipment"
        open={equipmentSheetOpen}
        onClose={() => setEquipmentSheetOpen(false)}
        items={data?.equipment ?? []}
        selectedIds={equipmentIds}
        onChangeSelectedIds={(next) => {
          setEquipmentIds(next);
          setDirty(true);
        }}
        writeCtx={{
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        }}
      />

      <MediaLibraryPickerSheet
        open={mediaLibraryOpen}
        onClose={() => setMediaLibraryOpen(false)}
        mediaItems={dogMedia}
        selectedMediaIds={mediaIds}
        onChangeSelectedMediaIds={(next) => {
          setMediaIds(next);
          setDirty(true);
        }}
      />

      <SessionRatingSheet
        open={ratingSheetOpen}
        onClose={() => setRatingSheetOpen(false)}
        selected={rating}
        onSelect={(next) => {
          setRating(next);
          setDirty(true);
        }}
      />

      <ResponsiveModalOrSheet
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title="Unsaved Changes"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            You have unsaved edits on this session.
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDiscardOpen(false)}>
              Keep Editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setDiscardOpen(false);
                if (existingSession) {
                  router.push(`/sessions/${existingSession.id}` as Route);
                } else {
                  router.push("/training");
                }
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
