import type {
  CoreIconActionKey,
  DogRecord,
  GoalRecord,
  HealthReminderRecord,
  NotificationCategoryType,
  NotificationPriorityLevel,
  NotificationRecord,
  SessionRecord,
} from "@/core/db/schema";
import { getTimelineSectionHeader } from "@/core/domain/datetime";
import { resolveGoalStatus } from "@/core/domain/goals";

export interface DerivedNotificationViewItem {
  readonly id: string;
  readonly isStoredNotification: boolean;
  readonly title: string;
  readonly summary: string;
  readonly dogId?: string | null;
  readonly dogName?: string | null;
  readonly category: NotificationCategoryType;
  readonly categoryLabel: string;
  readonly priority: NotificationPriorityLevel;
  readonly scheduledAtIso: string;
  readonly isRead: boolean;
  readonly isDismissed: boolean;
  readonly isOverdue: boolean;
  readonly iconAction: CoreIconActionKey;
  readonly targetHref: string;
  readonly bucket: "today" | "earlier" | "dismissed";
}

export interface NotificationFeedBuildInput {
  readonly storedNotifications: readonly NotificationRecord[];
  readonly reminders: readonly HealthReminderRecord[];
  readonly scheduledSessions: readonly SessionRecord[];
  readonly goals: readonly GoalRecord[];
  readonly dogs: readonly DogRecord[];
  readonly timeZoneIana: string;
  readonly now?: Date;
}

export interface NotificationFeedSummary {
  readonly unreadCount: number;
  readonly todayCount: number;
  readonly upcomingRemindersCount: number;
  readonly overdueRemindersCount: number;
  readonly items: readonly DerivedNotificationViewItem[];
}

const CATEGORY_META: Record<
  NotificationCategoryType,
  { readonly label: string; readonly icon: CoreIconActionKey }
> = {
  training: { label: "Training", icon: "nav.training" },
  sc: { label: "Strength & Conditioning", icon: "module.sc" },
  health: { label: "Health", icon: "module.health" },
  goals: { label: "Goals", icon: "module.goals" },
  calendar: { label: "Calendar", icon: "module.calendar" },
  timeline: { label: "Timeline", icon: "nav.timeline" },
  system: { label: "System", icon: "meta.notifications" },
};

function resolveNotificationTargetHref(n: NotificationRecord): string {
  const dogId = n.dogId ?? "";
  if (n.linkedSourceType === "goal" && n.linkedSourceId) {
    return `/goals/${n.linkedSourceId}`;
  }
  if (n.linkedSourceType === "health" && n.linkedSourceId && dogId) {
    return `/dogs/${dogId}/health/records/${n.linkedSourceId}`;
  }
  if (n.linkedSourceType === "session" && n.linkedSourceId) {
    return `/sessions/${n.linkedSourceId}`;
  }
  if (n.notificationType === "goal_reminder" && n.linkedSourceId) {
    return `/goals/${n.linkedSourceId}`;
  }
  if (n.notificationType === "health_reminder" && dogId) {
    return `/dogs/${dogId}/health/reminders`;
  }
  if (n.notificationType === "training_reminder" && n.linkedSourceId) {
    return `/sessions/${n.linkedSourceId}`;
  }
  return "/notifications";
}

