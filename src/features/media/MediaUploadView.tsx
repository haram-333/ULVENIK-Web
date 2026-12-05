"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { MediaKind } from "@/core/db/schema";
import { formatRegionalDate } from "@/core/domain/datetime";
import { formatStorageBytes } from "@/core/domain/media";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  createPersonalMediaCollection,
  linkMediaToRecords,
  saveSessionMediaFile,
} from "@/core/repositories/media-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { SectionHeader } from "@/design-system/components/SectionHeader";

interface QueuedFile {
  readonly key: string;
  readonly file: File;
  readonly kind: MediaKind;
  readonly status: "pending" | "saved" | "failed";
  readonly savedMediaId?: string;
}

function detectFileKind(file: File): MediaKind {
  if (file.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(file.name)) {
    return "video";
  }
  if (
    file.type === "application/pdf" ||
    /\.(pdf|txt|doc|docx)$/i.test(file.name)
  ) {
    return "document";
  }
  return "photo";
}

export function MediaUploadView({ dogId }: { readonly dogId: string }) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [dog, sessions, healthRecords, competitions, collections] =
      await Promise.all([
        db.dogs.get(dogId),
        db.sessions
          .where("dogId")
          .equals(dogId)
          .filter((s) => !s.isDeleted && !s.isDraft)
          .toArray(),
        db.healthRecords
          .where("dogId")
          .equals(dogId)
          .filter((h) => !h.isDeleted && !h.isArchived)
          .toArray(),
        db.competitions
          .where("dogId")
          .equals(dogId)
          .filter((c) => !c.isDeleted && !c.isArchived)
          .toArray(),
        db.mediaCollections
          .where("dogId")
          .equals(dogId)
          .filter((c) => !c.isDeleted)
          .toArray(),
      ]);
    return {
      dog,
      sessions: sessions.sort((a, b) => b.originalDate.localeCompare(a.originalDate)),
      healthRecords: healthRecords.sort((a, b) =>
        b.originalDate.localeCompare(a.originalDate),
      ),
      competitions: competitions.sort((a, b) =>
        b.originalDate.localeCompare(a.originalDate),
      ),
      collections: collections.sort((a, b) => a.name.localeCompare(b.name)),
      todayYmd: new Date().toISOString().slice(0, 10),
    };
  }, [dogId]);

  const [queuedFiles, setQueuedFiles] = useState<QueuedFile[]>([]);
  const [title, setTitle] = useState("");
  const [mediaDateYmd, setMediaDateYmd] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedCollections, setSelectedCollections] = useState<string[]>([]);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);
  const [selectedHealthIds, setSelectedHealthIds] = useState<string[]>([]);
  const [selectedCompetitionIds, setSelectedCompetitionIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveMediaDate = mediaDateYmd || snapshot?.todayYmd || "";

  const handleSelectFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    if (picked.length === 0) return;
    e.target.value = "";
    setQueuedFiles((prev) => [
      ...prev,
      ...picked.map((f, idx) => ({
        key: `${f.name}-${f.size}-${Date.now()}-${idx}`,
        file: f,
        kind: detectFileKind(f),
        status: "pending" as const,
      })),
    ]);
    setError(null);
  };

  const ctx = {
    ownerUserId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
  };

  const df = regional?.dateFormat ?? "DD/MM/YYYY";
  const tz = regional?.timeZoneIana ?? "Europe/London";

  const hasUnsaved = queuedFiles.some((f) => f.status !== "saved");

  const availableLinksCount = useMemo(
    () =>
      (snapshot?.sessions.length ?? 0) +
      (snapshot?.healthRecords.length ?? 0) +
      (snapshot?.competitions.length ?? 0),
    [snapshot],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (queuedFiles.length === 0) {
      setError("Select at least one photo, video or document to upload.");
      return;
    }
    setSaving(true);
    setError(null);

    const updatedQueue: QueuedFile[] = [...queuedFiles];
    let anyFailure = false;

    for (let i = 0; i < updatedQueue.length; i += 1) {
      const qf = updatedQueue[i];
      if (qf.status === "saved") continue; // Preserve saved items without duplicating on retry

      try {
        const saved = await saveSessionMediaFile({
          ctx,
          dogId,
          file: qf.file,
          fileName: qf.file.name,
          kind: qf.kind,
          originalDateIso: effectiveMediaDate
            ? `${effectiveMediaDate}T12:00:00Z`
            : undefined,
          title: title.trim() || undefined,
          notes: notes.trim() || undefined,
          collectionIds: selectedCollections,
        });

        if (
          selectedSessionIds.length > 0 ||
          selectedHealthIds.length > 0 ||
          selectedCompetitionIds.length > 0
        ) {
          await linkMediaToRecords(ctx, saved.id, {
            sessionIds: selectedSessionIds,
            healthIds: selectedHealthIds,
            competitionIds: selectedCompetitionIds,
          });
        }

        updatedQueue[i] = {
          ...qf,
          status: "saved",
          savedMediaId: saved.id,
        };
      } catch {
        updatedQueue[i] = { ...qf, status: "failed" };
        anyFailure = true;
      }
    }

    setQueuedFiles(updatedQueue);
    setSaving(false);

    if (anyFailure) {
      setError(
        "Some files could not be saved. Retry to save only the remaining files without duplicating saved ones.",
      );
      return;
    }

    router.push(`/dogs/${dogId}?tab=media` as Route);
  };

  return (
    <Container preset="settings" className="space-y-6">
      <Link
        href={`/dogs/${dogId}?tab=media` as Route}
        className="inline-block font-inter text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        ← Back to Media Library
      </Link>

      <SectionHeader
        eyebrow={snapshot?.dog?.name ?? "Dog Profile"}
        title="Add Media"
        subtitle="Upload photos, videos and PDF documents together. Optionally backdate media, add to collections, or link to existing records."
      />

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="media-upload-input"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Files (Required — Photos, Videos, or PDFs)
            </label>
            <input
              id="media-upload-input"
              type="file"
              multiple
              accept="image/*,video/*,application/pdf"
              onChange={handleSelectFiles}
              className="block w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-inter text-[13px] text-[var(--text-primary)]"
            />
          </div>

          {queuedFiles.length > 0 ? (
            <ul className="space-y-2">
              {queuedFiles.map((qf) => (
                <li
                  key={qf.key}
                  className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-inter text-[13px] font-medium text-[var(--text-primary)]">
                      {qf.file.name}
                    </p>
                    <p className="font-inter text-[11px] text-[var(--text-muted)]">
                      {qf.kind.toUpperCase()} · {formatStorageBytes(qf.file.size)} ·{" "}
                      {qf.status === "saved"
                        ? "Saved"
                        : qf.status === "failed"
                          ? "Failed (ready to retry)"
                          : "Ready"}
                    </p>
                  </div>
                  {qf.status !== "saved" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setQueuedFiles((prev) => prev.filter((x) => x.key !== qf.key))
                      }
                      className="font-inter text-[12px] text-[var(--text-muted)] hover:text-[#E06C6C]"
                    >
                      Remove
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="media-title-input"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Title (Optional)
              </label>
              <input
                id="media-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Uses filename if blank"
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="media-date-input"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Media Date (Editable for Historical Uploads)
              </label>
              <input
                id="media-date-input"
                type="date"
                value={effectiveMediaDate}
                onChange={(e) => setMediaDateYmd(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-[14px]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="media-notes-input"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Description / Notes (Optional)
            </label>
            <textarea
              id="media-notes-input"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional description or observations..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 text-[14px]"
            />
          </div>
        </Card>

        {/* Personal Collections */}
        <Card className="space-y-3">
          <h3 className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em] text-[var(--text-primary)]">
            Personal Collections (Optional)
          </h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={newCollectionName}
              onChange={(e) => setNewCollectionName(e.target.value)}
              placeholder="Create a personal collection..."
              className="min-h-[40px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[13px]"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!newCollectionName.trim()}
              onClick={async () => {
                const created = await createPersonalMediaCollection(
                  ctx,
                  dogId,
                  newCollectionName,
                );
                setSelectedCollections((prev) => [...prev, created.id]);
                setNewCollectionName("");
              }}
            >
              Create
            </Button>
          </div>
          {snapshot && snapshot.collections.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {snapshot.collections.map((c) => {
                const active = selectedCollections.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      setSelectedCollections((prev) =>
                        prev.includes(c.id)
                          ? prev.filter((x) => x !== c.id)
                          : [...prev, c.id],
                      )
                    }
                    className={`min-h-[36px] rounded-[10px] border px-3 font-inter text-[13px] ${
                      active
                        ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          ) : null}
        </Card>

        {/* Optional Record Links */}
        {availableLinksCount > 0 ? (
          <Card className="space-y-3">
            <h3 className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em] text-[var(--text-primary)]">
              Link to Existing Records (Optional)
            </h3>
            <div className="max-h-[240px] space-y-2 overflow-y-auto">
              {snapshot?.sessions.map((s) => {
                const checked = selectedSessionIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-inter text-[13px] font-medium text-[var(--text-primary)]">
                        {s.title}
                      </p>
                      <p className="font-inter text-[11px] text-[var(--text-muted)]">
                        {s.category === "sc" ? "S&C" : "Training"} ·{" "}
                        {formatRegionalDate(s.originalDate, df, tz)}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedSessionIds((prev) =>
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

              {snapshot?.healthRecords.map((h) => {
                const checked = selectedHealthIds.includes(h.id);
                return (
                  <label
                    key={h.id}
                    className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-inter text-[13px] font-medium text-[var(--text-primary)]">
                        {h.title}
                      </p>
                      <p className="font-inter text-[11px] text-[var(--text-muted)]">
                        Health · {formatRegionalDate(h.originalDate, df, tz)}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedHealthIds((prev) =>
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

              {snapshot?.competitions.map((c) => {
                const checked = selectedCompetitionIds.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-inter text-[13px] font-medium text-[var(--text-primary)]">
                        {c.title}
                      </p>
                      <p className="font-inter text-[11px] text-[var(--text-muted)]">
                        Sport · {formatRegionalDate(c.originalDate, df, tz)}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedCompetitionIds((prev) =>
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
          </Card>
        ) : null}

        {error ? (
          <p className="rounded-[12px] border border-[#B45353]/50 bg-[#B45353]/12 px-4 py-2.5 font-inter text-[13px] text-[#E06C6C]">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Link href={`/dogs/${dogId}?tab=media` as Route}>
            <Button type="button" variant="secondary">
              Cancel
            </Button>
          </Link>
          <Button type="submit" disabled={saving || !hasUnsaved}>
            {saving ? "Uploading…" : "Save Media"}
          </Button>
        </div>
      </form>
    </Container>
  );
}
