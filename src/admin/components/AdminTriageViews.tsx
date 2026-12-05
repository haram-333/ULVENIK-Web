"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  BugSeverityLevel,
  FeatureRequestWorkflowStatus,
  SupportSubmissionKind,
  SupportSubmissionRecord,
} from "@/core/db/schema";
import { formatRegionalDate } from "@/core/domain/datetime";
import {
  BUG_SEVERITY_META,
  FEATURE_STATUS_LABELS,
  partitionAdminSubmissions,
} from "@/core/domain/admin";
import { adminTriageSupportSubmission } from "@/core/repositories/admin-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { AdminRbacBanner, useAdminActorContext } from "./AdminAccessBar";

function useSubmissionsByKind(kind: SupportSubmissionKind) {
  return useLiveQuery(async () => {
    const db = getUlvenikDb();
    const all = await db.supportSubmissions.filter((s) => !s.isDeleted).toArray();
    const partitioned = partitionAdminSubmissions(all);
    if (kind === "contact_support") return partitioned.supportTickets;
    if (kind === "bug_report") return partitioned.bugReports;
    return partitioned.featureRequests;
  }, [kind]);
}

function SubmissionMetaFooter({
  item,
  dateFmt,
  tz,
}: {
  readonly item: SupportSubmissionRecord;
  readonly dateFmt: "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD";
  readonly tz: string;
}) {
  return (
    <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-2.5 text-[12px] text-[var(--text-secondary)]">
      <p>
        Category: <strong>{item.category}</strong> · Submitted{" "}
        {formatRegionalDate(item.submittedAtIso, dateFmt, tz)}
        {item.replyEmail ? ` · Reply: ${item.replyEmail}` : ""}
      </p>
      {item.stepsToReproduce ? (
        <p className="whitespace-pre-wrap rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 font-inter text-[12px]">
          <strong className="block text-[var(--text-muted)]">Details / Steps:</strong>
          {item.stepsToReproduce}
        </p>
      ) : null}
      {item.includeDeviceDetails && item.deviceDetailsSummary ? (
        <p className="font-mono text-[11px] text-[var(--accent-mint)]">
          Diagnostics: {item.deviceDetailsSummary}
        </p>
      ) : null}
      {item.attachmentNames.length > 0 ? (
        <p className="font-inter text-[11px] text-[var(--text-muted)]">
          Attachments: {item.attachmentNames.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

// ─── Support Queue (`/admin/support`) ─────────────────────────────────────────

export function AdminSupportQueueView() {
  const { actorId, deviceId, hasPortalAccess, dateFmt, tz } = useAdminActorContext();
  const items = useSubmissionsByKind("contact_support");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [noteById, setNoteById] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (items ?? []).filter((it) => {
      if (statusFilter !== "all" && it.status !== statusFilter) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.message.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        (it.replyEmail?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [items, search, statusFilter]);

  return (
    <Container preset="admin" className="space-y-6 pb-12">
      <AdminRbacBanner />
      <SectionHeader
        eyebrow="Admin • Support"
        title="Support Ticket Triage"
        subtitle="Inspect user support messages, reply contacts, attachments, and device diagnostics."
      />

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          aria-label="Search support tickets"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search subject, category, message, or reply email..."
          className="min-h-[42px] min-w-[220px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px]"
        />
        <select
          aria-label="Filter support status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
        >
          <option value="all">All Statuses</option>
          <option value="received">Received</option>
          <option value="under_review">Under Review</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon="health"
          title="No support tickets queued"
          description="Support requests submitted via More -> Help & Support -> Contact Support appear here automatically."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const draftNote = noteById[item.id] ?? item.adminResponseNote ?? "";
            return (
              <Card key={item.id} padding="lg" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.03em]">
                    {item.title}
                  </h2>
                  <span className="rounded-[6px] border border-[var(--accent-mint)]/50 bg-[var(--accent-primary)]/15 px-2.5 py-0.5 font-inter text-[11px] font-semibold uppercase text-[var(--accent-mint)]">
                    {item.status.replace("_", " ")}
                  </span>
                </div>
                <p className="font-inter text-[13px] leading-[1.6] text-[var(--text-primary)]">
                  {item.message}
                </p>
                <SubmissionMetaFooter item={item} dateFmt={dateFmt} tz={tz} />

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    aria-label={`Response note for ${item.title}`}
                    value={draftNote}
                    onChange={(e) =>
                      setNoteById((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Internal triage or response note..."
                    className="min-h-[38px] min-w-[200px] flex-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[12px]"
                  />
                  {(["under_review", "in_progress", "resolved"] as const).map((st) => (
                    <Button
                      key={st}
                      type="button"
                      disabled={!hasPortalAccess}
                      variant={item.status === st ? "primary" : "secondary"}
                      className="min-h-[36px] px-3 py-1 text-[12px]"
                      onClick={() =>
                        adminTriageSupportSubmission({
                          actorAdminId: actorId,
                          submissionId: item.id,
                          deviceId,
                          status: st,
                          adminResponseNote: draftNote,
                        })
                      }
                    >
                      {st === "under_review"
                        ? "Under Review"
                        : st === "in_progress"
                          ? "In Progress"
                          : "Resolve"}
                    </Button>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </Container>
  );
}

// ─── Bug Triage (`/admin/bugs`) ──────────────────────────────────────────────

export function AdminBugTriageView() {
  const { actorId, deviceId, hasPortalAccess, dateFmt, tz } = useAdminActorContext();
  const items = useSubmissionsByKind("bug_report");
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (items ?? []).filter((it) => {
      if (severityFilter === "untriaged" && it.severity) return false;
      if (
        severityFilter !== "all" &&
        severityFilter !== "untriaged" &&
        it.severity !== severityFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.message.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q)
      );
    });
  }, [items, search, severityFilter]);

  return (
    <Container preset="admin" className="space-y-6 pb-12">
      <AdminRbacBanner />
      <SectionHeader
        eyebrow="Admin • Quality Assurance"
        title="Bug Reports & Severity Triage"
        subtitle="Classify defects by Critical, Major, Minor, and Enhancement severity per Acceptance Criteria."
      />

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          aria-label="Search bug reports"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search bug reports..."
          className="min-h-[42px] min-w-[220px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px]"
        />
        <select
          aria-label="Filter bug severity"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
        >
          <option value="all">All Severities</option>
          <option value="untriaged">Untriaged</option>
          <option value="critical">Critical</option>
          <option value="major">Major</option>
          <option value="minor">Minor</option>
          <option value="enhancement">Enhancement</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon="exercises"
          title="No bug reports matching filters"
          description="Bug reports submitted via More -> Help & Support -> Report a Bug appear here with optional diagnostics."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((bug) => (
            <Card key={bug.id} padding="lg" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.03em]">
                  {bug.title}
                </h2>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-inter text-[11px] font-semibold uppercase text-[var(--accent-mint)]">
                    {bug.severity
                      ? BUG_SEVERITY_META[bug.severity].label
                      : "Untriaged"}
                  </span>
                  <span className="rounded-[6px] border border-[var(--border-hairline)] px-2.5 py-0.5 font-inter text-[11px] uppercase text-[var(--text-secondary)]">
                    {bug.status.replace("_", " ")}
                  </span>
                </div>
              </div>

              <p className="font-inter text-[13px] leading-[1.6] text-[var(--text-primary)]">
                {bug.message}
              </p>
              <SubmissionMetaFooter item={bug} dateFmt={dateFmt} tz={tz} />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(BUG_SEVERITY_META) as BugSeverityLevel[]).map((sev) => (
                    <Button
                      key={sev}
                      type="button"
                      disabled={!hasPortalAccess}
                      title={BUG_SEVERITY_META[sev].guidance}
                      variant={bug.severity === sev ? "primary" : "secondary"}
                      className="min-h-[36px] px-3 py-1 text-[12px]"
                      onClick={() =>
                        adminTriageSupportSubmission({
                          actorAdminId: actorId,
                          submissionId: bug.id,
                          deviceId,
                          severity: sev,
                          status: bug.status === "received" ? "under_review" : bug.status,
                        })
                      }
                    >
                      {BUG_SEVERITY_META[sev].label}
                    </Button>
                  ))}
                </div>
                <Button
                  type="button"
                  disabled={!hasPortalAccess}
                  variant={bug.status === "resolved" ? "secondary" : "primary"}
                  className="min-h-[36px] px-3.5 py-1 text-[12px]"
                  onClick={() =>
                    adminTriageSupportSubmission({
                      actorAdminId: actorId,
                      submissionId: bug.id,
                      deviceId,
                      status: bug.status === "resolved" ? "under_review" : "resolved",
                    })
                  }
                >
                  {bug.status === "resolved" ? "Reopen" : "Mark Resolved"}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </Container>
  );
}

// ─── Feature Requests Moderation (`/admin/feature-requests`) ───────────────────

export function AdminFeatureRequestsView() {
  const { actorId, deviceId, hasPortalAccess, dateFmt, tz } = useAdminActorContext();
  const items = useSubmissionsByKind("feature_request");
  const [workflowFilter, setWorkflowFilter] = useState("all");

  const filtered = useMemo(() => {
    return (items ?? []).filter((fr) => {
      if (workflowFilter === "all") return true;
      return (fr.featureStatus ?? "under_review") === workflowFilter;
    });
  }, [items, workflowFilter]);

  return (
    <Container preset="admin" className="space-y-6 pb-12">
      <AdminRbacBanner />
      <SectionHeader
        eyebrow="Admin • Product Planning"
        title="Feature Request Moderation"
        subtitle="Review private user suggestions and update internal roadmap workflow stages."
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setWorkflowFilter("all")}
          className={`min-h-[36px] rounded-[8px] border px-3 font-inter text-[12px] font-medium ${
            workflowFilter === "all"
              ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
          }`}
        >
          All ({items?.length ?? 0})
        </button>
        {(Object.keys(FEATURE_STATUS_LABELS) as FeatureRequestWorkflowStatus[]).map(
          (st) => (
            <button
              key={st}
              type="button"
              onClick={() => setWorkflowFilter(st)}
              className={`min-h-[36px] rounded-[8px] border px-3 font-inter text-[12px] font-medium ${
                workflowFilter === st
                  ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
              }`}
            >
              {FEATURE_STATUS_LABELS[st]}
            </button>
          ),
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon="goals"
          title="No feature requests in this stage"
          description="User suggestions submitted privately from More -> Feature Requests appear here."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((fr) => {
            const currentStage = fr.featureStatus ?? "under_review";
            return (
              <Card key={fr.id} padding="lg" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.03em]">
                    {fr.title}
                  </h2>
                  <span className="rounded-[6px] border border-[var(--accent-mint)]/50 bg-[var(--accent-primary)]/15 px-2.5 py-0.5 font-inter text-[11px] font-semibold uppercase text-[var(--accent-mint)]">
                    {FEATURE_STATUS_LABELS[currentStage]}
                  </span>
                </div>
                <p className="font-inter text-[13px] leading-[1.6] text-[var(--text-primary)]">
                  {fr.message}
                </p>
                <SubmissionMetaFooter item={fr} dateFmt={dateFmt} tz={tz} />

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(
                    Object.keys(FEATURE_STATUS_LABELS) as FeatureRequestWorkflowStatus[]
                  ).map((stage) => (
                    <Button
                      key={stage}
                      type="button"
                      disabled={!hasPortalAccess}
                      variant={currentStage === stage ? "primary" : "secondary"}
                      className="min-h-[36px] px-3 py-1 text-[12px]"
                      onClick={() =>
                        adminTriageSupportSubmission({
                          actorAdminId: actorId,
                          submissionId: fr.id,
                          deviceId,
                          featureStatus: stage,
                          status:
                            stage === "released" || stage === "not_planned"
                              ? "resolved"
                              : "under_review",
                        })
                      }
                    >
                      {FEATURE_STATUS_LABELS[stage]}
                    </Button>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </Container>
  );
}
