"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import type {
  DogRecord,
  GoalRecord,
  HealthRecord,
  HealthReminderRecord,
  HomeWidgetRecord,
  HomeWidgetSize,
  HomeWidgetType,
  MediaItemRecord,
  SessionRecord,
} from "@/core/db/schema";
import { sortByOriginalDate } from "@/core/domain/counting";
import { formatDurationCompact, formatRegionalDate } from "@/core/domain/datetime";
import { formatWeightDisplay } from "@/core/domain/units";
import type { ActiveUserContext } from "@/core/repositories/account-repository";
import { saveHomeWidgetLayout } from "@/core/repositories/home-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import type { UlvenikIconName } from "@/design-system/icons/types";
import { DogPhoto } from "@/features/dogs/DogPhoto";

interface WidgetCatalogMeta {
  readonly type: HomeWidgetType;
  readonly label: string;
  readonly description: string;
  readonly icon: UlvenikIconName;
  readonly supportsSize?: boolean;
}

/**
 * Exact 7 optional Home Widget panels retained in Timeline_Frontend_Review.pdf (p. 18).
 */
export const RETAINED_HOME_WIDGETS: readonly WidgetCatalogMeta[] = [
  {
    type: "recent_records",
    label: "Recent Records",
    description: "Show 1 (Small), up to 3 (Medium), or up to 5 (Large) latest records.",
    icon: "history",
    supportsSize: true,
  },
  {
    type: "todays_records",
    label: "Today's Records",
    description: "Live view of items recorded on today's date.",
    icon: "calendar",
  },
  {
    type: "upcoming_health_reminders",
    label: "Upcoming Health Reminders",
    description: "Next scheduled health and care reminders.",
    icon: "health",
  },
  {
    type: "latest_weight",
    label: "Latest Weight",
    description: "Most recent recorded weight per scoped dog.",
    icon: "strength_conditioning",
  },
  {
    type: "active_goals",
    label: "Active Goals",
    description: "Current open measurable and milestone goals.",
    icon: "goals",
  },
  {
    type: "recent_photos",
    label: "Recent Photos",
    description: "Latest uploaded photographs.",
    icon: "card_view",
  },
  {
    type: "recent_videos",
    label: "Recent Videos",
    description: "Latest uploaded training videos.",
    icon: "play",
  },
];

