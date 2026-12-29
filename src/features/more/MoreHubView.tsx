"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { APP_BUILD_INFO } from "@/core/config/app-build";
import { ADMIN_ROUTES, APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import {
  canAccessAdminPortal,
  hasSportPack,
  hasTrainerPack,
} from "@/core/permissions/rbac";
import {
  useActiveAccountContext,
  useUnreadNotificationCount,
} from "@/core/repositories/account-repository";
import { useMediaObjectUrl } from "@/core/repositories/media-repository";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import type { UlvenikActionKey } from "@/design-system/icons/types";
import { useUlvenikTheme } from "@/design-system/providers/ThemeProvider";
import { useUlvenikTranslations } from "@/features/i18n/useTranslation";

interface HubRow {
  readonly label: string;
  readonly helper?: string;
  readonly href: string;
  readonly actionIcon: UlvenikActionKey;
  readonly badge?: string;
}

/**
 * Reconciled More Navigation Hub (`ULVENIK_More_Frontend_Review` Pages 3-4):
 * - Top compact My Profile card opening `/more/profile` directly in edit mode
 * - Four grouped sections: Your Tools, Settings, Support, About & Legal
 * - Equally prominent custom Rewards & Equipment destinations
 * - Actual saved theme, notification, regional, and pack entitlement states
 */
export function MoreHubView() {
  const accountCtx = useActiveAccountContext();
  const unreadCount = useUnreadNotificationCount(accountCtx.ownerUserId);
  const { preferences } = useUlvenikTheme();
  const { dict } = useUlvenikTranslations();

  const sportEnabled = hasSportPack(accountCtx.entitlements);
  const trainerEnabled = hasTrainerPack(accountCtx.entitlements);
  const acc = accountCtx.account;
  const avatarUrl = useMediaObjectUrl(acc?.avatarMediaId ?? null);

  const counts = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [pendingSyncCount, rewardsCount, equipmentCount, docsCount] =
      await Promise.all([
        db.syncOutbox
          .filter((op) => op.syncStatus !== "synced")
          .count(),
        db.rewards.filter((r) => !r.isDeleted && !r.isArchived).count(),
        db.equipment.filter((e) => !e.isDeleted && !e.isArchived).count(),
        db.mediaItems
          .filter((m) => !m.isDeleted && m.kind === "document")
          .count(),
      ]);
    return { pendingSyncCount, rewardsCount, equipmentCount, docsCount };
  }, []);

  const planParts = [
    "Core",
    sportEnabled ? "Sport Pack" : null,
    trainerEnabled ? "Trainer Pack" : null,
  ].filter(Boolean);

  const displayName =
    accountCtx.displayName || "Set up your profile";
  const emailLabel = acc?.email || "Local workspace account";

  const themeLabel =
    preferences.theme === "system"
      ? "Use Device Setting"
      : preferences.theme === "light"
        ? "Light"
        : "Dark";

  const notifOn = acc?.notificationSettings.enabled ?? true;
  const notifLabel = notifOn ? "Notifications enabled" : "Notifications off";

  const syncLabel =
    (counts?.pendingSyncCount ?? 0) > 0
      ? `${counts?.pendingSyncCount} pending changes`
      : acc?.lastSyncedAtIso
        ? "Up to date"
        : "Ready to sync";

  const toolsRows: HubRow[] = [
    {
      label: "Notifications Inbox",
      helper: "Reminders and activity updates",
      href: APP_ROUTES.notifications,
      actionIcon: "meta.notifications",
      badge: unreadCount > 0 ? `${unreadCount} unread` : undefined,
    },
    {
      label: "Search All Records",
      helper: "Find dogs, sessions, health logs and media",
      href: APP_ROUTES.search,
      actionIcon: "action.search",
    },
    {
      label: "Calendar",
      helper: "Schedules, reminders and past events",
      href: APP_ROUTES.calendar,
      actionIcon: "module.calendar",
    },
    {
      label: "Media Library",
      helper: "Photos, videos and documents",
      href: APP_ROUTES.dogs,
      actionIcon: "view.card",
    },
    {
      label: dict.rewardsTitle,
      helper: `${counts?.rewardsCount ?? 0} saved custom item(s)`,
      href: APP_ROUTES.moreRewards,
      actionIcon: "module.rewards",
    },
    {
      label: dict.equipmentTitle,
      helper: `${counts?.equipmentCount ?? 0} saved custom item(s)`,
      href: APP_ROUTES.moreEquipment,
      actionIcon: "module.equipment",
    },
    {
      label: dict.documentsTitle,
      helper: `${counts?.docsCount ?? 0} document(s)`,
      href: APP_ROUTES.moreDocuments,
      actionIcon: "module.exercises",
    },
    {
      label: "Sport Pack",
      helper: sportEnabled
        ? "Your sports and competition records"
        : "Unlock per-dog sports and competitions",
      href: sportEnabled ? APP_ROUTES.dogs : APP_ROUTES.subscription,
      actionIcon: "module.goals",
      badge: sportEnabled ? "Active" : undefined,
    },
    {
      label: "Trainer Workspace",
      helper: trainerEnabled
        ? "Clients, client dogs, homework and reports"
        : "Unlock client workspace and reports",
      href: trainerEnabled ? APP_ROUTES.trainer : APP_ROUTES.subscription,
      actionIcon: "trainer.clients",
      badge: trainerEnabled ? "Active" : undefined,
    },
  ];

  const settingsRows: HubRow[] = [
    {
      label: dict.accountTitle,
      helper: acc?.email && !acc.emailVerified ? "Verify email · Credentials" : "Manage sign-in details and account",
      href: APP_ROUTES.moreAccount,
      actionIcon: "action.edit",
    },
    {
      label: dict.appearanceTitle,
      helper: themeLabel,
      href: APP_ROUTES.moreAppearance,
      actionIcon: "view.card",
    },
    {
      label: dict.notificationsTitle,
      helper: notifLabel,
      href: APP_ROUTES.moreNotifications,
      actionIcon: "meta.notifications",
    },
    {
      label: dict.securityTitle,
      helper: acc?.appLockEnabled ? "App Lock active" : "Verification, App Lock and 2FA",
      href: APP_ROUTES.moreSecurity,
      actionIcon: "action.completed",
    },
    {
      label: dict.subscriptionTitle,
      helper: planParts.join(" · "),
      href: APP_ROUTES.subscription,
      actionIcon: "module.goals",
    },
    {
      label: dict.storageTitle,
      helper: syncLabel,
      href: APP_ROUTES.moreStorage,
      actionIcon: "module.history",
    },
    {
      label: dict.regionalTitle,
      helper: `${acc?.regional.countryCode ?? "GB"} · ${acc?.regional.languageCode ?? "en-GB"} · ${acc?.regional.weightUnit ?? "kg"} / ${acc?.regional.distanceUnit ?? "km"}`,
      href: APP_ROUTES.moreRegional,
      actionIcon: "module.calendar",
    },
  ];

  const supportRows: HubRow[] = [
    {
      label: dict.helpSupportTitle,
      helper: "Help Centre, Contact Support and Report a Bug",
      href: APP_ROUTES.moreSupport,
      actionIcon: "module.progress",
    },
    {
      label: dict.featureRequestsTitle,
      helper: "Send suggestions privately for review",
      href: APP_ROUTES.moreFeatureRequests,
      actionIcon: "action.add",
    },
  ];

  const aboutLegalRows: HubRow[] = [
    {
      label: dict.aboutTitle,
      helper: `Version ${APP_BUILD_INFO.version} (${APP_BUILD_INFO.buildNumber})`,
      href: APP_ROUTES.about,
      actionIcon: "nav.home",
    },
    {
      label: dict.whatsNewTitle,
      helper: `Released ${APP_BUILD_INFO.releaseDateIso}`,
      href: APP_ROUTES.moreWhatsNew,
      actionIcon: "module.journey",
    },
    {
      label: "Privacy Policy",
      href: APP_ROUTES.privacy,
      actionIcon: "module.health",
    },
    {
      label: "Terms & Conditions",
      href: APP_ROUTES.terms,
      actionIcon: "module.exercises",
    },
    {
      label: dict.licencesTitle,
      helper: "Bundled open source packages",
      href: APP_ROUTES.moreLicences,
      actionIcon: "module.history",
    },
    ...(canAccessAdminPortal(acc?.role ?? "user")
      ? [
          {
            label: "Administration Service",
            helper: "Protected operator & moderation portal",
            href: ADMIN_ROUTES.dashboard,
            actionIcon: "module.progress" as UlvenikActionKey,
            badge: acc?.role,
          },
        ]
      : []),
  ];

  const groups: ReadonlyArray<{
    readonly title: string;
    readonly rows: readonly HubRow[];
  }> = [
    { title: dict.groupTools, rows: toolsRows },
    { title: dict.groupSettings, rows: settingsRows },
    { title: dict.groupSupport, rows: supportRows },
    { title: dict.groupAboutLegal, rows: aboutLegalRows },
  ];

  return (
    <Container preset="workspace" className="space-y-6 pb-12">
      <SectionHeader eyebrow={dict.moreEyebrow} title={dict.moreTitle} />

      {/* Top My Profile Card -> opens direct personal edit form */}
      <Link href={APP_ROUTES.moreProfile as Route} className="block">
        <Card interactive className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-[var(--border-hairline)] bg-[var(--accent-primary)] font-barlow text-[20px] font-bold uppercase text-[var(--text-on-accent)]">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                accountCtx.initials
              )}
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-barlow text-[22px] font-bold uppercase tracking-[0.03em] text-[var(--text-primary)]">
                {displayName}
              </h2>
              <p className="truncate font-inter text-[12px] text-[var(--text-muted)]">
                {emailLabel}
              </p>
              <p className="font-inter text-[11px] font-medium text-[var(--accent-mint)]">
                {dict.myProfileHelper}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {planParts.map((label) => (
                  <span
                    key={label}
                    className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-inter text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]"
                  >
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <UlvenikIcon
            action="action.details"
            size={18}
            className="shrink-0 text-[var(--text-muted)]"
          />
        </Card>
      </Link>

      {/* Four Clean Charcoal Grouped Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {groups.map((grp) => (
          <section key={grp.title} className="space-y-2.5">
            <h2 className="px-1 font-barlow text-[15px] font-bold uppercase tracking-[0.1em] text-[var(--text-muted)]">
              {grp.title}
            </h2>
            <Card padding="sm" className="divide-y divide-[var(--border-hairline)] p-0">
              {grp.rows.map((row) => (
                <Link
                  key={`${grp.title}-${row.label}`}
                  href={row.href as Route}
                  className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--bg-elevated)]/60"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <UlvenikIcon
                      action={row.actionIcon}
                      size={18}
                      className="shrink-0 text-[var(--text-secondary)]"
                    />
                    <div className="min-w-0">
                      <p className="font-inter text-[14px] font-medium text-[var(--text-primary)]">
                        {row.label}
                      </p>
                      {row.helper ? (
                        <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                          {row.helper}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {row.badge ? (
                      <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-inter text-[11px] font-medium text-[var(--accent-mint)]">
                        {row.badge}
                      </span>
                    ) : null}
                    <UlvenikIcon
                      action="action.details"
                      size={15}
                      className="text-[var(--text-muted)]"
                    />
                  </div>
                </Link>
              ))}
            </Card>
          </section>
        ))}
      </div>
    </Container>
  );
}
