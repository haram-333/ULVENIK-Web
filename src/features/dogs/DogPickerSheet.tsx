"use client";

import Link from "next/link";
import { useState } from "react";
import type { DogRecord } from "@/core/db/schema";
import { formatDogAgeLabel } from "@/core/domain/datetime";
import { hasTrainerPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "./DogPhoto";

/**
 * Approved `Select Dog` refined bottom sheet / dialog (`Training Tab v58 p.3` &
 * `Bottom Nav Training v22 pp.2,9`). Uses square rounded thumbnails, separates
 * My Dogs / Client Dogs cleanly when Trainer Pack is active, and supports live search.
 */
export function DogPickerSheet({
  open,
  onClose,
  dogs,
  selectedDogId,
  onSelectDog,
  title = "Select Dog",
}: {
  open: boolean;
  onClose: () => void;
  dogs: readonly DogRecord[];
  selectedDogId?: string | null;
  onSelectDog: (dog: DogRecord) => void;
  title?: string;
}) {
  const accountCtx = useActiveAccountContext();
  const trainerActive = hasTrainerPack(accountCtx.entitlements);
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const activeDogs = dogs.filter((d) => !d.isDeleted && !d.isArchived);
  const matched = q
    ? activeDogs.filter(
        (d) =>
          d.name.toLowerCase().includes(q) || d.breed.toLowerCase().includes(q),
      )
    : activeDogs;

  const myDogs = matched.filter((d) => d.ownershipGroup !== "client_dogs");
  const clientDogs = trainerActive
    ? matched.filter((d) => d.ownershipGroup === "client_dogs")
    : [];

  const renderDogRow = (dog: DogRecord) => {
    const selected = dog.id === selectedDogId;
    const ageStr = formatDogAgeLabel(dog.dateOfBirthIso, dog.ageYearsOverride);
    const groupLabel = dog.ownershipGroup === "client_dogs" ? "Client Dog" : "My Dog";
    const meta = [dog.breed || "Mixed", ageStr, trainerActive ? groupLabel : ""]
      .filter(Boolean)
      .join(" · ");

    return (
      <button
        key={dog.id}
        type="button"
        onClick={() => {
          onSelectDog(dog);
          onClose();
        }}
        className={`flex w-full items-center justify-between gap-3 rounded-[12px] border px-3.5 py-2.5 text-left transition-colors ${
          selected
            ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
            : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-moss)]"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <DogPhoto
            mediaId={dog.thumbnailMediaId}
            alt={dog.name}
            className="h-12 w-12 shrink-0 rounded-[10px]"
            iconSize={20}
          />
          <div className="min-w-0">
            <p className="truncate font-inter text-[15px] font-semibold text-[var(--text-primary)]">
              {dog.name}
            </p>
            <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
              {meta}
            </p>
          </div>
        </div>
        {selected ? (
          <UlvenikIcon
            action="action.completed"
            size={18}
            className="shrink-0 text-[var(--accent-mint)]"
          />
        ) : (
          <UlvenikIcon
            action="action.details"
            size={16}
            className="shrink-0 text-[var(--text-muted)]"
          />
        )}
      </button>
    );
  };

  return (
    <ResponsiveModalOrSheet open={open} onClose={onClose} title={title}>
      {activeDogs.length === 0 ? (
        <EmptyState
          icon="dogs"
          title="No Dogs Yet"
          description="Add a dog profile first so training sessions and activities stay linked."
          action={
            <Link
              href="/dogs/new"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent-primary)] px-5 font-inter text-[14px] font-medium text-[var(--text-on-accent)]"
            >
              <UlvenikIcon action="action.add" size={18} />
              <span>Add Dog</span>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="relative">
            <UlvenikIcon
              action="action.search"
              size={16}
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dogs..."
              aria-label="Search dogs"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pe-3.5 ps-10 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none md:text-[14px]"
            />
          </div>

          <div className="max-h-[55vh] space-y-4 overflow-y-auto pe-0.5">
            {matched.length === 0 ? (
              <p className="py-6 text-center font-inter text-[13px] text-[var(--text-muted)]">
                No matching dogs found.
              </p>
            ) : (
              <>
                {myDogs.length > 0 ? (
                  <div className="space-y-2">
                    {trainerActive ? (
                      <p className="font-barlow text-[13px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-mint)]">
                        My Dogs
                      </p>
                    ) : null}
                    <div className="space-y-2">{myDogs.map(renderDogRow)}</div>
                  </div>
                ) : null}

                {clientDogs.length > 0 ? (
                  <div className="space-y-2">
                    <p className="font-barlow text-[13px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-mint)]">
                      Client Dogs
                    </p>
                    <div className="space-y-2">{clientDogs.map(renderDogRow)}</div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      )}
    </ResponsiveModalOrSheet>
  );
}
