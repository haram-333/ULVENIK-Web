"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { MediaItemRecord, SessionSCMeasurementValue } from "@/core/db/schema";
import {
  formatDurationCompact,
  formatRegionalDate,
  formatRegionalTime,
} from "@/core/domain/datetime";
import { generateSessionPdfBytes } from "@/core/pdf/session-pdf";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { useMediaObjectUrl } from "@/core/repositories/media-repository";
import {
  softDeleteSession,
  updateSessionRating,
} from "@/core/repositories/session-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "@/features/dogs/DogPhoto";
import { SessionRatingSheet, formatSessionRatingLabel } from "./SessionPickers";

function formatSCMeasurementList(m: SessionSCMeasurementValue): string {
  const parts: string[] = [];
  if (typeof m.sets === "number") parts.push(`${m.sets} sets`);
  if (typeof m.repetitions === "number") parts.push(`${m.repetitions} reps`);
  if (typeof m.durationSeconds === "number") {
    parts.push(formatDurationCompact(m.durationSeconds));
  }
  if (typeof m.distanceValue === "number") {
    parts.push(`${m.distanceValue} ${m.distanceUnit ?? "m"}`);
  }
  if (typeof m.weightValue === "number") {
    parts.push(`${m.weightValue} ${m.weightUnit ?? "kg"}`);
  }
  return parts.join(" · ");
}

export function MediaLightboxModal({
  media,
  onClose,
}: {
  media: MediaItemRecord | null;
  onClose: () => void;
}) {
  const objectUrl = useMediaObjectUrl(media?.id ?? null);
  if (!media) return null;

  return (
    <ResponsiveModalOrSheet
      open={Boolean(media)}
      onClose={onClose}
      title={media.title || media.fileName}
      maxWidthClass="md:max-w-[840px]"
    >
      <div className="space-y-4">
        {!objectUrl ? (
          <p className="py-12 text-center font-inter text-[13px] text-[var(--text-muted)]">
            Loading media preview…
          </p>
        ) : media.kind === "video" ? (
          <video
            src={objectUrl}
            controls
            className="max-h-[65vh] w-full rounded-[12px] bg-black"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={objectUrl}
            alt={media.title || media.fileName}
            className="mx-auto max-h-[65vh] w-auto rounded-[12px] object-contain"
          />
        )}
        <div className="flex justify-end">
          <Link href={`/dogs/${media.dogId}/media/${media.id}` as Route} onClick={onClose}>
            <Button variant="secondary">Open Full Viewer</Button>
          </Link>
        </div>
      </div>
    </ResponsiveModalOrSheet>
  );
}

/**
 * Shared Saved Session Details screen (`Bottom Nav Training v22 pp.5-7,12-15` & `S&C v53 p.4`).
 * Serves cross-dog Training, Dog Training history, Skill/Exercise histories, and S&C identically.
 */
