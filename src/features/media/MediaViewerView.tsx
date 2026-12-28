"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { formatRegionalDate } from "@/core/domain/datetime";
import {
  formatStorageBytes,
  resolveMediaItemLinksAndSources,
} from "@/core/domain/media";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  addMediaToPersonalCollections,
  createPersonalMediaCollection,
  deleteMediaItemsWithLinks,
  getMediaBlobForItem,
  linkMediaToRecords,
  removeMediaFromPersonalCollection,
  toggleMediaFavourite,
  unlinkMediaFromRecord,
  updateMediaItemDetails,
  useMediaObjectUrl,
} from "@/core/repositories/media-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export function MediaViewerView({
  dogId,
  mediaId,
}: {
  readonly dogId: string;
  readonly mediaId: string;
}) {
  const sp = useSearchParams();
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;
  const activeCollectionId = sp.get("collectionId");

  const listParam = sp.get("list");
  const initialGalleryIds = useMemo(
    () =>
      listParam
        ? listParam
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean)
        : [],
    [listParam],
  );

  const [activeMediaId, setActiveMediaId] = useState(mediaId);
  const [photoZoom, setPhotoZoom] = useState<number>(1);
  const [docZoom, setDocZoom] = useState<number>(100);
  const [videoSpeed, setVideoSpeed] = useState<number>(1);
  const [pdfPageCount, setPdfPageCount] = useState<number | null>(null);
  const [pdfParseFailed, setPdfParseFailed] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [addColOpen, setAddColOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [editTitle, setEditTitle] = useState("");
  const [editDateYmd, setEditDateYmd] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const [newColName, setNewColName] = useState("");
  const [pickedColIds, setPickedColIds] = useState<string[]>([]);
  const [pickedSessionIds, setPickedSessionIds] = useState<string[]>([]);
  const [pickedHealthIds, setPickedHealthIds] = useState<string[]>([]);
  const [pickedCompIds, setPickedCompIds] = useState<string[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [
      dog,
      dogMedia,
      sessions,
      skills,
      exercises,
      scActivities,
      sports,
      healthRecords,
      competitions,
      personalCollections,
    ] = await Promise.all([
      db.dogs.get(dogId),
      db.mediaItems
        .where("dogId")
        .equals(dogId)
        .filter((m) => !m.isDeleted)
        .toArray(),
      db.sessions.where("dogId").equals(dogId).filter((s) => !s.isDeleted).toArray(),
      db.skills.where("dogId").equals(dogId).filter((s) => !s.isDeleted).toArray(),
      db.exercises.where("dogId").equals(dogId).filter((e) => !e.isDeleted).toArray(),
      db.scActivities.where("dogId").equals(dogId).filter((a) => !a.isDeleted).toArray(),
      db.sports.filter((sp) => !sp.isDeleted).toArray(),
      db.healthRecords.where("dogId").equals(dogId).filter((h) => !h.isDeleted).toArray(),
      db.competitions.where("dogId").equals(dogId).filter((c) => !c.isDeleted).toArray(),
      db.mediaCollections
        .where("dogId")
        .equals(dogId)
        .filter((c) => !c.isDeleted)
        .toArray(),
    ]);

    return {
      dog,
      dogMedia: dogMedia.sort((a, b) => b.originalDate.localeCompare(a.originalDate)),
      sessions,
      skills,
      exercises,
      scActivities,
      sports,
      healthRecords,
      competitions,
      personalCollections: personalCollections.sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    };
  }, [dogId]);

  const galleryItems = useMemo(() => {
    if (!bundle) return [];
    const byId = new Map(bundle.dogMedia.map((m) => [m.id, m]));
    if (initialGalleryIds.length > 0) {
      const ordered = initialGalleryIds
        .map((id) => byId.get(id))
        .filter((m): m is NonNullable<typeof m> => Boolean(m));
      if (ordered.length > 0) return ordered;
    }
    return bundle.dogMedia;
  }, [bundle, initialGalleryIds]);

  const activeIndex = galleryItems.findIndex((m) => m.id === activeMediaId);
  const currentItem =
    (activeIndex >= 0 ? galleryItems[activeIndex] : null) ??
    bundle?.dogMedia.find((m) => m.id === activeMediaId) ??
    null;

  const objectUrl = useMediaObjectUrl(currentItem?.id ?? null);

  // Cleanly stop video playback & reset zoom when changing gallery items or unmounting
  useEffect(() => {
    const vid = videoRef.current;
    return () => {
      if (vid) {
        vid.pause();
        vid.currentTime = 0;
      }
    };
  }, [activeMediaId]);

  // Parse PDF page count dynamically using pdf-lib when viewing a document
  useEffect(() => {
    let cancelled = false;
    if (!currentItem || currentItem.kind !== "document") {
      return;
    }
    void (async () => {
      try {
        const blob = await getMediaBlobForItem(currentItem.id);
        if (!blob || cancelled) return;
        const { PDFDocument } = await import("pdf-lib");
        const doc = await PDFDocument.load(await blob.arrayBuffer(), {
          ignoreEncryption: true,
        });
        if (!cancelled) {
          setPdfPageCount(doc.getPageCount());
          setPdfParseFailed(false);
        }
      } catch {
        if (!cancelled) {
          setPdfPageCount(null);
          setPdfParseFailed(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentItem]);

  const navigateGallery = (dir: -1 | 1) => {
    if (galleryItems.length <= 1 || activeIndex < 0) return;
    if (videoRef.current) {
      videoRef.current.pause();
    }
    const nextIdx = (activeIndex + dir + galleryItems.length) % galleryItems.length;
    setPhotoZoom(1);
    setDocZoom(100);
    setPdfPageCount(null);
    setPdfParseFailed(false);
    setActiveMediaId(galleryItems[nextIdx].id);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") navigateGallery(-1);
      if (e.key === "ArrowRight") navigateGallery(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!bundle) {
    return (
      <Container preset="workspace" className="py-12">
        <p className="font-inter text-[13px] text-[var(--text-muted)]">
          Loading media…
        </p>
      </Container>
    );
  }

  if (!currentItem) {
    return (
      <Container preset="settings" className="space-y-4">
        <EmptyState
          icon="card_view"
          title="Media Unavailable"
          description="This media file may have been deleted or could not be opened."
          action={
            <Link href={`/dogs/${dogId}?tab=media` as Route}>
              <Button>Back to Media Library</Button>
            </Link>
          }
        />
      </Container>
    );
  }

  const linkMeta = resolveMediaItemLinksAndSources({
    item: currentItem,
    sessions: bundle.sessions,
    skills: bundle.skills,
    exercises: bundle.exercises,
    scActivities: bundle.scActivities,
    sports: bundle.sports,
    healthRecords: bundle.healthRecords,
    competitions: bundle.competitions,
  });

  const personalMemberships = bundle.personalCollections.filter((c) =>
    currentItem.collectionIds.includes(c.id),
  );

  const label = currentItem.title?.trim() || currentItem.fileName;
  const ctx = {
    ownerUserId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
  };
  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  const handleDownload = async () => {
    const blob = await getMediaBlobForItem(currentItem.id);
    if (!blob) {
      setStatusMessage("Unable to access stored file blob.");
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = currentItem.fileName;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    setStatusMessage("File saved");
  };

  const handleShare = async () => {
    const blob = await getMediaBlobForItem(currentItem.id);
    if (!blob) return;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        const file = new File([blob], currentItem.fileName, {
          type: currentItem.mimeType,
        });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ title: label, files: [file] });
          return;
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          setStatusMessage("Share cancelled.");
          return;
        }
      }
    }
    await handleDownload();
  };

  const openEditDetails = () => {
    setEditTitle(currentItem.title ?? "");
    setEditDateYmd(currentItem.originalDate.slice(0, 10));
    setEditNotes(currentItem.notes ?? "");
    setMenuOpen(false);
    setEditOpen(true);
  };

  const handleSaveDetails = async (e: FormEvent) => {
    e.preventDefault();
    await updateMediaItemDetails(ctx, currentItem.id, {
      title: editTitle,
      notes: editNotes,
      originalDate: editDateYmd
        ? `${editDateYmd}T${currentItem.originalDate.slice(11) || "12:00:00Z"}`
        : currentItem.originalDate,
    });
    setEditOpen(false);
  };

  return (
    <Container preset="workspace" className="space-y-5">
      {/* Top Bar: Back, Title, Prev/Next Gallery, Heart & Menu */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => router.back()}
            className="shrink-0 font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            ← Back
          </button>
          <h1 className="truncate font-barlow text-[22px] font-bold uppercase tracking-[0.03em] text-[var(--text-primary)]">
            {label}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {galleryItems.length > 1 ? (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="secondary"
                className="min-h-[38px] px-3 text-[12px]"
                onClick={() => navigateGallery(-1)}
              >
                Prev
              </Button>
              <span className="px-1 font-inter text-[12px] text-[var(--text-muted)]">
                {activeIndex + 1}/{galleryItems.length}
              </span>
              <Button
                type="button"
                variant="secondary"
                className="min-h-[38px] px-3 text-[12px]"
                onClick={() => navigateGallery(1)}
              >
                Next
              </Button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => toggleMediaFavourite(ctx, currentItem.id)}
            aria-label={currentItem.isFavourite ? "Unfavourite" : "Favourite"}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] transition-colors ${
              currentItem.isFavourite
                ? "text-[var(--accent-primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <UlvenikIcon
              action={
                currentItem.isFavourite ? "state.favouriteFilled" : "state.favourite"
              }
              size={18}
            />
          </button>

          <Button
            type="button"
            variant="secondary"
            className="min-h-[40px] px-3 text-[13px]"
            onClick={handleDownload}
          >
            Download
          </Button>

          {currentItem.kind === "document" ? (
            <Button
              type="button"
              variant="secondary"
              className="min-h-[40px] px-3 text-[13px]"
              onClick={handleShare}
            >
              Share
            </Button>
          ) : null}

          <Button
            type="button"
            variant="secondary"
            aria-label="Media item menu"
            className="min-h-[40px] px-3"
            onClick={() => setMenuOpen(true)}
          >
            <UlvenikIcon action="action.overflow" size={18} />
          </Button>
        </div>
      </div>

      {statusMessage ? (
        <p className="rounded-[10px] border border-[var(--accent-mint)]/40 bg-[var(--accent-primary)]/10 px-3.5 py-2 font-inter text-[13px] text-[var(--text-primary)]">
          {statusMessage}
        </p>
      ) : null}

      {/* Responsive Desktop Split-Pane Viewer & Mobile Vertical Viewport */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Primary Viewer Canvas */}
        <div
          className="flex min-h-[340px] flex-col justify-between overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[#0E1110] p-3 lg:min-h-[540px]"
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
            const delta = endX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (Math.abs(delta) > 54) {
              navigateGallery(delta > 0 ? -1 : 1);
            }
          }}
        >
          {!objectUrl ? (
            <div className="flex flex-1 items-center justify-center">
              <p className="font-inter text-[13px] text-[#C9C9C9]">
                Opening file preview…
              </p>
            </div>
          ) : currentItem.kind === "photo" ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={objectUrl}
                alt={label}
                onDoubleClick={() => setPhotoZoom((z) => (z > 1 ? 1 : 2))}
                style={{ transform: `scale(${photoZoom})` }}
                className="max-h-[65vh] w-auto origin-center rounded-[10px] object-contain transition-transform duration-200"
              />
              <div className="flex items-center gap-1.5 pt-2">
                {[1, 1.5, 2, 3].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setPhotoZoom(z)}
                    className={`rounded-[8px] px-2.5 py-1 font-inter text-[12px] ${
                      photoZoom === z
                        ? "bg-[var(--accent-primary)] text-white"
                        : "bg-white/10 text-[#C9C9C9]"
                    }`}
                  >
                    {z}x
                  </button>
                ))}
              </div>
            </div>
          ) : currentItem.kind === "video" ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3">
              <video
                ref={videoRef}
                src={objectUrl}
                controls
                playsInline
                className="max-h-[62vh] w-full rounded-[10px] bg-black"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-inter text-[12px] text-[#8E8E8E]">Speed:</span>
                {PLAYBACK_SPEEDS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => {
                      setVideoSpeed(spd);
                      if (videoRef.current) videoRef.current.playbackRate = spd;
                    }}
                    className={`rounded-[8px] px-2.5 py-1 font-inter text-[12px] ${
                      videoSpeed === spd
                        ? "bg-[var(--accent-primary)] text-white"
                        : "bg-white/10 text-[#C9C9C9]"
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[#161B19] px-3 py-2">
                <p className="font-inter text-[12px] text-[#C9C9C9]">
                  {pdfParseFailed
                    ? "Preview limited — use Download or Open natively"
                    : pdfPageCount !== null
                      ? `PDF Document · ${pdfPageCount} page${pdfPageCount === 1 ? "" : "s"}`
                      : "Document Preview"}
                </p>
                <div className="flex items-center gap-1.5">
                  {[100, 125, 150].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setDocZoom(pct)}
                      className={`rounded px-2 py-1 font-inter text-[11px] ${
                        docZoom === pct
                          ? "bg-[var(--accent-primary)] text-white"
                          : "bg-white/10 text-[#C9C9C9]"
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-auto rounded-[10px] bg-[#1A1F1D]">
                <iframe
                  src={objectUrl}
                  title={label}
                  style={{ width: `${docZoom}%` }}
                  className="h-[460px] min-w-full border-0 lg:h-[520px]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Split-Pane Details, Collections & Linked Records Inspector */}
        <aside className="space-y-4">
          <Card padding="sm" className="space-y-3">
            <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
              Details
            </h2>
            <dl className="space-y-2 font-inter text-[13px]">
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--text-muted)]">File Name</dt>
                <dd className="truncate text-end font-medium text-[var(--text-primary)]">
                  {currentItem.fileName}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Media Date</dt>
                <dd className="font-medium text-[var(--text-primary)]">
                  {formatRegionalDate(currentItem.originalDate, df, tz)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Uploaded</dt>
                <dd className="text-[var(--text-secondary)]">
                  {formatRegionalDate(currentItem.createdAt, df, tz)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Size</dt>
                <dd className="text-[var(--text-secondary)]">
                  {formatStorageBytes(currentItem.sizeBytes)}
                </dd>
              </div>
            </dl>

            {currentItem.notes ? (
              <div className="border-t border-[var(--border-hairline)] pt-2.5">
                <p className="font-inter text-[12px] text-[var(--text-muted)]">
                  Notes
                </p>
                <p className="mt-1 whitespace-pre-wrap font-inter text-[13px] text-[var(--text-primary)]">
                  {currentItem.notes}
                </p>
              </div>
            ) : null}
          </Card>

          <Card padding="sm" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                Linked Records
              </h2>
              <Button
                type="button"
                variant="ghost"
                className="min-h-[34px] px-2.5 py-1 text-[12px]"
                onClick={() => {
                  setPickedSessionIds([]);
                  setPickedHealthIds([]);
                  setPickedCompIds([]);
                  setLinkOpen(true);
                }}
              >
                + Link
              </Button>
            </div>
            {linkMeta.links.length === 0 ? (
              <p className="font-inter text-[13px] text-[var(--text-muted)]">
                Not linked to any sessions or health records yet.
              </p>
            ) : (
              <div className="space-y-2">
                {linkMeta.links.map((lnk) => (
                  <div
                    key={`${lnk.refType}:${lnk.refId}`}
                    className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
                  >
                    <Link href={lnk.href as Route} className="min-w-0 flex-1">
                      <p className="truncate font-inter text-[13px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent-mint)]">
                        {lnk.title}
                      </p>
                      <p className="font-inter text-[11px] text-[var(--text-muted)]">
                        {lnk.categoryLabel} · {formatRegionalDate(lnk.dateIso, df, tz)}
                      </p>
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        unlinkMediaFromRecord(ctx, currentItem.id, lnk.refType, lnk.refId)
                      }
                      className="shrink-0 font-inter text-[11px] text-[var(--text-muted)] hover:text-[#E06C6C]"
                    >
                      Unlink
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card padding="sm" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                Collections
              </h2>
              <Button
                type="button"
                variant="ghost"
                className="min-h-[34px] px-2.5 py-1 text-[12px]"
                onClick={() => {
                  setPickedColIds([...currentItem.collectionIds]);
                  setNewColName("");
                  setAddColOpen(true);
                }}
              >
                Add
              </Button>
            </div>
            {personalMemberships.length === 0 ? (
              <p className="font-inter text-[13px] text-[var(--text-muted)]">
                No personal collections assigned.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {personalMemberships.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--accent-moss)]/50 bg-[var(--accent-primary)]/15 px-2.5 py-1 font-inter text-[12px] text-[var(--accent-mint)]"
                  >
                    <Link
                      href={`/dogs/${dogId}/media/collections/${encodeURIComponent(c.id)}` as Route}
                      className="hover:underline"
                    >
                      {c.name}
                    </Link>
                    <button
                      type="button"
                      aria-label={`Remove from ${c.name}`}
                      onClick={() =>
                        void removeMediaFromPersonalCollection(ctx, currentItem.id, c.id)
                      }
                      className="text-[12px] text-[var(--text-muted)] hover:text-[#E06C6C]"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </Card>
        </aside>
      </div>

      {/* Three-Dot Management Menu */}
      <ResponsiveModalOrSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Media Actions"
      >
        <div className="space-y-2.5">
          <Button variant="secondary" fullWidth onClick={openEditDetails}>
            Edit Details
          </Button>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              setMenuOpen(false);
              setPickedColIds([...currentItem.collectionIds]);
              setAddColOpen(true);
            }}
          >
            Add to Collection
          </Button>
          {personalMemberships.length > 0 ? (
            <Button
              variant="secondary"
              fullWidth
              onClick={async () => {
                setMenuOpen(false);
                if (
                  activeCollectionId &&
                  personalMemberships.some((c) => c.id === activeCollectionId)
                ) {
                  await removeMediaFromPersonalCollection(
                    ctx,
                    currentItem.id,
                    activeCollectionId,
                  );
                } else {
                  setPickedColIds([...currentItem.collectionIds]);
                  setAddColOpen(true);
                }
              }}
            >
              Remove from Collection
            </Button>
          ) : null}
          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              setMenuOpen(false);
              void handleDownload();
            }}
          >
            Download / Save
          </Button>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              setMenuOpen(false);
              void handleShare();
            }}
          >
            Share
          </Button>
          <Button
            variant="danger"
            fullWidth
            onClick={() => {
              setMenuOpen(false);
              setDeleteOpen(true);
            }}
          >
            Delete Media
          </Button>
        </div>
      </ResponsiveModalOrSheet>

      {/* Edit Details Modal */}
      <ResponsiveModalOrSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Media Details"
      >
        <form onSubmit={handleSaveDetails} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] text-[var(--text-secondary)]">
              Title
            </label>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder={currentItem.fileName}
              className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] text-[var(--text-secondary)]">
              Media Date
            </label>
            <input
              type="date"
              value={editDateYmd}
              onChange={(e) => setEditDateYmd(e.target.value)}
              className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block font-inter text-[13px] text-[var(--text-secondary)]">
              Description / Notes
            </label>
            <textarea
              rows={3}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-[14px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Changes</Button>
          </div>
        </form>
      </ResponsiveModalOrSheet>

      {/* Add to Collection Modal */}
      <ResponsiveModalOrSheet
        open={addColOpen}
        onClose={() => setAddColOpen(false)}
        title="Add to Collection"
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="New personal collection..."
              className="min-h-[40px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!newColName.trim()}
              onClick={async () => {
                const created = await createPersonalMediaCollection(ctx, dogId, newColName);
                setPickedColIds((prev) => [...prev, created.id]);
                setNewColName("");
              }}
            >
              Create
            </Button>
          </div>

          <div className="max-h-[240px] space-y-2 overflow-y-auto">
            {bundle.personalCollections.map((c) => {
              const checked = pickedColIds.includes(c.id);
              return (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5"
                >
                  <span className="font-inter text-[13px]">{c.name}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setPickedColIds((prev) =>
                        prev.includes(c.id)
                          ? prev.filter((x) => x !== c.id)
                          : [...prev, c.id],
                      )
                    }
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                  />
                </label>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAddColOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                await addMediaToPersonalCollections(ctx, [currentItem.id], pickedColIds);
                setAddColOpen(false);
              }}
            >
              Done
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      {/* Link Existing Records Modal */}
      <ResponsiveModalOrSheet
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title="Link to Records"
      >
        <div className="space-y-4">
          <div className="max-h-[260px] space-y-2 overflow-y-auto">
            {bundle.sessions
              .filter((s) => !s.isDraft)
              .map((s) => {
                const checked = pickedSessionIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
                  >
                    <span className="truncate font-inter text-[13px]">
                      {s.title} ({s.category === "sc" ? "S&C" : "Training"})
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setPickedSessionIds((prev) =>
                          prev.includes(s.id)
                            ? prev.filter((x) => x !== s.id)
                            : [...prev, s.id],
                        )
                      }
                      className="h-4 w-4 accent-[var(--accent-primary)]"
                    />
                  </label>
                );
              })}

            {bundle.healthRecords
              .filter((h) => !h.isArchived)
              .map((h) => {
                const checked = pickedHealthIds.includes(h.id);
                return (
                  <label
                    key={h.id}
                    className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
                  >
                    <span className="truncate font-inter text-[13px]">
                      {h.title} (Health)
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setPickedHealthIds((prev) =>
                          prev.includes(h.id)
                            ? prev.filter((x) => x !== h.id)
                            : [...prev, h.id],
                        )
                      }
                      className="h-4 w-4 accent-[var(--accent-primary)]"
                    />
                  </label>
                );
              })}

            {bundle.competitions
              .filter((c) => !c.isArchived)
              .map((c) => {
                const checked = pickedCompIds.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
                  >
                    <span className="truncate font-inter text-[13px]">
                      {c.title} (Sport)
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setPickedCompIds((prev) =>
                          prev.includes(c.id)
                            ? prev.filter((x) => x !== c.id)
                            : [...prev, c.id],
                        )
                      }
                      className="h-4 w-4 accent-[var(--accent-primary)]"
                    />
                  </label>
                );
              })}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setLinkOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                await linkMediaToRecords(ctx, currentItem.id, {
                  sessionIds: pickedSessionIds,
                  healthIds: pickedHealthIds,
                  competitionIds: pickedCompIds,
                });
                setLinkOpen(false);
              }}
            >
              Link Selected
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      {/* Delete Media Confirmation */}
      <ResponsiveModalOrSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Media?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[14px] text-[var(--text-secondary)]">
            {linkMeta.links.length > 0
              ? `Warning: "${label}" is attached to ${linkMeta.links.length} record${
                  linkMeta.links.length === 1 ? "" : "s"
                }. Deleting it removes this attachment from those records.`
              : `This permanently deletes "${label}" from your dog's Media Library.`}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await deleteMediaItemsWithLinks(ctx, [currentItem.id]);
                setDeleteOpen(false);
                router.replace(`/dogs/${dogId}?tab=media` as Route);
              }}
            >
              Delete Media
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