export function buildNotificationInbox(
  input: NotificationFeedBuildInput,
): NotificationFeedSummary {
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();
  const todayYmd = nowIso.slice(0, 10);
  const dogMap = new Map(input.dogs.filter((d) => !d.isDeleted).map((d) => [d.id, d.name]));

  const items: DerivedNotificationViewItem[] = [];
  const linkedSourceSeen = new Set<string>();

  for (const n of input.storedNotifications) {
    if (n.isDeleted) continue;
    if (n.linkedSourceId) linkedSourceSeen.add(n.linkedSourceId);

    const cat: NotificationCategoryType =
      n.category ??
      (n.notificationType === "health_reminder"
        ? "health"
        : n.notificationType === "goal_reminder"
          ? "goals"
          : n.notificationType === "training_reminder"
            ? "training"
            : n.notificationType === "competition_reminder"
              ? "calendar"
              : "system");

    const meta = CATEGORY_META[cat];
    const header = getTimelineSectionHeader(
      n.scheduledAtIso,
      input.timeZoneIana,
      now,
    );
    const isDismissed = Boolean(n.isDismissed);

    items.push({
      id: n.id,
      isStoredNotification: true,
      title: n.title,
      summary: n.body,
      dogId: n.dogId ?? null,
      dogName: n.dogId ? (dogMap.get(n.dogId) ?? null) : null,
      category: cat,
      categoryLabel: meta.label,
      priority: n.priority ?? "normal",
      scheduledAtIso: n.scheduledAtIso,
      isRead: n.isRead,
      isDismissed,
      isOverdue: !isDismissed && n.scheduledAtIso < nowIso && !n.isRead,
      iconAction: meta.icon,
      targetHref: resolveNotificationTargetHref(n),
      bucket: isDismissed ? "dismissed" : header === "Today" ? "today" : "earlier",
    });
  }

  // Factual active/overdue Health Reminders not completed/dismissed
  let upcomingRemindersCount = 0;
  let overdueRemindersCount = 0;
  for (const rem of input.reminders) {
    if (rem.isDeleted || rem.actionStatus !== "pending") continue;
    const isOverdue = rem.dueAtIso < nowIso;
    if (isOverdue) overdueRemindersCount += 1;
    else upcomingRemindersCount += 1;

    // Show due/overdue or within next 7 days in Inbox when not already backed by stored notification
    const sevenDaysMs = now.getTime() + 7 * 86400000;
    const dueMs = Date.parse(rem.dueAtIso);
    if (linkedSourceSeen.has(rem.id)) continue;
    if (!Number.isFinite(dueMs) || dueMs > sevenDaysMs) continue;

    const dogName = dogMap.get(rem.dogId) ?? null;
    const header = getTimelineSectionHeader(rem.dueAtIso, input.timeZoneIana, now);
    items.push({
      id: `rem:${rem.id}`,
      isStoredNotification: false,
      title: rem.title,
      summary: isOverdue
        ? `Overdue reminder${dogName ? ` for ${dogName}` : ""}`
        : `Scheduled reminder${dogName ? ` for ${dogName}` : ""}`,
      dogId: rem.dogId,
      dogName,
      category: "health",
      categoryLabel: "Health",
      priority: isOverdue ? "high" : "normal",
      scheduledAtIso: rem.dueAtIso,
      isRead: false,
      isDismissed: false,
      isOverdue,
      iconAction: "module.health",
      targetHref: rem.linkedHealthRecordId
        ? `/dogs/${rem.dogId}/health/records/${rem.linkedHealthRecordId}`
        : `/dogs/${rem.dogId}/health/reminders`,
      bucket: header === "Today" || isOverdue ? "today" : "earlier",
    });
  }

  // Factual due/today scheduled Training/S&C sessions
  for (const s of input.scheduledSessions) {
    if (s.isDeleted || !s.isScheduled || s.scheduledStatus !== "planned") continue;
    const when = s.scheduledAtIso ?? s.originalDate;
    if (when.slice(0, 10) > todayYmd) continue;
    if (linkedSourceSeen.has(s.id)) continue;

    const cat: NotificationCategoryType = s.category === "sc" ? "sc" : "training";
    const meta = CATEGORY_META[cat];
    const dogName = dogMap.get(s.dogId) ?? null;
    items.push({
      id: `sched:${s.id}`,
      isStoredNotification: false,
      title: s.title,
      summary:
        when.slice(0, 10) < todayYmd
          ? `Planned session overdue${dogName ? ` · ${dogName}` : ""}`
          : `Planned session today${dogName ? ` · ${dogName}` : ""}`,
      dogId: s.dogId,
      dogName,
      category: cat,
      categoryLabel: meta.label,
      priority: "normal",
      scheduledAtIso: when,
      isRead: false,
      isDismissed: false,
      isOverdue: when < nowIso,
      iconAction: meta.icon,
      targetHref: `/sessions/${s.id}`,
      bucket: "today",
    });
  }

  // Factual Overdue Goals
  for (const g of input.goals) {
    if (g.isDeleted || g.isArchived) continue;
    const status = resolveGoalStatus(g, now);
    if (status !== "overdue" || !g.dueDateIso) continue;
    if (linkedSourceSeen.has(g.id)) continue;

    const dogName = dogMap.get(g.dogId) ?? null;
    items.push({
      id: `goal:${g.id}`,
      isStoredNotification: false,
      title: g.title,
      summary: `Goal target date passed${dogName ? ` · ${dogName}` : ""}`,
      dogId: g.dogId,
      dogName,
      category: "goals",
      categoryLabel: "Goals",
      priority: "high",
      scheduledAtIso: g.dueDateIso,
      isRead: false,
      isDismissed: false,
      isOverdue: true,
      iconAction: "module.goals",
      targetHref: `/goals/${g.id}`,
      bucket: "today",
    });
  }

  const sorted = [...items].sort((a, b) =>
    b.scheduledAtIso.localeCompare(a.scheduledAtIso),
  );
  const active = sorted.filter((i) => !i.isDismissed);

  return {
    unreadCount: active.filter((i) => !i.isRead).length,
    todayCount: active.filter((i) => i.scheduledAtIso.slice(0, 10) === todayYmd).length,
    upcomingRemindersCount,
    overdueRemindersCount,
    items: sorted,
  };
}
