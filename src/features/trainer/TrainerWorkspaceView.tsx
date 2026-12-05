"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { formatRegionalDate, formatRegionalTime } from "@/core/domain/datetime";
import { computeTrainerWorkspaceSummary } from "@/core/domain/trainer";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { TrainerPackGate } from "./TrainerPackGate";

/**
 * Trainer Workspace (`/trainer`, per `ULVENIK_More_Frontend_Review`:
 * renamed from Trainer Dashboard -> Trainer Workspace; all counts strictly real).
 */
export function TrainerWorkspaceView() {
  const accountCtx = useActiveAccountContext();
  const dateFmt = accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY";
  const timeFmt = accountCtx.account?.regional.timeFormat ?? "24h";
  const tzIana = accountCtx.account?.regional.timeZoneIana ?? "UTC";

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [clients, dogs, homework, sessions, reports] = await Promise.all([
      db.clientRelations.filter((c) => !c.isDeleted).toArray(),
      db.dogs.filter((d) => !d.isDeleted).toArray(),
      db.homeworkAssignments.filter((h) => !h.isDeleted).toArray(),
      db.sessions.filter((s) => !s.isDeleted).toArray(),
      db.trainerReports.filter((r) => !r.isDeleted).toArray(),
    ]);
    return {
      clients,
      dogs,
      homework,
      sessions,
      reports,
      todayYmd: new Date().toISOString().slice(0, 10),
    };
  }, []);

  const summary = bundle
    ? computeTrainerWorkspaceSummary({
        clients: bundle.clients,
        dogs: bundle.dogs,
        homework: bundle.homework,
        sessions: bundle.sessions,
        todayYmd: bundle.todayYmd,
      })
    : null;

  const clientMap = new Map((bundle?.clients ?? []).map((c) => [c.id, c]));
  const dogMap = new Map((bundle?.dogs ?? []).map((d) => [d.id, d]));

  return (
    <TrainerPackGate>
      <Container preset="workspace" className="space-y-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/more"
              aria-label="Back to More"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.back" size={18} />
            </Link>
            <div>
              <p className="font-inter text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent-mint)]">
                Trainer Pack
              </p>
              <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
                Trainer Workspace
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link href={"/trainer/profile" as Route}>
              <Button variant="secondary">Trainer Profile</Button>
            </Link>
            <Link href={"/trainer/clients/new" as Route}>
              <Button actionIcon="action.add">Add Client</Button>
            </Link>
          </div>
        </div>

        {/* Navigation Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Link href={"/trainer/clients" as Route} className="block">
            <Card interactive className="flex items-center justify-between gap-3">
              <div>
                <p className="font-inter text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Directory
                </p>
                <p className="mt-1 font-barlow text-[20px] font-bold uppercase tracking-[0.03em]">
                  My Clients ({summary?.activeClientsCount ?? 0})
                </p>
              </div>
              <UlvenikIcon action="action.details" size={18} className="text-[var(--text-muted)]" />
            </Card>
          </Link>

          <Link href={"/trainer/reports" as Route} className="block">
            <Card interactive className="flex items-center justify-between gap-3">
              <div>
                <p className="font-inter text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Client Summaries
                </p>
                <p className="mt-1 font-barlow text-[20px] font-bold uppercase tracking-[0.03em]">
                  Trainer Reports ({bundle?.reports.length ?? 0})
                </p>
              </div>
              <UlvenikIcon action="action.details" size={18} className="text-[var(--text-muted)]" />
            </Card>
          </Link>

          <Link href={"/trainer/profile" as Route} className="block">
            <Card interactive className="flex items-center justify-between gap-3">
              <div>
                <p className="font-inter text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Professional Identity
                </p>
                <p className="mt-1 font-barlow text-[20px] font-bold uppercase tracking-[0.03em]">
                  Trainer Profile
                </p>
              </div>
              <UlvenikIcon action="action.details" size={18} className="text-[var(--text-muted)]" />
            </Card>
          </Link>
        </div>

        {/* This Week Live Metrics */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card>
            <p className="font-inter text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Active Clients
            </p>
            <p className="mt-2 font-barlow text-[28px] font-bold leading-none">
              {summary?.activeClientsCount ?? 0}
            </p>
          </Card>
          <Card>
            <p className="font-inter text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Client Dogs
            </p>
            <p className="mt-2 font-barlow text-[28px] font-bold leading-none">
              {summary?.clientDogsCount ?? 0}
            </p>
          </Card>
          <Card>
            <p className="font-inter text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              This Week Sessions
            </p>
            <p className="mt-2 font-barlow text-[28px] font-bold leading-none text-[var(--accent-mint)]">
              {summary?.thisWeekSessionsCount ?? 0}
            </p>
          </Card>
          <Card>
            <p className="font-inter text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Awaiting Review
            </p>
            <p className="mt-2 font-barlow text-[28px] font-bold leading-none text-[var(--accent-mint)]">
              {summary?.awaitingReviewHomework.length ?? 0}
            </p>
          </Card>
        </div>

        {/* Attention Required (only genuine submitted homework / real pending states) */}
        <section className="space-y-3">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Attention Required
          </h2>

          {!summary ||
          (summary.awaitingReviewHomework.length === 0 &&
            summary.overdueHomework.length === 0 &&
            summary.pendingInvitationsCount === 0) ? (
            <Card>
              <p className="font-inter text-[13px] text-[var(--text-muted)]">
                Nothing requires review right now. Submitted homework or pending client actions appear here automatically.
              </p>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {summary.awaitingReviewHomework.map((hw) => {
                const c = clientMap.get(hw.clientId);
                const d = dogMap.get(hw.dogId);
                return (
                  <Link
                    key={hw.id}
                    href={`/trainer/clients/${hw.clientId}/homework/${hw.id}` as Route}
                    className="block"
                  >
                    <Card interactive padding="sm" className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-mint)]">
                          Homework Awaiting Review
                        </p>
                        <p className="truncate font-inter text-[14px] font-semibold">
                          {hw.title}
                        </p>
                        <p className="font-inter text-[12px] text-[var(--text-muted)]">
                          {c?.clientName ?? "Client"}
                          {d ? ` · ${d.name}` : ""}
                        </p>
                      </div>
                      <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
                    </Card>
                  </Link>
                );
              })}

              {summary.overdueHomework
                .filter((hw) => hw.progressStatus !== "awaiting_review")
                .map((hw) => {
                  const c = clientMap.get(hw.clientId);
                  return (
                    <Link
                      key={hw.id}
                      href={`/trainer/clients/${hw.clientId}/homework/${hw.id}` as Route}
                      className="block"
                    >
                      <Card interactive padding="sm" className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--danger-text)]">
                            Past Due Homework
                          </p>
                          <p className="truncate font-inter text-[14px] font-semibold">
                            {hw.title}
                          </p>
                          <p className="font-inter text-[12px] text-[var(--text-muted)]">
                            {c?.clientName ?? "Client"} · Due{" "}
                            {hw.dueDateIso
                              ? formatRegionalDate(hw.dueDateIso, dateFmt, tzIana)
                              : "Soon"}
                          </p>
                        </div>
                        <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
                      </Card>
                    </Link>
                  );
                })}
            </div>
          )}
        </section>

        {/* Today's Schedule */}
        <section className="space-y-3">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Today&apos;s Schedule
          </h2>
          {!summary || summary.todaySessions.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="No Client Sessions Today"
              description="Client dog sessions recorded or scheduled for today appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {summary.todaySessions.map((sess) => {
                const d = dogMap.get(sess.dogId);
                return (
                  <Link
                    key={sess.id}
                    href={`/sessions/${sess.id}` as Route}
                    className="block"
                  >
                    <Card interactive padding="sm" className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-inter text-[14px] font-semibold">
                          {sess.title}
                        </p>
                        <p className="font-inter text-[12px] text-[var(--text-muted)]">
                          {d?.name ?? "Client Dog"} ·{" "}
                          {formatRegionalTime(
                            sess.scheduledAtIso ?? sess.originalDate,
                            timeFmt,
                            tzIana,
                          )}
                        </p>
                      </div>
                      <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Client Dog Activity */}
        <section className="space-y-3">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            Recent Client Activity
          </h2>
          {!summary || summary.recentClientSessions.length === 0 ? (
            <Card>
              <p className="font-inter text-[13px] text-[var(--text-muted)]">
                No recent client sessions logged yet.
              </p>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {summary.recentClientSessions.map((sess) => {
                const d = dogMap.get(sess.dogId);
                return (
                  <Link
                    key={sess.id}
                    href={`/sessions/${sess.id}` as Route}
                    className="block"
                  >
                    <Card interactive padding="sm" className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-inter text-[14px] font-semibold">
                          {sess.title}
                        </p>
                        <p className="font-inter text-[12px] text-[var(--text-muted)]">
                          {d?.name ?? "Dog"} ·{" "}
                          {formatRegionalDate(sess.originalDate, dateFmt, tzIana)}
                        </p>
                      </div>
                      <UlvenikIcon action="action.details" size={16} className="text-[var(--text-muted)]" />
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </Container>
    </TrainerPackGate>
  );
}
