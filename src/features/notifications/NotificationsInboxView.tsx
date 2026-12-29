"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { NotificationCategoryType, NotificationPriorityLevel } from "@/core/db/schema";
import { formatRegionalDate, formatRegionalTime } from "@/core/domain/datetime";
import {
  buildNotificationInbox,
  type DerivedNotificationViewItem,
} from "@/core/domain/notifications";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  clearDismissedNotifications,
  dismissNotifications,
  markAllNotificationsRead,
  restoreDismissedNotification,
  setNotificationReadState,
} from "@/core/repositories/notifications-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

const CATEGORY_FILTERS: readonly {
  readonly key: NotificationCategoryType;
  readonly label: string;
}[] = [
  { key: "training", label: "Training" },
  { key: "sc", label: "S&C" },
  { key: "health", label: "Health" },
  { key: "goals", label: "Goals" },
  { key: "calendar", label: "Calendar" },
  { key: "system", label: "System" },
];

export function NotificationsInboxView() {
  const router = useRouter();
  const accountCtx = useActiveAccountContext();
  const regional = accountCtx.account?.regional;

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "active" | "unread" | "read" | "dismissed"
  >("active");
  const [selectedCategories, setSelectedCategories] = useState<NotificationCategoryType[]>(
    [],
  );
  const [priorityFilter, setPriorityFilter] = useState<NotificationPriorityLevel | "all">(
    "all",
  );
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const snapshot = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [storedNotifications, reminders, sessions, goals, dogs] = await Promise.all([
      db.notifications
        .filter((n) => !n.isDeleted && n.ownerUserId === accountCtx.ownerUserId)
        .toArray(),
      db.healthReminders.filter((r) => !r.isDeleted).toArray(),
      db.sessions.filter((s) => !s.isDeleted).toArray(),
      db.goals.filter((g) => !g.isDeleted).toArray(),
      db.dogs.filter((d) => !d.isDeleted).toArray(),
    ]);

    return {
      storedNotifications,
      reminders,
      sessions,
      goals,
      dogs,
      nowIso: new Date().toISOString(),
    };
  }, [accountCtx.ownerUserId]);

  const inbox = useMemo(() => {
    if (!snapshot) return null;
    return buildNotificationInbox({
      storedNotifications: snapshot.storedNotifications,
      reminders: snapshot.reminders,
      scheduledSessions: snapshot.sessions,
      goals: snapshot.goals,
      dogs: snapshot.dogs,
      timeZoneIana: regional?.timeZoneIana ?? "Europe/London",
      now: new Date(snapshot.nowIso),
    });
  }, [snapshot, regional?.timeZoneIana]);

  const filteredItems = useMemo(() => {
    if (!inbox) return [];
    const q = query.trim().toLowerCase();
    return inbox.items.filter((item) => {
      if (statusFilter === "dismissed") {
        if (!item.isDismissed) return false;
      } else {
        if (item.isDismissed) return false;
        if (statusFilter === "unread" && item.isRead) return false;
        if (statusFilter === "read" && !item.isRead) return false;
      }
      if (
        selectedCategories.length > 0 &&
        !selectedCategories.includes(item.category)
      ) {
        return false;
      }
      if (priorityFilter !== "all" && item.priority !== priorityFilter) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.summary} ${item.dogName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [inbox, statusFilter, selectedCategories, priorityFilter, query]);

  const todayItems = filteredItems.filter((i) => i.bucket === "today");
  const earlierItems = filteredItems.filter((i) => i.bucket === "earlier");
  const dismissedItems = filteredItems.filter((i) => i.bucket === "dismissed");

  const ctx = {
    ownerUserId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
  };

  const toggleCategory = (cat: NotificationCategoryType) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const handleOpenItem = async (item: DerivedNotificationViewItem) => {
    if (selectionMode) {
      setSelectedIds((prev) =>
        prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id],
      );
      return;
    }
    if (!item.isRead) {
      await setNotificationReadState(ctx, item, true);
    }
    router.push(item.targetHref as Route);
  };

  const selectedItems = filteredItems.filter((i) => selectedIds.includes(i.id));

  const renderCard = (item: DerivedNotificationViewItem) => {
    const selected = selectedIds.includes(item.id);
    const dateStr = formatRegionalDate(
      item.scheduledAtIso,
      regional?.dateFormat ?? "DD/MM/YYYY",
      regional?.timeZoneIana ?? "Europe/London",
    );
    const timeStr = formatRegionalTime(
      item.scheduledAtIso,
      regional?.timeFormat ?? "24h",
      regional?.timeZoneIana ?? "Europe/London",
    );

    return (
      <Card
        key={item.id}
        padding="sm"
        className={`space-y-3 border-[var(--border-hairline)] bg-[var(--bg-section)] transition-colors ${
          selected ? "border-[var(--accent-mint)]" : "hover:border-[var(--accent-moss)]"
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <button
            type="button"
            onClick={() => handleOpenItem(item)}
            className="flex min-w-0 flex-1 items-start gap-3 text-left"
          >
            {selectionMode ? (
              <span
                className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] ${
                  selected
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-hairline)]"
                }`}
              >
                {selected ? "✓" : ""}
              </span>
            ) : null}

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
              <UlvenikIcon action={item.iconAction} size={18} />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                {!item.isRead && !item.isDismissed ? (
                  <span
                    aria-label="Unread"
                    className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-mint)]"
                  />
                ) : null}
                <p className="truncate font-inter text-[15px] font-semibold text-[var(--text-primary)]">
                  {item.title}
                </p>
              </div>
              <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                {item.summary}
              </p>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                {item.categoryLabel} · {dateStr}
                {timeStr ? ` · ${timeStr}` : ""}
                {item.isOverdue ? " · Overdue" : ""}
              </p>
            </div>
          </button>

          {!selectionMode ? (
            <div className="flex shrink-0 items-center gap-1.5">
              {item.isDismissed ? (
                <button
                  type="button"
                  onClick={() => restoreDismissedNotification(ctx, item.id)}
                  className="rounded-[8px] border border-[var(--border-hairline)] px-2.5 py-1 font-inter text-[12px] text-[var(--text-secondary)] hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
                >
                  Restore
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setNotificationReadState(ctx, item, !item.isRead)}
                    className="rounded-[8px] border border-[var(--border-hairline)] px-2.5 py-1 font-inter text-[12px] text-[var(--text-secondary)] hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
                  >
                    {item.isRead ? "Mark Unread" : "Mark Read"}
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissNotifications(ctx, [item])}
                    className="rounded-[8px] border border-[var(--border-hairline)] px-2.5 py-1 font-inter text-[12px] text-[var(--text-muted)] hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
                  >
                    Dismiss
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>
      </Card>
    );
  };

  return (
    <Container preset="settings" className="space-y-6">
      <SectionHeader
        eyebrow="Central Inbox"
        title="Notifications"
        subtitle="Important reminders, updates and activity from across Ulvenik."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            {inbox && inbox.unreadCount > 0 ? (
              <Button
                type="button"
                variant="secondary"
                className="min-h-[40px] px-4 py-1.5 text-[13px]"
                onClick={() => markAllNotificationsRead(ctx, inbox.items)}
              >
                Mark All as Read
              </Button>
            ) : null}
            <Button
              type="button"
              variant="secondary"
              className="min-h-[40px] px-4 py-1.5 text-[13px]"
              onClick={() => {
                setSelectionMode((v) => !v);
                setSelectedIds([]);
              }}
            >
              {selectionMode ? "Done" : "Select"}
            </Button>
            <Link href="/more">
              <Button type="button" variant="secondary" className="min-h-[40px] px-4 py-1.5 text-[13px]">
                Notification Settings
              </Button>
            </Link>
          </div>
        }
      />

      {inbox ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card padding="sm" className="space-y-1">
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Unread Notifications
            </p>
            <p className="font-barlow text-[26px] font-bold text-[var(--text-primary)]">
              {inbox.unreadCount}
            </p>
          </Card>
          <Card padding="sm" className="space-y-1">
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Today&apos;s Notifications
            </p>
            <p className="font-barlow text-[26px] font-bold text-[var(--text-primary)]">
              {inbox.todayCount}
            </p>
          </Card>
          <Card padding="sm" className="space-y-1">
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Upcoming Reminders
            </p>
            <p className="font-barlow text-[26px] font-bold text-[var(--text-primary)]">
              {inbox.upcomingRemindersCount}
            </p>
          </Card>
          <Card padding="sm" className="space-y-1">
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Overdue Reminders
            </p>
            <p className="font-barlow text-[26px] font-bold text-[var(--text-primary)]">
              {inbox.overdueRemindersCount}
            </p>
          </Card>
        </div>
      ) : null}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notifications..."
            className="min-h-[42px] min-w-[220px] flex-1 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />

          <select
            aria-label="Filter notification status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as "active" | "unread" | "read" | "dismissed",
              )
            }
            className="min-h-[42px] rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px] text-[var(--text-primary)]"
          >
            <option value="active">All Active</option>
            <option value="unread">Unread</option>
            <option value="read">Read</option>
            <option value="dismissed">Dismissed</option>
          </select>

          <select
            aria-label="Filter priority"
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as NotificationPriorityLevel | "all")
            }
            className="min-h-[42px] rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px] text-[var(--text-primary)]"
          >
            <option value="all">All Priorities</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_FILTERS.map((c) => {
            const active = selectedCategories.includes(c.key);
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => toggleCategory(c.key)}
                className={`min-h-[34px] rounded-[10px] border px-3 font-inter text-[12px] font-medium transition-colors ${
                  active
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent-moss)]"
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {selectionMode && selectedItems.length > 0 ? (
        <Card padding="sm" className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
            {selectedItems.length} selected
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              className="min-h-[36px] px-3 py-1.5 text-[12px]"
              onClick={async () => {
                for (const item of selectedItems) {
                  await setNotificationReadState(ctx, item, true);
                }
                setSelectedIds([]);
              }}
            >
              Mark Selected as Read
            </Button>
            <Button
              variant="secondary"
              className="min-h-[36px] px-3 py-1.5 text-[12px]"
              onClick={async () => {
                for (const item of selectedItems) {
                  await setNotificationReadState(ctx, item, false);
                }
                setSelectedIds([]);
              }}
            >
              Mark Selected as Unread
            </Button>
            <Button
              variant="ghost"
              className="min-h-[36px] px-3 py-1.5 text-[12px]"
              onClick={async () => {
                await dismissNotifications(ctx, selectedItems);
                setSelectedIds([]);
              }}
            >
              Dismiss Selected
            </Button>
          </div>
        </Card>
      ) : null}

      {statusFilter === "dismissed" && dismissedItems.length > 0 ? (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            onClick={() => clearDismissedNotifications(ctx)}
            className="text-[#E06C6C]"
          >
            Permanently Clear Dismissed Notifications
          </Button>
        </div>
      ) : null}

      {filteredItems.length === 0 ? (
        <EmptyState
          icon="notifications"
          title={
            statusFilter === "dismissed"
              ? "No Dismissed Notifications"
              : "You’re All Caught Up"
          }
          description={
            statusFilter === "dismissed"
              ? "Dismissed notifications appear here while leaving original records untouched."
              : "There are currently no new notifications. Future reminders and updates will appear here automatically."
          }
        />
      ) : (
        <div className="space-y-6">
          {todayItems.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                Today
              </h2>
              <div className="space-y-2.5">{todayItems.map(renderCard)}</div>
            </section>
          ) : null}

          {earlierItems.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                Earlier
              </h2>
              <div className="space-y-2.5">{earlierItems.map(renderCard)}</div>
            </section>
          ) : null}

          {dismissedItems.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                Dismissed
              </h2>
              <div className="space-y-2.5">{dismissedItems.map(renderCard)}</div>
            </section>
          ) : null}
        </div>
      )}
    </Container>
  );
}
