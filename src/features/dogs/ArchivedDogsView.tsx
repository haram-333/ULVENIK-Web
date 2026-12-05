"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { formatDogAgeLabel } from "@/core/domain/datetime";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { archiveDog } from "@/core/repositories/dogs-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { DogPhoto } from "./DogPhoto";

export function ArchivedDogsView() {
  const accountCtx = useActiveAccountContext();
  const archivedDogs = useLiveQuery(async () => {
    const db = getUlvenikDb();
    return db.dogs.filter((d) => !d.isDeleted && d.isArchived).toArray();
  }, []);

  const list = archivedDogs ?? [];

  return (
    <Container preset="workspace" className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/dogs"
          aria-label="Back to Dogs"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>
        <h1 className="font-barlow text-[30px] font-extrabold uppercase leading-none">
          Archived &amp; Remembered Dogs
        </h1>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon="dogs"
          title="No Archived Dogs"
          description="Archived and remembered dog profiles retain their full training, health, and timeline records."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {list.map((dog) => (
            <Card key={dog.id} padding="sm" className="flex items-center justify-between gap-3">
              <Link
                href={`/dogs/${dog.id}` as Route}
                className="flex min-w-0 flex-1 items-center gap-3"
              >
                <DogPhoto
                  mediaId={dog.thumbnailMediaId}
                  alt={dog.name}
                  className="h-12 w-12 shrink-0 rounded-[10px]"
                  iconSize={18}
                />
                <div className="min-w-0">
                  <p className="truncate font-inter text-[15px] font-semibold">
                    {dog.name}
                    {dog.isMemorial ? " • Remembered" : ""}
                  </p>
                  <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                    {dog.breed || "Mixed"} ·{" "}
                    {formatDogAgeLabel(dog.dateOfBirthIso, dog.ageYearsOverride)}
                  </p>
                </div>
              </Link>
              <Button
                variant="secondary"
                className="min-h-[36px] shrink-0 px-3 text-[12px]"
                onClick={() =>
                  archiveDog(
                    {
                      ownerUserId: accountCtx.ownerUserId,
                      deviceId: accountCtx.deviceId,
                    },
                    dog.id,
                    false,
                  )
                }
              >
                Restore
              </Button>
            </Card>
          ))}
        </div>
      )}
    </Container>
  );
}
