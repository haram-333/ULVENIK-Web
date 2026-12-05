"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { ADMIN_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { formatRegionalDate } from "@/core/domain/datetime";
import { useAdminTelemetrySnapshot } from "@/core/repositories/admin-repository";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { AdminRbacBanner, useAdminActorContext } from "./AdminAccessBar";

const ADMIN_MODULES = [
  {
    href: ADMIN_ROUTES.users,
    title: "Users & Pack Entitlements",
    desc: "Search accounts by Name/Email/UUID, manage Core/Sport/Trainer Packs, roles, suspensions & redeem codes.",
    icon: "dogs",
  },
  {
    href: ADMIN_ROUTES.support,
    title: "Support Queue",
    desc: "Review incoming user support tickets, reply emails, attachments & safe diagnostic snapshots.",
    icon: "health",
  },
  {
    href: ADMIN_ROUTES.bugs,
    title: "Bug Reports & Severity",
    desc: "Triage bug reports by Critical, Major, Minor & Enhancement severity and reproduction steps.",
    icon: "exercises",
  },
  {
    href: ADMIN_ROUTES.featureRequests,
    title: "Feature Requests",
    desc: "Moderate user feature suggestions and update internal roadmap workflow statuses cleanly.",
    icon: "goals",
  },
  {
    href: ADMIN_ROUTES.featureFlags,
    title: "Feature Flags",
    desc: "Manage dynamic rollout percentages and audience targeting without redeploying.",
    icon: "skills",
  },
  {
    href: ADMIN_ROUTES.releases,
    title: "Releases & Help Publisher",
    desc: "Publish dynamic What's New release notes and Help Centre documentation updates.",
    icon: "training",
  },
  {
    href: ADMIN_ROUTES.monitoring,
    title: "System Monitoring & Sync",
    desc: "Inspect grouped client error reports, outbox queue retries, and IndexedDB storage footprint.",
    icon: "training_time",
  },
  {
    href: ADMIN_ROUTES.auditLogs,
    title: "Read-Only Audit Log",
    desc: "Append-only chronological record of administrative actions, role changes, and overrides.",
    icon: "history",
  },
] as const;

export function AdminDashboardView() {
  const telemetry = useAdminTelemetrySnapshot();
  const { dateFmt, tz } = useAdminActorContext();

  const recentAudit = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const list = await db.auditLogs.orderBy("timestamp").reverse().limit(5).toArray();
    return list;
  }, []);

  const hasAlerts =
    (telemetry?.criticalBugCount ?? 0) > 0 ||
    (telemetry?.outboxFailedOrRetry ?? 0) > 0 ||
    (telemetry?.unresolvedErrorCount ?? 0) > 0;

  return (
    <Container preset="admin" className="space-y-6 pb-12">
      <AdminRbacBanner />

      <SectionHeader
        eyebrow="Administration Service"
        title="Administrative Portal"
        subtitle="Real-time local workspace telemetry, user entitlement controls, triage queues, feature flags, and immutable audit logging."
      />

      {hasAlerts ? (
        <Card
          padding="md"
          className="border-[var(--status-danger)]/60 bg-[var(--bg-section)]"
        >
          <p className="font-barlow text-[15px] font-bold uppercase tracking-[0.06em] text-[var(--status-danger)]">
            Operational Attention Required
          </p>
          <p className="mt-1 font-inter text-[13px] text-[var(--text-secondary)]">
            {telemetry?.criticalBugCount ?? 0} critical bug(s) ·{" "}
            {telemetry?.unresolvedErrorCount ?? 0} unresolved diagnostic error(s) ·{" "}
            {telemetry?.outboxFailedOrRetry ?? 0} failed/retry sync job(s).
          </p>
        </Card>
      ) : null}

      {/* Telemetry Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card padding="md">
          <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
            Accounts
          </p>
          <p className="mt-1 font-barlow text-[28px] font-extrabold leading-none">
            {telemetry?.accountsCount ?? 0}
          </p>
          <p className="mt-1 font-inter text-[11px] text-[var(--text-secondary)]">
            Sport: {telemetry?.sportPackUsers ?? 0} · Trainer: {telemetry?.trainerPackUsers ?? 0}
          </p>
        </Card>

        <Card padding="md">
          <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
            Workspace Data
          </p>
          <p className="mt-1 font-barlow text-[28px] font-extrabold leading-none">
            {telemetry?.dogsCount ?? 0}
          </p>
          <p className="mt-1 font-inter text-[11px] text-[var(--text-secondary)]">
            Dogs · {telemetry?.sessionsCount ?? 0} sessions · {telemetry?.mediaCount ?? 0} media
          </p>
        </Card>

        <Card padding="md">
          <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
            Support &amp; Bugs Open
          </p>
          <p className="mt-1 font-barlow text-[28px] font-extrabold leading-none">
            {(telemetry?.openSupportCount ?? 0) + (telemetry?.openBugCount ?? 0)}
          </p>
          <p className="mt-1 font-inter text-[11px] text-[var(--text-secondary)]">
            Support: {telemetry?.openSupportCount ?? 0} · Bugs: {telemetry?.openBugCount ?? 0} · FR: {telemetry?.featureRequestsCount ?? 0}
          </p>
        </Card>

        <Card padding="md">
          <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
            Flags &amp; Audit
          </p>
          <p className="mt-1 font-barlow text-[28px] font-extrabold leading-none">
            {telemetry?.activeFlagsCount ?? 0}
          </p>
          <p className="mt-1 font-inter text-[11px] text-[var(--text-secondary)]">
            Active flag(s) · {telemetry?.auditLogsCount ?? 0} audit event(s)
          </p>
        </Card>
      </div>

      {/* Navigation Modules */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {ADMIN_MODULES.map((mod) => (
          <Link key={mod.title} href={mod.href} className="block">
            <Card interactive className="h-full">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--accent-mint)]">
                  <UlvenikIcon name={mod.icon} size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                    {mod.title}
                  </h3>
                  <p className="mt-1.5 font-inter text-[13px] font-light leading-[1.6] text-[var(--text-secondary)]">
                    {mod.desc}
                  </p>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>

      {/* Recent Immutable Audit Trail */}
      <Card padding="lg" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Recent Audit Events
          </h2>
          <Link
            href={ADMIN_ROUTES.auditLogs}
            className="font-inter text-[12px] font-medium text-[var(--accent-mint)] hover:underline"
          >
            View Full Audit Log &rarr;
          </Link>
        </div>

        {!recentAudit || recentAudit.length === 0 ? (
          <p className="font-inter text-[13px] text-[var(--text-muted)]">
            No administrative actions recorded yet. Every privileged change appends cleanly here.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {recentAudit.map((entry) => (
              <div key={entry.id} className="py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[12px] font-semibold text-[var(--accent-mint)]">
                    {entry.actionType}
                  </span>
                  <span className="font-inter text-[11px] text-[var(--text-muted)]">
                    {formatRegionalDate(entry.timestamp, dateFmt, tz)}
                  </span>
                </div>
                <p className="mt-0.5 font-inter text-[13px] text-[var(--text-primary)]">
                  {entry.metadataSummary}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </Container>
  );
}
