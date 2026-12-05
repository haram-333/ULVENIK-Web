"use client";

import { useState } from "react";
import type {
  GoalMilestoneItem,
  GoalRecord,
  SessionRating,
} from "@/core/db/schema";
import type { ActiveUserContext } from "@/core/repositories/account-repository";
import { updateGoalManualProgress } from "@/core/repositories/goals-repository";
import { Button } from "@/design-system/components/Button";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

export const APPROVED_SESSION_RATINGS: ReadonlyArray<{
  readonly value: SessionRating;
  readonly label: string;
  readonly description: string;
}> = [
  {
    value: "excellent",
    label: "Excellent",
    description: "Exceeded expectations",
  },
  {
    value: "good",
    label: "Good",
    description: "Met expectations",
  },
  {
    value: "mixed",
    label: "Mixed",
    description: "Some areas went well, others need improvement",
  },
  {
    value: "needs_work",
    label: "Needs Work",
    description: "Below expectations",
  },
];

export function formatSessionRatingLabel(rating: SessionRating): string {
  return (
    APPROVED_SESSION_RATINGS.find((r) => r.value === rating)?.label ?? rating
  );
}

/**
 * Approved 4-Choice Session Rating Selector Sheet (Training Tab v58 v50 & v51).
 */
export function SessionRatingSheet({
  open,
  onClose,
  selected,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  selected: SessionRating | null | undefined;
  onSelect: (rating: SessionRating | null) => void;
}) {
  return (
    <ResponsiveModalOrSheet open={open} onClose={onClose} title="Session Rating">
      <div className="space-y-2.5">
        {APPROVED_SESSION_RATINGS.map((opt) => {
          const active = selected === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onSelect(opt.value);
                onClose();
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-left transition-colors ${
                active
                  ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-moss)]"
              }`}
            >
              <div>
                <p className="font-inter text-[14px] font-semibold text-[var(--text-primary)]">
                  {opt.label}
                </p>
                <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                  {opt.description}
                </p>
              </div>
              {active ? (
                <UlvenikIcon
                  action="action.completed"
                  size={18}
                  className="shrink-0 text-[var(--accent-mint)]"
                />
              ) : null}
            </button>
          );
        })}

        {selected ? (
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              onClose();
            }}
            className="flex min-h-[42px] w-full items-center justify-center rounded-[10px] border border-[var(--border-hairline)] font-inter text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Clear Rating
          </button>
        ) : null}
      </div>
    </ResponsiveModalOrSheet>
  );
}

/**
 * Approved Update Goal Progress Bottom Sheet (Training Tab v58 pp. 25 & 32):
 * Initialises from the SAVED goal percentage or milestone state; strictly manual control.
 */
export function UpdateGoalProgressSheet({
  open,
  onClose,
  goal,
  accountCtx,
}: {
  open: boolean;
  onClose: () => void;
  goal: GoalRecord | null;
  accountCtx: ActiveUserContext;
}) {
  const [percent, setPercent] = useState<number>(() => goal?.currentValue ?? 0);
  const [milestones, setMilestones] = useState<GoalMilestoneItem[]>(() =>
    goal?.milestones ? [...goal.milestones] : [],
  );
  const [saving, setSaving] = useState(false);

  if (!goal) return null;

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateGoalManualProgress(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        goal.id,
        goal.mode === "milestone" ? { milestones } : { currentValue: percent },
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModalOrSheet
      open={open}
      onClose={onClose}
      title="Update Goal Progress"
    >
      <div className="space-y-5">
        <p className="font-inter text-[13px] text-[var(--text-secondary)]">
          Update your dog&apos;s progress based on your own assessment.
        </p>

        {goal.mode === "milestone" ? (
          <div className="space-y-2.5">
            {milestones.length === 0 ? (
              <p className="font-inter text-[13px] text-[var(--text-muted)]">
                No milestones configured for this goal.
              </p>
            ) : (
              milestones.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    setMilestones((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, completed: !item.completed }
                          : item,
                      ),
                    )
                  }
                  className={`flex min-h-[46px] w-full items-center justify-between gap-3 rounded-[12px] border px-4 text-left ${
                    m.completed
                      ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  <span className="font-inter text-[14px]">{m.title}</span>
                  {m.completed ? (
                    <UlvenikIcon
                      action="action.completed"
                      size={18}
                      className="text-[var(--accent-mint)]"
                    />
                  ) : null}
                </button>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-inter text-[13px] font-medium text-[var(--text-secondary)]">
                Progress
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={100}
                  aria-label="Progress percentage"
                  value={percent}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (!Number.isNaN(n)) {
                      setPercent(Math.max(0, Math.min(100, Math.round(n))));
                    }
                  }}
                  className="h-10 w-20 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-right font-barlow text-[20px] font-bold text-[var(--text-primary)]"
                />
                <span className="font-inter text-[14px] text-[var(--text-secondary)]">
                  %
                </span>
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={100}
              value={percent}
              aria-label="Progress slider"
              onChange={(e) => setPercent(Number(e.target.value))}
              className="w-full accent-[var(--accent-primary)]"
            />
          </div>
        )}

        <Button
          variant="primary"
          actionIcon="action.save"
          fullWidth
          disabled={saving}
          onClick={handleSave}
        >
          {saving ? "Saving…" : "Save Progress"}
        </Button>
      </div>
    </ResponsiveModalOrSheet>
  );
}
