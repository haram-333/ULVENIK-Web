"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import type { DogRecord, DogSex } from "@/core/db/schema";
import {
  allowedDogOwnershipGroups,
  type DogOwnershipGroup,
} from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  archiveDog,
  createOrUpdateDog,
  softDeleteDog,
} from "@/core/repositories/dogs-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "./DogPhoto";
import { ImageCropperModal } from "./ImageCropperModal";

export interface DogFormViewProps {
  existingDog?: DogRecord | null;
}

export function DogFormView({ existingDog }: DogFormViewProps) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const canAssignClient = allowedDogOwnershipGroups(
    accountCtx.entitlements,
  ).includes("client_dogs");

  const [name, setName] = useState(existingDog?.name ?? "");
  const [breed, setBreed] = useState(existingDog?.breed ?? "");
  const [sex, setSex] = useState<DogSex>(existingDog?.sex ?? "male");
  const [ownershipGroup, setOwnershipGroup] = useState<DogOwnershipGroup>(
    existingDog?.ownershipGroup ?? "my_dogs",
  );
  const [ageMode, setAgeMode] = useState<"dob" | "years">(
    existingDog?.ageYearsOverride !== null &&
      existingDog?.ageYearsOverride !== undefined
      ? "years"
      : "dob",
  );
  const [dateOfBirthIso, setDateOfBirthIso] = useState(
    existingDog?.dateOfBirthIso?.slice(0, 10) ?? "",
  );
  const [ageYearsInput, setAgeYearsInput] = useState(
    existingDog?.ageYearsOverride !== null &&
      existingDog?.ageYearsOverride !== undefined
      ? String(existingDog.ageYearsOverride)
      : "",
  );
  const [isMemorial, setIsMemorial] = useState(
    Boolean(existingDog?.isMemorial),
  );

  // Separate independent crops (Square thumbnail + Wide cover)
  const [thumbBlob, setThumbBlob] = useState<Blob | null>(null);
  const [coverBlob, setCoverBlob] = useState<Blob | null>(null);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [cropTarget, setCropTarget] = useState<"square" | "wide">("square");

  const [dirty, setDirty] = useState(false);
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!existingDog || dirty) return;
    setName(existingDog.name ?? "");
    setBreed(existingDog.breed ?? "");
    setSex(existingDog.sex ?? "male");
    setOwnershipGroup(existingDog.ownershipGroup ?? "my_dogs");
    const hasYears =
      existingDog.ageYearsOverride !== null &&
      existingDog.ageYearsOverride !== undefined;
    setAgeMode(hasYears ? "years" : "dob");
    setDateOfBirthIso(existingDog.dateOfBirthIso?.slice(0, 10) ?? "");
    setAgeYearsInput(hasYears ? String(existingDog.ageYearsOverride) : "");
    setIsMemorial(Boolean(existingDog.isMemorial));
  }, [existingDog, dirty]);

  const handleBack = () => {
    if (dirty) {
      setDiscardDialogOpen(true);
      return;
    }
    router.push((existingDog ? `/dogs/${existingDog.id}` : "/dogs") as Route);
  };

  const handleFilePick = (
    e: ChangeEvent<HTMLInputElement>,
    mode: "square" | "wide",
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setCropTarget(mode);
    setCropSourceUrl(url);
    e.target.value = "";
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim() || saving) {
      setError("Please enter your dog's name.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const ctx = {
        ownerUserId: accountCtx.ownerUserId,
        deviceId: accountCtx.deviceId,
      };
      const parsedAge =
        ageMode === "years" && ageYearsInput.trim() !== ""
          ? Math.max(0, Number(ageYearsInput))
          : null;

      const saved = await createOrUpdateDog(ctx, {
        id: existingDog?.id,
        name,
        breed,
        sex,
        ownershipGroup: canAssignClient ? ownershipGroup : "my_dogs",
        dateOfBirthIso: ageMode === "dob" && dateOfBirthIso ? dateOfBirthIso : null,
        ageYearsOverride: parsedAge,
        isMemorial,
        thumbnailBlob: thumbBlob,
        coverBlob,
      });

      router.push(`/dogs/${saved.id}` as Route);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save dog profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container preset="settings" className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Back"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </button>
        <h1 className="font-barlow text-[30px] font-extrabold uppercase leading-none">
          {existingDog ? "Edit Dog Profile" : "Add Dog"}
        </h1>
      </div>

      <Card padding="lg">
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Independent Square & Wide Photo Uploads */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
              <p className="font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                Square Profile Photo
              </p>
              <div className="flex items-center gap-3">
                {thumbBlob ? (
                  <span className="inline-flex h-14 w-14 items-center justify-center rounded-[12px] bg-[var(--accent-primary)]/20 font-inter text-[11px] font-medium text-[var(--accent-mint)]">
                    Cropped
                  </span>
                ) : (
                  <DogPhoto
                    mediaId={existingDog?.thumbnailMediaId}
                    alt="Dog thumbnail"
                    className="h-14 w-14 rounded-[12px]"
                    iconSize={20}
                  />
                )}
                <label className="inline-flex min-h-[38px] cursor-pointer items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-moss)]">
                  <span>Upload &amp; Crop</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFilePick(e, "square")}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
              <p className="font-inter text-[12px] font-medium text-[var(--text-secondary)]">
                Wide Cover Photo (Optional)
              </p>
              <div className="flex items-center gap-3">
                {coverBlob ? (
                  <span className="inline-flex h-14 w-20 items-center justify-center rounded-[12px] bg-[var(--accent-primary)]/20 font-inter text-[11px] font-medium text-[var(--accent-mint)]">
                    Cropped
                  </span>
                ) : (
                  <DogPhoto
                    mediaId={existingDog?.coverMediaId}
                    alt="Dog cover"
                    shape="wide"
                    className="h-14 w-20 rounded-[12px]"
                    iconSize={20}
                  />
                )}
                <label className="inline-flex min-h-[38px] cursor-pointer items-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-moss)]">
                  <span>Upload &amp; Crop</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFilePick(e, "wide")}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="dog-name"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Dog Name
              </label>
              <input
                id="dog-name"
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
                placeholder="Enter dog's name"
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="dog-breed"
                className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Breed
              </label>
              <input
                id="dog-breed"
                type="text"
                value={breed}
                onChange={(e) => {
                  setBreed(e.target.value);
                  setDirty(true);
                }}
                placeholder="e.g. Belgian Malinois"
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
              />
            </div>
          </div>

          {/* Sex & Ownership Group */}
          <div className="space-y-1.5">
            <span className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Sex
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: "male", label: "Male" },
                  { value: "female", label: "Female" },
                  { value: "unknown", label: "Not Set" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setSex(opt.value);
                    setDirty(true);
                  }}
                  className={`min-h-[42px] rounded-[10px] border font-inter text-[13px] font-medium ${
                    sex === opt.value
                      ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {canAssignClient ? (
            <div className="space-y-1.5">
              <span className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]">
                Profile Category
              </span>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: "my_dogs" as const, label: "My Dogs" },
                  { value: "client_dogs" as const, label: "Client Dogs" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setOwnershipGroup(opt.value);
                      setDirty(true);
                    }}
                    className={`min-h-[42px] rounded-[10px] border font-inter text-[13px] font-medium ${
                      ownershipGroup === opt.value
                        ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Age: Date of Birth OR Manual Age in Years */}
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="font-inter text-[13px] font-medium text-[var(--text-secondary)]">
                Age / Date of Birth
              </span>
              <div className="inline-flex rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5 text-[12px]">
                <button
                  type="button"
                  onClick={() => setAgeMode("dob")}
                  className={`rounded-[6px] px-2.5 py-1 ${
                    ageMode === "dob"
                      ? "bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Date of Birth
                </button>
                <button
                  type="button"
                  onClick={() => setAgeMode("years")}
                  className={`rounded-[6px] px-2.5 py-1 ${
                    ageMode === "years"
                      ? "bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Age (Years)
                </button>
              </div>
            </div>

            {ageMode === "dob" ? (
              <input
                type="date"
                value={dateOfBirthIso}
                onChange={(e) => {
                  setDateOfBirthIso(e.target.value);
                  setDirty(true);
                }}
                aria-label="Date of Birth"
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
              />
            ) : (
              <input
                type="number"
                min={0}
                max={30}
                value={ageYearsInput}
                onChange={(e) => {
                  setAgeYearsInput(e.target.value);
                  setDirty(true);
                }}
                placeholder="Age in years (e.g. 2)"
                aria-label="Age in years"
                className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] md:text-[14px]"
              />
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-3 font-inter text-[13px] text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={isMemorial}
              onChange={(e) => {
                setIsMemorial(e.target.checked);
                setDirty(true);
              }}
              className="h-4 w-4 rounded accent-[var(--accent-primary)]"
            />
            <span>Mark as Remembered Dog (Memorial Record)</span>
          </label>

          {error ? (
            <p className="font-inter text-[12px] text-[var(--danger-text)]">
              {error}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={handleBack} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              actionIcon="action.save"
              disabled={saving || !name.trim()}
            >
              {saving ? "Saving…" : existingDog ? "Save Changes" : "Save Dog"}
            </Button>
          </div>
        </form>
      </Card>

      {existingDog ? (
        <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="secondary"
            onClick={async () => {
              await archiveDog(
                {
                  ownerUserId: accountCtx.ownerUserId,
                  deviceId: accountCtx.deviceId,
                },
                existingDog.id,
                !existingDog.isArchived,
              );
              router.push("/dogs");
            }}
          >
            {existingDog.isArchived ? "Restore Dog" : "Archive Dog"}
          </Button>
          <Button variant="danger" onClick={() => setDeleteDialogOpen(true)}>
            Delete Dog
          </Button>
        </Card>
      ) : null}

      {cropSourceUrl ? (
        <ImageCropperModal
          open
          onClose={() => {
            URL.revokeObjectURL(cropSourceUrl);
            setCropSourceUrl(null);
          }}
          imageSrc={cropSourceUrl}
          aspectMode={cropTarget}
          onSaveCrop={(blob) => {
            if (cropTarget === "square") {
              setThumbBlob(blob);
            } else {
              setCoverBlob(blob);
            }
            setDirty(true);
          }}
        />
      ) : null}

      <ResponsiveModalOrSheet
        open={discardDialogOpen}
        onClose={() => setDiscardDialogOpen(false)}
        title="Unsaved Changes"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            You have unsaved changes to this dog profile.
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDiscardDialogOpen(false)}>
              Keep Editing
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                router.push((existingDog ? `/dogs/${existingDog.id}` : "/dogs") as Route)
              }
            >
              Discard Changes
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>

      <ResponsiveModalOrSheet
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title="Delete Dog"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Deleting {existingDog?.name} removes this profile from your active directory. Consider Archiving instead if you want to preserve historical access.
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (!existingDog) return;
                await softDeleteDog(
                  {
                    ownerUserId: accountCtx.ownerUserId,
                    deviceId: accountCtx.deviceId,
                  },
                  existingDog.id,
                );
                router.push("/dogs");
              }}
            >
              Confirm Delete
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