export function HomeWidgetsDisplay({
  widgets,
  dogs,
  sessions,
  healthRecords,
  reminders,
  goals,
  mediaItems,
  todayYmd,
  onOpenEditor,
}: {
  widgets: readonly HomeWidgetRecord[];
  dogs: readonly DogRecord[];
  sessions: readonly SessionRecord[];
  healthRecords: readonly HealthRecord[];
  reminders: readonly HealthReminderRecord[];
  goals: readonly GoalRecord[];
  mediaItems: readonly MediaItemRecord[];
  todayYmd: string;
  onOpenEditor: () => void;
}) {
  const dogName = (id: string) =>
    dogs.find((d) => d.id === id)?.name ?? "Unknown Dog";

  if (widgets.length === 0) {
    return (
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Home Widgets
          </h2>
          <Button variant="ghost" onClick={onOpenEditor} className="min-h-[38px] px-3">
            Choose Widgets
          </Button>
        </div>
        <EmptyState
          icon="card_view"
          title="No Home Widgets Added"
          description="Choose optional widgets to personalise your Home page."
          action={
            <Button variant="secondary" onClick={onOpenEditor}>
              Choose Widgets
            </Button>
          }
        />
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
          Home Widgets
        </h2>
        <Button variant="ghost" onClick={onOpenEditor} className="min-h-[38px] px-3">
          Edit Home Layout
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {widgets.map((widget) => {
          const meta = RETAINED_HOME_WIDGETS.find((w) => w.type === widget.widgetType);
          const isAllDogs = widget.scopedDogId === "all_dogs";
          const dogExists = isAllDogs || dogs.some((d) => d.id === widget.scopedDogId);
          const limit = widget.size === "small" ? 1 : widget.size === "large" ? 5 : 3;

          if (!dogExists) {
            return (
              <Card key={widget.id}>
                <p className="font-barlow text-[17px] font-bold uppercase">
                  {meta?.label ?? widget.widgetType}
                </p>
                <p className="mt-2 font-inter text-[13px] text-[var(--text-muted)]">
                  Choose a Dog
                </p>
              </Card>
            );
          }

          if (widget.widgetType === "recent_records") {
            const scoped = sortByOriginalDate(
              sessions.filter(
                (s) =>
                  !s.isDeleted &&
                  !s.isDraft &&
                  !s.isScheduled &&
                  (isAllDogs || s.dogId === widget.scopedDogId),
              ),
              "newest",
            ).slice(0, limit);

            return (
              <Card key={widget.id} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-barlow text-[18px] font-bold uppercase">
                    Recent Records
                  </h3>
                  <span className="font-inter text-[11px] text-[var(--text-muted)]">
                    {isAllDogs ? "All Dogs" : dogName(widget.scopedDogId)}
                  </span>
                </div>
                {scoped.length === 0 ? (
                  <p className="font-inter text-[13px] text-[var(--text-muted)]">
                    No Records Yet
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {scoped.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-inter text-[13px] font-medium text-[var(--text-primary)]">
                            {item.title}
                          </p>
                          <p className="font-inter text-[11px] text-[var(--text-muted)]">
                            {isAllDogs ? `${dogName(item.dogId)} · ` : ""}
                            {formatRegionalDate(item.originalDate, "DD/MM/YYYY", "UTC")}
                          </p>
                        </div>
                        <span className="shrink-0 font-inter text-[12px] text-[var(--text-secondary)]">
                          {formatDurationCompact(item.durationSeconds)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          }

          if (widget.widgetType === "todays_records") {
            const items = todayYmd
              ? sessions.filter(
                  (s) =>
                    !s.isDeleted &&
                    !s.isDraft &&
                    s.originalDate.slice(0, 10) === todayYmd &&
                    (isAllDogs || s.dogId === widget.scopedDogId),
                )
              : [];
            return (
              <Card key={widget.id} className="space-y-2">
                <h3 className="font-barlow text-[18px] font-bold uppercase">
                  Today&apos;s Records
                </h3>
                {items.length === 0 ? (
                  <p className="font-inter text-[13px] text-[var(--text-muted)]">
                    No records dated today
                  </p>
                ) : (
                  <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                    {items.length} record(s) recorded today
                  </p>
                )}
              </Card>
            );
          }

          if (widget.widgetType === "latest_weight") {
            const latest = sortByOriginalDate(
              healthRecords.filter(
                (h) =>
                  !h.isDeleted &&
                  h.category === "weight" &&
                  typeof h.numericValue === "number" &&
                  (isAllDogs || h.dogId === widget.scopedDogId),
              ),
              "newest",
            )[0];
            const weightHref = (
              latest
                ? `/dogs/${latest.dogId}/health/records?category=weight`
                : !isAllDogs && widget.scopedDogId
                  ? `/dogs/${widget.scopedDogId}/health/records?category=weight`
                  : dogs[0]
                    ? `/dogs/${dogs[0].id}/health/records?category=weight`
                    : APP_ROUTES.dogs
            ) as Route;

            return (
              <Link key={widget.id} href={weightHref} className="block">
                <Card interactive className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-barlow text-[18px] font-bold uppercase">
                      Latest Weight
                    </h3>
                    <span className="font-inter text-[11px] text-[var(--accent-mint)]">
                      View History →
                    </span>
                  </div>
                  {latest && typeof latest.numericValue === "number" ? (
                    <p className="font-barlow text-[24px] font-extrabold text-[var(--text-primary)]">
                      {formatWeightDisplay(
                        latest.numericValue,
                        (latest.unit as "kg" | "lb") || "kg",
                        "kg",
                      )}
                    </p>
                  ) : (
                    <p className="font-inter text-[13px] text-[var(--text-muted)]">
                      No weight records yet · Tap to record
                    </p>
                  )}
                </Card>
              </Link>
            );
          }

          if (widget.widgetType === "upcoming_health_reminders") {
            const count = reminders.filter(
              (r) =>
                !r.isDeleted &&
                r.actionStatus === "pending" &&
                (isAllDogs || r.dogId === widget.scopedDogId),
            ).length;
            const remDogId = !isAllDogs ? widget.scopedDogId : dogs[0]?.id;
            const remHref = (
              remDogId ? `/dogs/${remDogId}/health/reminders` : APP_ROUTES.dogs
            ) as Route;
            return (
              <Link key={widget.id} href={remHref} className="block">
                <Card interactive className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-barlow text-[18px] font-bold uppercase">
                      Upcoming Health Reminders
                    </h3>
                    <span className="font-inter text-[11px] text-[var(--accent-mint)]">
                      Open →
                    </span>
                  </div>
                  <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                    {count === 0 ? "No pending reminders" : `${count} pending reminder(s)`}
                  </p>
                </Card>
              </Link>
            );
          }

          if (widget.widgetType === "active_goals") {
            const count = goals.filter(
              (g) =>
                !g.isDeleted &&
                !g.isArchived &&
                !g.completedAtIso &&
                (isAllDogs || g.dogId === widget.scopedDogId),
            ).length;
            return (
              <Link key={widget.id} href={APP_ROUTES.goals as Route} className="block">
                <Card interactive className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-barlow text-[18px] font-bold uppercase">
                      Active Goals
                    </h3>
                    <span className="font-inter text-[11px] text-[var(--accent-mint)]">
                      View Goals →
                    </span>
                  </div>
                  <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                    {count === 0 ? "No active goals · Tap to add" : `${count} active goal(s)`}
                  </p>
                </Card>
              </Link>
            );
          }

          const targetKind = widget.widgetType === "recent_photos" ? "photo" : "video";
          const scopedMedia = mediaItems
            .filter(
              (m) =>
                !m.isDeleted &&
                m.kind === targetKind &&
                (isAllDogs || m.dogId === widget.scopedDogId),
            )
            .sort((a, b) => b.originalDate.localeCompare(a.originalDate));
          const mediaDogId =
            scopedMedia[0]?.dogId ?? (!isAllDogs ? widget.scopedDogId : dogs[0]?.id);
          const mediaLibraryHref = (
            mediaDogId ? `/dogs/${mediaDogId}?tab=media` : APP_ROUTES.dogs
          ) as Route;

          return (
            <Card key={widget.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-barlow text-[18px] font-bold uppercase">
                  {meta?.label ?? widget.widgetType}
                </h3>
                <Link
                  href={mediaLibraryHref}
                  className="font-inter text-[11px] text-[var(--accent-mint)] hover:underline"
                >
                  Open Media →
                </Link>
              </div>
              {scopedMedia.length === 0 ? (
                <Link
                  href={mediaLibraryHref}
                  className="block font-inter text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  No {targetKind}s yet · Tap to upload
                </Link>
              ) : targetKind === "photo" ? (
                <div className="grid grid-cols-3 gap-2">
                  {scopedMedia.slice(0, 3).map((item) => (
                    <Link
                      key={item.id}
                      href={`/dogs/${item.dogId}/media/${item.id}` as Route}
                      className="block overflow-hidden rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-mint)]"
                    >
                      <DogPhoto
                        mediaId={item.id}
                        alt={item.title || item.fileName}
                        className="aspect-square w-full"
                        iconSize={20}
                      />
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {scopedMedia.slice(0, 3).map((item) => (
                    <Link
                      key={item.id}
                      href={`/dogs/${item.dogId}/media/${item.id}` as Route}
                      className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 text-center hover:border-[var(--accent-mint)]"
                    >
                      <UlvenikIcon
                        action="action.play"
                        size={20}
                        className="text-[var(--accent-mint)]"
                      />
                      <span className="line-clamp-1 w-full font-inter text-[10px] text-[var(--text-secondary)]">
                        {item.title || item.fileName}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}

interface DraftWidgetItem {
  id?: string;
  widgetType: HomeWidgetType;
  size: HomeWidgetSize;
  scopedDogId: string;
}

export function HomeWidgetsEditorModal({
  open,
  onClose,
  savedWidgets,
  dogs,
  accountCtx,
}: {
  open: boolean;
  onClose: () => void;
  savedWidgets: readonly HomeWidgetRecord[];
  dogs: readonly DogRecord[];
  accountCtx: ActiveUserContext;
}) {
  const [draft, setDraft] = useState<DraftWidgetItem[]>(() =>
    savedWidgets.map((w) => ({
      id: w.id,
      widgetType: w.widgetType,
      size: w.size,
      scopedDogId: w.scopedDogId,
    })),
  );
  const [saving, setSaving] = useState(false);

  const toggleWidget = (type: HomeWidgetType) => {
    setDraft((prev) => {
      if (prev.some((w) => w.widgetType === type)) {
        return prev.filter((w) => w.widgetType !== type);
      }
      return [
        ...prev,
        {
          widgetType: type,
          size: type === "recent_records" ? "medium" : "medium",
          scopedDogId: "all_dogs",
        },
      ];
    });
  };

  const moveItem = (idx: number, delta: -1 | 1) => {
    setDraft((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveHomeWidgetLayout(
        {
          ownerUserId: accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
        },
        draft,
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
      title="Home Widgets"
      maxWidthClass="md:max-w-[820px]"
    >
      <div className="space-y-6">
        <div className="space-y-2.5">
          <h3 className="font-barlow text-[16px] font-bold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
            Available Widgets
          </h3>
          <div className="space-y-2">
            {RETAINED_HOME_WIDGETS.map((meta) => {
              const added = draft.some((d) => d.widgetType === meta.type);
              return (
                <div
                  key={meta.type}
                  className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <UlvenikIcon
                      name={meta.icon}
                      size={18}
                      className="text-[var(--accent-mint)]"
                    />
                    <div className="min-w-0">
                      <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
                        {meta.label}
                      </p>
                      <p className="font-inter text-[11px] text-[var(--text-muted)]">
                        {meta.description}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleWidget(meta.type)}
                    className={`min-h-[36px] shrink-0 rounded-[8px] px-3 font-inter text-[12px] font-medium ${
                      added
                        ? "bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                        : "border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)]"
                    }`}
                  >
                    {added ? "Added to Home" : "Add to Home"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {draft.length > 0 ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-barlow text-[16px] font-bold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                Configure &amp; Reorder
              </h3>
              <button
                type="button"
                onClick={() => setDraft([])}
                className="font-inter text-[12px] text-[var(--danger-text)] hover:underline"
              >
                Reset Home Layout
              </button>
            </div>

            {draft.map((item, idx) => {
              const meta = RETAINED_HOME_WIDGETS.find(
                (w) => w.type === item.widgetType,
              );
              return (
                <div
                  key={item.widgetType}
                  className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-inter text-[13px] font-medium">
                      {meta?.label ?? item.widgetType}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        className="rounded border border-[var(--border-hairline)] px-2 py-1 text-[11px] disabled:opacity-40"
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        className="rounded border border-[var(--border-hairline)] px-2 py-1 text-[11px] disabled:opacity-40"
                      >
                        Down
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select
                      aria-label={`${meta?.label} dog scope`}
                      value={item.scopedDogId}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev.map((w, i) =>
                            i === idx ? { ...w, scopedDogId: e.target.value } : w,
                          ),
                        )
                      }
                      className="min-h-[38px] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2.5 font-inter text-[13px]"
                    >
                      <option value="all_dogs">All Dogs</option>
                      {dogs.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>

                    {meta?.supportsSize ? (
                      <select
                        aria-label={`${meta?.label} size`}
                        value={item.size}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev.map((w, i) =>
                              i === idx
                                ? { ...w, size: e.target.value as HomeWidgetSize }
                                : w,
                            ),
                          )
                        }
                        className="min-h-[38px] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-2.5 font-inter text-[13px]"
                      >
                        <option value="small">Small (1 record)</option>
                        <option value="medium">Medium (up to 3)</option>
                        <option value="large">Large (up to 5)</option>
                      </select>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            actionIcon="action.save"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? "Saving…" : "Save Layout"}
          </Button>
        </div>
      </div>
    </ResponsiveModalOrSheet>
  );
}
