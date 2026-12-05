"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import type { DogRecord } from "@/core/db/schema";
import { formatDogAgeLabel } from "@/core/domain/datetime";
import type { GeneratedExportResult } from "@/core/domain/exports";
import { hasSportPack } from "@/core/permissions/rbac";

function formatFileSizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "@/features/dogs/DogPhoto";

export const ALL_DOGS_SCOPE = "all_dogs";

export function TimelineDogScopeBanner({
  dogs,
  selectedScope,
  onSelectScope,
  allowAllDogs = false,
  showAge = false,
}: {
  readonly dogs: readonly DogRecord[];
  readonly selectedScope: string;
  readonly onSelectScope: (scope: string) => void;
  readonly allowAllDogs?: boolean;
  readonly showAge?: boolean;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const activeDog =
    selectedScope === ALL_DOGS_SCOPE
      ? null
      : (dogs.find((d) => d.id === selectedScope) ?? dogs[0] ?? null);

  const q = query.trim().toLowerCase();
  const filteredDogs = q
    ? dogs.filter(
        (d) => d.name.toLowerCase().includes(q) || d.breed.toLowerCase().includes(q),
      )
    : dogs;

  const isAll = allowAllDogs && selectedScope === ALL_DOGS_SCOPE;
  const ageLabel =
    showAge && activeDog
      ? formatDogAgeLabel(activeDog.dateOfBirthIso, activeDog.ageYearsOverride)
      : "";

  return (
    <>
      <Card
        padding="sm"
        className="flex flex-wrap items-center justify-between gap-3 border-[var(--border-hairline)] bg-[var(--bg-section)]"
      >
        <div className="flex min-w-0 items-center gap-3">
          {isAll ? (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]">
              <UlvenikIcon action="nav.dogs" size={22} />
            </div>
          ) : (
            <DogPhoto
              mediaId={activeDog?.coverMediaId ?? activeDog?.thumbnailMediaId}
              alt={activeDog?.name ?? "Dog"}
              className="h-12 w-12 shrink-0 rounded-[12px]"
              iconSize={22}
            />
          )}
          <div className="min-w-0">
            <p className="truncate font-barlow text-[20px] font-bold uppercase tracking-[0.03em] text-[var(--text-primary)]">
              {isAll ? "All Dogs" : activeDog?.name ?? "No Dog Selected"}
            </p>
            <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
              {isAll
                ? `${dogs.length} active dog${dogs.length === 1 ? "" : "s"}`
                : [activeDog?.breed || "Mixed", ageLabel].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>

        {(dogs.length > 1 || allowAllDogs) && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setPickerOpen(true)}
            className="min-h-[40px] shrink-0 px-3.5 text-[13px]"
          >
            Switch Dog
          </Button>
        )}
      </Card>

      <ResponsiveModalOrSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Select Scope"
      >
        <div className="space-y-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter dogs..."
            className="min-h-[42px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />

          <div className="max-h-[320px] space-y-2 overflow-y-auto">
            {allowAllDogs ? (
              <button
                type="button"
                onClick={() => {
                  onSelectScope(ALL_DOGS_SCOPE);
                  setPickerOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-[12px] border px-3.5 py-2.5 text-left transition-colors ${
                  isAll
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                    : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-moss)]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                    <UlvenikIcon action="nav.dogs" size={18} />
                  </div>
                  <div>
                    <p className="font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                      All Dogs
                    </p>
                    <p className="font-inter text-[12px] text-[var(--text-muted)]">
                      Show combined records across all dogs
                    </p>
                  </div>
                </div>
                {isAll ? (
                  <UlvenikIcon
                    action="action.completed"
                    size={18}
                    className="text-[var(--accent-mint)]"
                  />
                ) : null}
              </button>
            ) : null}

            {filteredDogs.map((d) => {
              const selected = !isAll && activeDog?.id === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    onSelectScope(d.id);
                    setPickerOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-[12px] border px-3.5 py-2.5 text-left transition-colors ${
                    selected
                      ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-moss)]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <DogPhoto
                      mediaId={d.thumbnailMediaId}
                      alt={d.name}
                      className="h-10 w-10 shrink-0 rounded-[10px]"
                      iconSize={18}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                        {d.name}
                      </p>
                      <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                        {d.breed || "Mixed"}
                      </p>
                    </div>
                  </div>
                  {selected ? (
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
        </div>
      </ResponsiveModalOrSheet>
    </>
  );
}

export function AddRecordChooserModal({
  open,
  onClose,
  dogId,
  selectedDateYmd,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly dogId: string | null;
  readonly selectedDateYmd?: string | null;
}) {
  const accountCtx = useActiveAccountContext();
  const sportEnabled = hasSportPack(accountCtx.entitlements);
  const dateQ = selectedDateYmd ? `&date=${encodeURIComponent(selectedDateYmd)}` : "";

  if (!dogId) {
    return (
      <ResponsiveModalOrSheet open={open} onClose={onClose} title="Add Record">
        <div className="space-y-3">
          <p className="font-inter text-[14px] text-[var(--text-secondary)]">
            Add your first dog before creating training, conditioning, health, or milestone records.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Link href="/dogs/new" onClick={onClose}>
              <Button>Add Dog</Button>
            </Link>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    );
  }

  const options = [
    {
      label: "Training Session",
      description: "Log skills, exercises, duration, and notes.",
      href: `/sessions/new?category=training&dogId=${encodeURIComponent(dogId)}${dateQ}`,
      icon: "nav.training" as const,
    },
    {
      label: "S&C Session",
      description: "Record conditioning, fitness activities, and load metrics.",
      href: `/sessions/new?category=sc&dogId=${encodeURIComponent(dogId)}${dateQ}`,
      icon: "module.sc" as const,
    },
    {
      label: "Health Record",
      description: "Weight, BCS, vaccinations, medications, vet visits, and more.",
      href: `/dogs/${encodeURIComponent(dogId)}/health/records/new?category=weight${dateQ}`,
      icon: "module.health" as const,
    },
    {
      label: "Manual Milestone",
      description: "Mark a meaningful personal milestone on your dog's Timeline.",
      href: `/timeline/milestones/new?dogId=${encodeURIComponent(dogId)}${dateQ}`,
      icon: "module.journey" as const,
    },
    ...(sportEnabled
      ? [
          {
            label: "Competition",
            description: "Record a trial, event entry, or competition plan.",
            href: `/goals/new?dogId=${encodeURIComponent(dogId)}&category=competition`,
            icon: "module.goals" as const,
          },
        ]
      : []),
  ];

  return (
    <ResponsiveModalOrSheet open={open} onClose={onClose} title="Add Record">
      <div className="space-y-2.5">
        {options.map((opt) => (
          <Link
            key={opt.label}
            href={opt.href as Route}
            onClick={onClose}
            className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 transition-colors hover:border-[var(--accent-moss)]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-elevated)] text-[var(--accent-mint)]">
                <UlvenikIcon action={opt.icon} size={18} />
              </div>
              <div className="min-w-0">
                <p className="font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                  {opt.label}
                </p>
                <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                  {opt.description}
                </p>
              </div>
            </div>
            <UlvenikIcon
              action="action.details"
              size={16}
              className="shrink-0 text-[var(--text-muted)]"
            />
          </Link>
        ))}
      </div>
    </ResponsiveModalOrSheet>
  );
}

export function ExportLifecyclePanel({
  status,
  preparingMessage,
  result,
  errorMessage,
  onCancelPreparing,
  onRetry,
  onSaveFile,
  onShareFile,
  onOpenFile,
  shareNote,
}: {
  readonly status: "idle" | "preparing" | "ready" | "error";
  readonly preparingMessage: string;
  readonly result: GeneratedExportResult | null;
  readonly errorMessage: string | null;
  readonly onCancelPreparing?: () => void;
  readonly onRetry: () => void;
  readonly onSaveFile: () => void;
  readonly onShareFile: () => void;
  readonly onOpenFile: () => void;
  readonly shareNote?: string | null;
}) {
  if (status === "idle") return null;

  if (status === "preparing") {
    return (
      <Card animate className="space-y-3 border-[var(--accent-moss)] bg-[var(--bg-section)]">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-mint)] border-t-transparent" />
          <div>
            <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em] text-[var(--text-primary)]">
              Preparing Your Export
            </p>
            <p className="font-inter text-[13px] text-[var(--text-secondary)]">
              {preparingMessage}
            </p>
          </div>
        </div>
        {onCancelPreparing ? (
          <div className="flex justify-end">
            <Button variant="secondary" onClick={onCancelPreparing}>
              Cancel Export
            </Button>
          </div>
        ) : null}
      </Card>
    );
  }

  if (status === "error") {
    return (
      <Card className="ulv-reveal-down space-y-3 border-[#B45353]/50 bg-[#B45353]/10">
        <div>
          <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em] text-[var(--text-primary)]">
            Couldn&apos;t Create Export
          </p>
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            {errorMessage ||
              "Please try again. Your selected events and export settings have been kept."}
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="primary" onClick={onRetry}>
            Try Again
          </Button>
        </div>
      </Card>
    );
  }

  if (!result) return null;

  return (
    <Card className="ulv-scale-confirm space-y-4 border-[var(--accent-mint)]/50 bg-[var(--bg-section)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em] text-[var(--accent-mint)]">
            Export Ready
          </p>
          <p className="mt-1 break-all font-inter text-[14px] font-semibold text-[var(--text-primary)]">
            {result.filename}
          </p>
          <p className="font-inter text-[12px] text-[var(--text-muted)]">
            {result.format.toUpperCase()} · {formatFileSizeLabel(result.byteSize)}
          </p>
        </div>
        <UlvenikIcon
          action="action.completed"
          size={22}
          className="shrink-0 text-[var(--accent-mint)]"
        />
      </div>

      {shareNote ? (
        <p className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-inter text-[12px] text-[var(--text-secondary)]">
          {shareNote}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2.5">
        <Button type="button" onClick={onOpenFile}>
          Open File
        </Button>
        <Button type="button" variant="secondary" onClick={onSaveFile}>
          Save File
        </Button>
        <Button type="button" variant="secondary" onClick={onShareFile}>
          Share File
        </Button>
      </div>
    </Card>
  );
}