export function SessionDetailsView({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const [menuOpen, setMenuOpen] = useState(false);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfState, setPdfState] = useState<"idle" | "exporting" | "ready" | "error">("idle");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [previewMedia, setPreviewMedia] = useState<MediaItemRecord | null>(null);

  const dateFmt = accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY";
  const timeFmt = accountCtx.account?.regional.timeFormat ?? "24h";
  const tzIana = accountCtx.account?.regional.timeZoneIana ?? "UTC";

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const session = await db.sessions.get(sessionId);
    if (!session || session.isDeleted) return { session: null };

    const [dog, skills, exercises, scActivities, sports, rewards, equipment, mediaItems] =
      await Promise.all([
        db.dogs.get(session.dogId),
        db.skills.where("dogId").equals(session.dogId).toArray(),
        db.exercises.where("dogId").equals(session.dogId).toArray(),
        db.scActivities.where("dogId").equals(session.dogId).toArray(),
        db.sports.toArray(),
        db.rewards.toArray(),
        db.equipment.toArray(),
        db.mediaItems.where("dogId").equals(session.dogId).filter((m) => !m.isDeleted).toArray(),
      ]);

    return {
      session,
      dog: dog ?? null,
      skills,
      exercises,
      scActivities,
      sports,
      rewards,
      equipment,
      mediaItems,
    };
  }, [sessionId]);

  if (bundle === undefined) {
    return (
      <Container preset="settings" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading session…
        </p>
      </Container>
    );
  }

  if (!bundle.session) {
    return (
      <Container preset="settings" className="space-y-6">
        <EmptyState
          icon="training"
          title="Session Not Found"
          description="This session record may have been deleted."
          action={
            <Link
              href="/training"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              Back to Training
            </Link>
          }
        />
      </Container>
    );
  }

  const {
    session,
    dog,
    skills,
    exercises,
    scActivities,
    sports,
    rewards,
    equipment,
    mediaItems,
  } = bundle;

  const isSC = session.category === "sc";
  const isSport = session.category === "sport";

  // Header Image Precedence (Bottom Nav Training v22 pp.5 & 12):
  // First linked skill with custom cover -> Dog profile photo -> Collapse completely cleanly.
  const firstSkillMediaId = !isSC
    ? session.trainingItems
        .map((ti) => skills.find((sk) => sk.id === ti.skillId && !sk.isDeleted)?.coverMediaId)
        .find((m): m is string => Boolean(m))
    : null;
  const headerMediaId =
    firstSkillMediaId ?? dog?.coverMediaId ?? dog?.thumbnailMediaId ?? null;

  const skillItemsDisplay = session.trainingItems.map((item) => {
    const sk = skills.find((s) => s.id === item.skillId);
    const ex = item.exerciseId
      ? exercises.find((e) => e.id === item.exerciseId)
      : undefined;
    return {
      skillId: item.skillId,
      skillActive: Boolean(sk && !sk.isDeleted),
      skillName: sk?.name ?? item.skillNameSnapshot ?? "Skill",
      exerciseId: item.exerciseId ?? null,
      exerciseActive: Boolean(ex && !ex.isDeleted),
      exerciseName: item.exerciseId
        ? (ex?.name ?? item.exerciseNameSnapshot ?? "Exercise")
        : undefined,
      successRatePercent: item.successRatePercent ?? null,
    };
  });

  const scItemsDisplay = session.scItems.map((item) => {
    const act = scActivities.find((a) => a.id === item.activityId);
    return {
      activityId: item.activityId,
      activityActive: Boolean(act && !act.isDeleted),
      activityName: act?.name ?? item.activityNameSnapshot ?? "Activity",
      metricsSummary: formatSCMeasurementList(item.measurements),
    };
  });

  const sportItemsDisplay = (session.sportItems ?? []).map((item) => {
    const sp = sports.find((s) => s.id === item.sportId);
    const linkedSkillNames = item.skillIds
      .map((id) => skills.find((s) => s.id === id)?.name)
      .filter((v): v is string => Boolean(v));
    const linkedExNames = item.exerciseIds
      .map((id) => exercises.find((e) => e.id === id)?.name)
      .filter((v): v is string => Boolean(v));
    const parts: string[] = [];
    if (linkedSkillNames.length > 0) parts.push(linkedSkillNames.join(", "));
    if (linkedExNames.length > 0) parts.push(linkedExNames.join(", "));
    if (
      session.sportItems.length > 1 &&
      typeof item.optionalDurationSeconds === "number" &&
      item.optionalDurationSeconds > 0
    ) {
      parts.push(formatDurationCompact(item.optionalDurationSeconds));
    }
    return {
      sportId: item.sportId,
      sportActive: Boolean(sp && !sp.isDeleted),
      sportName: sp?.name ?? "Sport",
      summary: parts.join(" · "),
      skillIds: item.skillIds,
      exerciseIds: item.exerciseIds,
    };
  });

  const resolvedRewards = session.rewardIds
    .map((id) => rewards.find((r) => r.id === id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r));
  const resolvedEquipment = session.equipmentIds
    .map((id) => equipment.find((e) => e.id === id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));
  const attachedMedia = session.mediaIds
    .map((id) => mediaItems.find((m) => m.id === id))
    .filter((m): m is MediaItemRecord => Boolean(m));

  const runPdfExport = async () => {
    setPdfModalOpen(true);
    setPdfState("exporting");
    try {
      const bytes = await generateSessionPdfBytes({
        session,
        dogName: dog?.name ?? "Dog",
        skillItemsDisplay,
        scItemsDisplay,
        sportItemsDisplay,
        rewardNames: resolvedRewards.map((r) => r.name),
        equipmentNames: resolvedEquipment.map((e) => e.name),
        mediaFileNames: attachedMedia.map((m) => m.title || m.fileName),
      });
      const bufferCopy = new Uint8Array(bytes.byteLength);
      bufferCopy.set(bytes);
      const blob = new Blob([bufferCopy], { type: "application/pdf" });
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfBlob(blob);
      setPdfUrl(URL.createObjectURL(blob));
      setPdfState("ready");
    } catch {
      setPdfState("error");
    }
  };

  const handleShareSession = async () => {
    setMenuOpen(false);
    try {
      const shareUrl = `${window.location.origin}/sessions/${session.id}`;
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Clipboard may be unavailable inside restricted headless frames
    }
    setShareToast("Share link copied");
    window.setTimeout(() => setShareToast(null), 3000);
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      router.back();
    } else if (dog) {
      router.push(`/dogs/${dog.id}?tab=${session.category}` as Route);
    } else {
      router.push("/training");
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Shallow Banner OR Clean Top Navigation Bar (Collapses cleanly when no image exists!) */}
      {headerMediaId ? (
        <div className="relative h-[160px] w-full overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--bg-section)] sm:h-[190px]">
          <DogPhoto
            mediaId={headerMediaId}
            alt={session.title}
            shape="wide"
            className="h-full w-full"
            iconSize={36}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/35" />
          <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-4 sm:px-8">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Back"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-white/15 bg-black/50 text-white backdrop-blur-sm hover:bg-black/70"
            >
              <UlvenikIcon action="action.back" size={18} />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Session options"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-white/15 bg-black/50 text-white backdrop-blur-sm hover:bg-black/70"
            >
              <UlvenikIcon action="action.overflow" size={18} />
            </button>
          </div>
        </div>
      ) : null}

      <Container preset="settings" className="space-y-6">
        {!headerMediaId ? (
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Back"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.back" size={18} />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Session options"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.overflow" size={18} />
            </button>
          </div>
        ) : null}

        {shareToast ? (
          <p
            role="status"
            className="rounded-[12px] border border-[var(--accent-mint)]/50 bg-[var(--accent-primary)]/15 px-4 py-2.5 font-inter text-[13px] font-medium text-[var(--accent-mint)]"
          >
            {shareToast}
          </p>
        ) : null}

        {/* Summary Header + Single Approved Edit Session Button */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <p className="font-barlow text-[13px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-mint)]">
              {isSC ? "S&C Session" : "Training Session"}
              {dog ? ` · ${dog.name}` : ""}
            </p>
            <h1 className="font-barlow text-[32px] font-extrabold uppercase leading-none text-[var(--text-primary)] sm:text-[38px]">
              {session.title}
            </h1>
            <p className="font-inter text-[13px] text-[var(--text-secondary)]">
              {formatRegionalDate(session.originalDate, dateFmt, tzIana)} ·{" "}
              {formatRegionalTime(session.originalDate, timeFmt, tzIana)}
              {session.durationSeconds > 0
                ? ` · ${formatDurationCompact(session.durationSeconds)}`
                : ""}
              {session.locationName ? ` · ${session.locationName}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/sessions/${session.id}/edit` as Route}
              className="inline-flex min-h-[46px] items-center justify-center gap-2.5 rounded-[12px] bg-[var(--accent-primary)] px-6 font-inter text-[14px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
            >
              <UlvenikIcon action="action.edit" size={17} />
              <span>Edit Session</span>
            </Link>

            {session.rating ? (
              <button
                type="button"
                onClick={() => setRatingOpen(true)}
                className="inline-flex min-h-[46px] items-center rounded-[12px] border border-[var(--accent-mint)]/50 bg-[var(--bg-section)] px-4 font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:border-[var(--accent-mint)]"
              >
                {formatSessionRatingLabel(session.rating)}
              </button>
            ) : null}
          </div>
        </div>

        {/* Purpose (Optional, Training only) */}
        {session.purpose ? (
          <Card className="space-y-1.5">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Purpose
            </h2>
            <p className="font-inter text-[14px] text-[var(--text-secondary)]">
              {session.purpose}
            </p>
          </Card>
        ) : null}

        {/* Linked Skills & Exercises OR S&C Activities */}
        {!isSC && skillItemsDisplay.length > 0 ? (
          <Card className="space-y-3">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Skills &amp; Exercises
            </h2>
            <div className="space-y-2">
              {skillItemsDisplay.map((item, idx) => (
                <div
                  key={`${item.skillId}-${item.exerciseId ?? "sk"}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3"
                >
                  <div className="min-w-0 font-inter text-[14px] font-medium">
                    {item.skillActive ? (
                      <Link
                        href={`/dogs/${session.dogId}/skills/${item.skillId}` as Route}
                        className="hover:text-[var(--accent-mint)] hover:underline"
                      >
                        {item.skillName}
                      </Link>
                    ) : (
                      <span>{item.skillName}</span>
                    )}
                    {item.exerciseName ? (
                      <>
                        <span className="mx-1.5 text-[var(--text-muted)]">›</span>
                        {item.exerciseActive && item.exerciseId ? (
                          <Link
                            href={`/dogs/${session.dogId}/exercises/${item.exerciseId}` as Route}
                            className="hover:text-[var(--accent-mint)] hover:underline"
                          >
                            {item.exerciseName}
                          </Link>
                        ) : (
                          <span>{item.exerciseName}</span>
                        )}
                      </>
                    ) : null}
                  </div>
                  {typeof item.successRatePercent === "number" ? (
                    <span className="rounded-full bg-[var(--accent-primary)]/15 px-2.5 py-0.5 font-inter text-[12px] font-medium text-[var(--accent-mint)]">
                      {item.successRatePercent}% Success
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          </Card>
        ) : null}

        {isSC && scItemsDisplay.length > 0 ? (
          <Card className="space-y-3">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Activities &amp; Measurements
            </h2>
            <div className="space-y-2">
              {scItemsDisplay.map((item, idx) => (
                <div
                  key={`${item.activityId}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3"
                >
                  {item.activityActive ? (
                    <Link
                      href={`/dogs/${session.dogId}/sc/activities/${item.activityId}` as Route}
                      className="font-inter text-[14px] font-semibold hover:text-[var(--accent-mint)] hover:underline"
                    >
                      {item.activityName}
                    </Link>
                  ) : (
                    <span className="font-inter text-[14px] font-semibold">
                      {item.activityName}
                    </span>
                  )}
                  <span className="font-inter text-[13px] text-[var(--accent-mint)]">
                    {item.metricsSummary || "Completed"}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        ) : null}

        {isSport && sportItemsDisplay.length > 0 ? (
          <Card className="space-y-3">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Sports Practised
            </h2>
            <div className="space-y-2">
              {sportItemsDisplay.map((item, idx) => (
                <div
                  key={`${item.sportId}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3"
                >
                  <div>
                    {item.sportActive ? (
                      <Link
                        href={`/dogs/${session.dogId}/sport/${item.sportId}` as Route}
                        className="font-inter text-[14px] font-semibold hover:text-[var(--accent-mint)] hover:underline"
                      >
                        {item.sportName}
                      </Link>
                    ) : (
                      <span className="font-inter text-[14px] font-semibold">
                        {item.sportName}
                      </span>
                    )}
                    {item.summary ? (
                      <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                        {item.summary}
                      </p>
                    ) : null}
                  </div>
                  <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
                </div>
              ))}
            </div>
          </Card>
        ) : null}

        {/* Rewards Used (no inline Edit links — changes via Edit Session button) */}
        {resolvedRewards.length > 0 ? (
          <Card className="space-y-2.5">
            <div className="flex items-center gap-2">
              <UlvenikIcon
                action="module.rewards"
                size={18}
                className="text-[var(--accent-mint)]"
              />
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
                Rewards Used
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {resolvedRewards.map((r) => (
                <span
                  key={r.id}
                  className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 font-inter text-[13px]"
                >
                  {r.name}
                </span>
              ))}
            </div>
          </Card>
        ) : null}

        {/* Equipment Used */}
        {resolvedEquipment.length > 0 ? (
          <Card className="space-y-2.5">
            <div className="flex items-center gap-2">
              <UlvenikIcon
                action="module.equipment"
                size={18}
                className="text-[var(--accent-mint)]"
              />
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
                Equipment Used
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {resolvedEquipment.map((e) => (
                <span
                  key={e.id}
                  className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 font-inter text-[13px]"
                >
                  {e.name}
                </span>
              ))}
            </div>
          </Card>
        ) : null}

        {/* Notes (hidden when empty) */}
        {session.notes ? (
          <Card className="space-y-1.5">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Notes
            </h2>
            <p className="whitespace-pre-wrap font-inter text-[14px] leading-[1.65] text-[var(--text-secondary)]">
              {session.notes}
            </p>
          </Card>
        ) : null}

        {/* Attached Media (no Manage Media button) */}
        {attachedMedia.length > 0 ? (
          <Card className="space-y-3">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Media
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {attachedMedia.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPreviewMedia(m)}
                  className="relative overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-left hover:border-[var(--accent-moss)]"
                >
                  <DogPhoto
                    mediaId={m.kind === "photo" ? m.id : null}
                    alt={m.title || m.fileName}
                    className="h-28 w-full"
                    iconSize={22}
                  />
                  {m.kind === "video" ? (
                    <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[11px] text-white">
                      <UlvenikIcon action="action.play" size={12} />
                      Video
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </Card>
        ) : null}
      </Container>

      {/* Overflow Menu (Exact Spec Order) */}
      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Session Options"
      >
        <div className="space-y-2.5">
          {!isSC ? (
            <>
              <button
                type="button"
                onClick={handleShareSession}
                className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
              >
                <UlvenikIcon action="action.details" size={18} />
                <span>Share Session</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void runPdfExport();
                }}
                className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
              >
                <UlvenikIcon action="action.save" size={18} />
                <span>Export as PDF</span>
              </button>
            </>
          ) : (
            <Link
              href={`/sessions/${session.id}/edit` as Route}
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 font-inter text-[14px] font-medium hover:border-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.edit" size={18} />
              <span>Edit Session</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setDeleteOpen(true);
            }}
            className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] bg-[var(--danger-fill)] px-4 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
          >
            Delete Session
          </button>
        </div>
      </ResponsiveModalOrSheet>

      {/* PDF Export Result Modal */}
      <ResponsiveModalOrSheet
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        title="Export as PDF"
      >
        <div className="space-y-4">
          {pdfState === "exporting" ? (
            <p className="font-inter text-[14px] text-[var(--text-secondary)]">
              Exporting PDF…
            </p>
          ) : pdfState === "error" ? (
            <>
              <p className="font-inter text-[14px] text-[var(--danger-text)]">
                Couldn&apos;t export PDF
              </p>
              <Button variant="primary" fullWidth onClick={runPdfExport}>
                Try Again
              </Button>
            </>
          ) : pdfUrl ? (
            <div className="space-y-4">
              <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                Your session PDF is ready. Save the generated document or open it in a new tab.
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <a
                  href={pdfUrl}
                  download={`${session.title.replace(/[^a-zA-Z0-9_-]+/g, "-")}.pdf`}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
                >
                  Save
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    const fileName = `${session.title.replace(/[^a-zA-Z0-9_-]+/g, "-")}.pdf`;
                    try {
                      if (
                        pdfBlob &&
                        typeof navigator !== "undefined" &&
                        typeof navigator.share === "function"
                      ) {
                        const pdfFile = new File([pdfBlob], fileName, {
                          type: "application/pdf",
                        });
                        if (navigator.canShare?.({ files: [pdfFile] })) {
                          await navigator.share({
                            title: session.title,
                            files: [pdfFile],
                          });
                          return;
                        }
                      }
                    } catch {
                      // Cancelled or unsupported file share; open printable view fallback
                    }
                    window.open(pdfUrl, "_blank", "noopener,noreferrer");
                  }}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-5 font-inter text-[14px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
                >
                  Share
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </ResponsiveModalOrSheet>

      {/* Delete Confirmation */}
      <ResponsiveModalOrSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Session?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            This will remove &ldquo;{session.title}&rdquo; from your history and analytics. Attached library media files remain in the dog&apos;s Media Library.
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await softDeleteSession(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  session.id,
                );
                setDeleteOpen(false);
                if (dog) {
                  router.push(`/dogs/${dog.id}?tab=${session.category}` as Route);
                } else {
                  router.push("/training");
                }
              }}
            >
              Delete Session
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      <SessionRatingSheet
        open={ratingOpen}
        onClose={() => setRatingOpen(false)}
        selected={session.rating}
        onSelect={async (next) => {
          await updateSessionRating(
            {
              ownerUserId: accountCtx.ownerUserId,
              deviceId: accountCtx.deviceId,
            },
            session.id,
            next,
          );
        }}
      />

      <MediaLightboxModal
        media={previewMedia}
        onClose={() => setPreviewMedia(null)}
      />
    </div>
  );
}
