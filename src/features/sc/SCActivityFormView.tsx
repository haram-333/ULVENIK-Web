"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type {
  DistanceUnit,
  SCActivityRecord,
  SCMetricKind,
  SCMetricSpec,
  WeightUnit,
} from "@/core/db/schema";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { upsertSCActivity } from "@/core/repositories/sc-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

const AVAILABLE_SC_METRICS: ReadonlyArray<{
  readonly kind: SCMetricKind;
  readonly label: string;
}> = [
  { kind: "repetitions", label: "Repetitions" },
  { kind: "sets", label: "Sets" },
  { kind: "duration_seconds", label: "Duration" },
  { kind: "distance", label: "Distance" },
  { kind: "resistance_weight", label: "Resistance / Weight" },
];

export function SCActivityFormView({
  dogId,
  existingActivity,
}: {
  dogId: string;
  existingActivity?: SCActivityRecord | null;
}) {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();

  const [name, setName] = useState(existingActivity?.name ?? "");
  const [description, setDescription] = useState(
    existingActivity?.description ?? "",
  );
  const [selectedMetrics, setSelectedMetrics] = useState<SCMetricKind[]>(() =>
    existingActivity
      ? existingActivity.enabledMetrics.map((m) => m.kind)
      : [],
  );
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>(() => {
    const d = existingActivity?.enabledMetrics.find(
      (m) => m.kind === "distance",
    );
    return d?.unit === "km" || d?.unit === "mi" || d?.unit === "m"
      ? d.unit
      : "m";
  });
  const [weightUnit, setWeightUnit] = useState<WeightUnit>(() => {
    const w = existingActivity?.enabledMetrics.find(
      (m) => m.kind === "resistance_weight",
    );
    return w?.unit === "lb" || w?.unit === "kg" ? w.unit : "kg";
  });

  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleMetric = (kind: SCMetricKind) => {
    setSelectedMetrics((prev) =>
      prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind],
    );
    setDirty(true);
  };

  const handleBack = () => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    router.push(
      (existingActivity
        ? `/dogs/${dogId}/sc/activities/${existingActivity.id}`
        : `/dogs/${dogId}/sc/activities`) as Route,
    );
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter an activity name.");
      return;
    }
    if (saving) return;

    setSaving(true);
    setError(null);
    try {
      const specs: SCMetricSpec[] = selectedMetrics.map((kind) => ({
        kind,
        unit:
          kind === "distance"
            ? distanceUnit
            : kind === "resistance_weight"
              ? weightUnit
              : undefined,
      }));

      const saved = await upsertSCActivity(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        {
          id: existingActivity?.id,
          dogId,
          name,
          description,
          enabledMetrics: specs,
        },
      );

      router.replace(
        (existingActivity
          ? `/dogs/${dogId}/sc/activities/${saved.id}`
          : `/dogs/${dogId}/sc/activities`) as Route,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save activity.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container preset="settings" className="space-y-6 pb-10">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Back"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </button>

        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[32px]">
          {existingActivity ? "Edit Activity" : "Add Activity"}
        </h1>
        <span className="w-10" aria-hidden="true" />
      </div>

      <Card padding="lg">
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="sc-act-name"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Activity Name
            </label>
            <input
              id="sc-act-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
                if (error) setError(null);
              }}
              placeholder="Enter activity name"
              className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
            {error ? (
              <p className="font-inter text-[12px] text-[var(--danger-text)]">
                {error}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sc-act-desc"
              className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Description (Optional)
            </label>
            <textarea
              id="sc-act-desc"
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setDirty(true);
              }}
              placeholder="Describe how this activity is performed..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] md:text-[14px]"
            />
          </div>

          <div className="space-y-2.5">
            <p className="font-inter text-[13px] font-medium text-[var(--text-secondary)]">
              Measurements (Optional)
            </p>
            <div className="space-y-2">
              {AVAILABLE_SC_METRICS.map((opt) => {
                const checked = selectedMetrics.includes(opt.kind);
                return (
                  <div
                    key={opt.kind}
                    className={`rounded-[12px] border px-4 py-3 ${
                      checked
                        ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/12"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <label className="flex cursor-pointer items-center justify-between gap-3 font-inter text-[14px] font-medium">
                      <span>{opt.label}</span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMetric(opt.kind)}
                        className="h-4 w-4 rounded accent-[var(--accent-primary)]"
                      />
                    </label>

                    {checked && opt.kind === "distance" ? (
                      <div className="mt-2.5 flex items-center gap-2">
                        <span className="font-inter text-[12px] text-[var(--text-muted)]">
                          Unit:
                        </span>
                        {(["m", "km", "mi"] as const).map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() => {
                              setDistanceUnit(u);
                              setDirty(true);
                            }}
                            className={`rounded-[8px] border px-3 py-1 font-inter text-[12px] ${
                              distanceUnit === u
                                ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                                : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
                            }`}
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {checked && opt.kind === "resistance_weight" ? (
                      <div className="mt-2.5 flex items-center gap-2">
                        <span className="font-inter text-[12px] text-[var(--text-muted)]">
                          Unit:
                        </span>
                        {(["kg", "lb"] as const).map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() => {
                              setWeightUnit(u);
                              setDirty(true);
                            }}
                            className={`rounded-[8px] border px-3 py-1 font-inter text-[12px] ${
                              weightUnit === u
                                ? "border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                                : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
                            }`}
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            actionIcon="action.save"
            fullWidth
            disabled={saving}
          >
            {saving
              ? "Saving…"
              : existingActivity
                ? "Save Changes"
                : "Save Activity"}
          </Button>
        </form>
      </Card>

      <ResponsiveModalOrSheet
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title="Unsaved Changes"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            You have unsaved edits to this activity.
          </p>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDiscardOpen(false)}>
              Keep Editing
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                router.push(
                  (existingActivity
                    ? `/dogs/${dogId}/sc/activities/${existingActivity.id}`
                    : `/dogs/${dogId}/sc/activities`) as Route,
                )
              }
            >
              Discard Changes
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
