"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState, type FormEvent } from "react";
import { APP_BUILD_INFO } from "@/core/config/app-build";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { FeatureFlagAudience } from "@/core/db/schema";
import { formatRegionalDate } from "@/core/domain/datetime";
import {
  groupClientErrorReports,
  serializeAuditLogsCsv,
} from "@/core/domain/admin";
import {
  captureClientErrorReport,
  publishAdminHelpArticle,
  publishAdminReleaseNote,
  retryQueuedOutboxOpsAdmin,
  setErrorGroupResolved,
  upsertAdminFeatureFlag,
  useAdminTelemetrySnapshot,
} from "@/core/repositories/admin-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { SyncStatusBadge } from "@/design-system/components/SyncStatusBadge";
import { AdminRbacBanner, useAdminActorContext } from "./AdminAccessBar";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ─── Feature Flags (`/admin/feature-flags`) ───────────────────────────────────

export function AdminFeatureFlagsView() {
  const { actorId, canMutatePrivileged, dateFmt, tz } = useAdminActorContext();
  const flags = useLiveQuery(
    () => getUlvenikDb().featureFlags.orderBy("updatedAtIso").reverse().toArray(),
    [],
  );

  const [keyInput, setKeyInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [descInput, setDescInput] = useState("");
  const [rolloutPercent, setRolloutPercent] = useState(100);
  const [audience, setAudience] = useState<FeatureFlagAudience>("beta_tester");
  const [enabledInput, setEnabledInput] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canMutatePrivileged) return;
    setError(null);
    setNotice(null);
    try {
      const saved = await upsertAdminFeatureFlag({
        actorAdminId: actorId,
        key: keyInput,
        name: nameInput,
        description: descInput,
        enabled: enabledInput,
        rolloutPercent,
        audience,
      });
      setKeyInput("");
      setNameInput("");
      setDescInput("");
      setNotice(`Saved feature flag "${saved.key}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save feature flag.");
    }
  };

  return (
    <Container preset="admin" className="space-y-6 pb-12">
      <AdminRbacBanner />
      <SectionHeader
        eyebrow="Admin • Runtime Releases"
        title="Feature Flags & Rollouts"
        subtitle="Control staged rollouts, Beta Tester cohorts, and Pack capabilities without redeploying."
      />

      <Card padding="lg" className="space-y-4">
        <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
          Create or Update Feature Flag
        </h2>
        {error ? (
          <p className="font-inter text-[13px] text-[var(--status-danger)]">{error}</p>
        ) : null}
        {notice ? (
          <p className="font-inter text-[13px] text-[var(--accent-mint)]">{notice}</p>
        ) : null}

        <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="flag-key"
              className="mb-1 block font-inter text-[12px] text-[var(--text-secondary)]"
            >
              Flag Key *
            </label>
            <input
              id="flag-key"
              type="text"
              required
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="e.g. offline_video_preload"
              className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-[13px]"
            />
          </div>
          <div>
            <label
              htmlFor="flag-name"
              className="mb-1 block font-inter text-[12px] text-[var(--text-secondary)]"
            >
              Display Name *
            </label>
            <input
              id="flag-name"
              type="text"
              required
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="e.g. Offline Video Preloading"
              className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="flag-desc"
              className="mb-1 block font-inter text-[12px] text-[var(--text-secondary)]"
            >
              Description
            </label>
            <input
              id="flag-desc"
              type="text"
              value={descInput}
              onChange={(e) => setDescInput(e.target.value)}
              placeholder="What this flag controls cleanly..."
              className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
            />
          </div>
          <div>
            <label
              htmlFor="flag-audience"
              className="mb-1 block font-inter text-[12px] text-[var(--text-secondary)]"
            >
              Target Audience
            </label>
            <select
              id="flag-audience"
              value={audience}
              onChange={(e) => setAudience(e.target.value as FeatureFlagAudience)}
              className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
            >
              <option value="all">All Users</option>
              <option value="beta_tester">Beta Testers</option>
              <option value="sport_pack">Sport Pack</option>
              <option value="trainer_pack">Trainer Pack</option>
              <option value="administrators">Administrators</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="flag-rollout"
              className="mb-1 block font-inter text-[12px] text-[var(--text-secondary)]"
            >
              Rollout Percentage ({rolloutPercent}%)
            </label>
            <input
              id="flag-rollout"
              type="range"
              min={0}
              max={100}
              step={5}
              value={rolloutPercent}
              onChange={(e) => setRolloutPercent(Number(e.target.value))}
              className="w-full accent-[var(--accent-primary)]"
            />
          </div>
          <label className="flex items-center gap-2 font-inter text-[13px]">
            <input
              type="checkbox"
              checked={enabledInput}
              onChange={(e) => setEnabledInput(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span>Enable immediately</span>
          </label>
          <div className="flex justify-end">
            <Button type="submit" disabled={!canMutatePrivileged}>
              Save Feature Flag
            </Button>
          </div>
        </form>
      </Card>

      {!flags || flags.length === 0 ? (
        <EmptyState
          icon="skills"
          title="No feature flags configured"
          description="Create runtime feature flags above to manage Beta cohorts and gradual rollouts without a new build."
        />
      ) : (
        <div className="space-y-2.5">
          {flags.map((flag) => (
            <Card
              key={flag.key}
              padding="md"
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.02em]">
                    {flag.name}
                  </p>
                  <span className="font-mono text-[11px] text-[var(--accent-mint)]">
                    {flag.key}
                  </span>
                  <span className="rounded-[6px] border border-[var(--border-hairline)] px-2 py-0.5 font-inter text-[10px] font-semibold uppercase">
                    {flag.audience} · {flag.rolloutPercent}%
                  </span>
                </div>
                {flag.description ? (
                  <p className="font-inter text-[12px] text-[var(--text-secondary)]">
                    {flag.description}
                  </p>
                ) : null}
                <p className="font-inter text-[11px] text-[var(--text-muted)]">
                  Updated {formatRegionalDate(flag.updatedAtIso, dateFmt, tz)} by{" "}
                  {flag.updatedByAdminId}
                </p>
              </div>
              <Button
                type="button"
                disabled={!canMutatePrivileged}
                variant={flag.enabled ? "primary" : "secondary"}
                className="min-h-[36px] px-4 py-1 text-[12px]"
                onClick={() =>
                  upsertAdminFeatureFlag({
                    actorAdminId: actorId,
                    key: flag.key,
                    name: flag.name,
                    description: flag.description,
                    enabled: !flag.enabled,
                    rolloutPercent: flag.rolloutPercent,
                    audience: flag.audience,
                  })
                }
              >
                {flag.enabled ? "Enabled" : "Disabled"}
              </Button>
            </Card>
          ))}
        </div>
      )}
    </Container>
  );
}

// ─── Releases & Help Publisher (`/admin/releases`) ────────────────────────────

export function AdminReleasesAndHelpView() {
  const { actorId, canMutatePrivileged, dateFmt, tz } = useAdminActorContext();
  const [tab, setTab] = useState<"releases" | "help">("releases");

  const releases = useLiveQuery(
    () =>
      getUlvenikDb()
        .adminReleaseNotes.orderBy("releaseDateIso")
        .reverse()
        .toArray(),
    [],
  );
  const articles = useLiveQuery(
    () =>
      getUlvenikDb()
        .adminHelpArticles.orderBy("updatedAtIso")
        .reverse()
        .toArray(),
    [],
  );

  const [version, setVersion] = useState("");
  const [summary, setSummary] = useState("");
  const [addedLines, setAddedLines] = useState("");
  const [improvedLines, setImprovedLines] = useState("");
  const [fixedLines, setFixedLines] = useState("");
  const [relNotice, setRelNotice] = useState<string | null>(null);

  const [artCategory, setArtCategory] = useState("Dogs & Profiles");
  const [artTitle, setArtTitle] = useState("");
  const [artSummary, setArtSummary] = useState("");
  const [artSteps, setArtSteps] = useState("");
  const [artNotice, setArtNotice] = useState<string | null>(null);

  const handlePublishRelease = async (e: FormEvent) => {
    e.preventDefault();
    if (!canMutatePrivileged) return;
    const saved = await publishAdminReleaseNote({
      actorAdminId: actorId,
      version,
      buildNumber: APP_BUILD_INFO.buildNumber,
      releaseDateIso: new Date().toISOString().slice(0, 10),
      summary,
      added: addedLines.split("\n"),
      improved: improvedLines.split("\n"),
      fixed: fixedLines.split("\n"),
      isPublished: true,
    });
    setVersion("");
    setSummary("");
    setAddedLines("");
    setImprovedLines("");
    setFixedLines("");
    setRelNotice(`Published release notes v${saved.version} to What's New.`);
  };

  const handlePublishArticle = async (e: FormEvent) => {
    e.preventDefault();
    if (!canMutatePrivileged) return;
    const saved = await publishAdminHelpArticle({
      actorAdminId: actorId,
      category: artCategory,
      title: artTitle,
      summary: artSummary,
      steps: artSteps.split("\n"),
      isPublished: true,
    });
    setArtTitle("");
    setArtSummary("");
    setArtSteps("");
    setArtNotice(`Published Help Centre guide "${saved.title}".`);
  };

  return (
    <Container preset="admin" className="space-y-6 pb-12">
      <AdminRbacBanner />
      <SectionHeader
        eyebrow="Admin • Publishing"
        title="Release Notes & Help Content"
        subtitle="Publish updates straight into More -> What's New and More -> Help Centre."
      />

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("releases")}
          className={`min-h-[38px] rounded-[10px] border px-4 font-inter text-[13px] font-medium ${
            tab === "releases"
              ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
          }`}
        >
          Release Notes ({releases?.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setTab("help")}
          className={`min-h-[38px] rounded-[10px] border px-4 font-inter text-[13px] font-medium ${
            tab === "help"
              ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
          }`}
        >
          Help Centre Guides ({articles?.length ?? 0})
        </button>
      </div>

      {tab === "releases" ? (
        <div className="space-y-4">
          <Card padding="lg" className="space-y-4">
            <h2 className="font-barlow text-[20px] font-bold uppercase">
              Publish Release Note
            </h2>
            {relNotice ? (
              <p className="font-inter text-[13px] text-[var(--accent-mint)]">
                {relNotice}
              </p>
            ) : null}
            <form onSubmit={handlePublishRelease} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  aria-label="Version number"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  placeholder="Version (e.g. 0.2.0)"
                  className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                />
                <input
                  type="text"
                  required
                  aria-label="Release summary"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Release summary..."
                  className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <textarea
                  rows={3}
                  aria-label="Added items (one per line)"
                  value={addedLines}
                  onChange={(e) => setAddedLines(e.target.value)}
                  placeholder="Added (one bullet per line)"
                  className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-inter text-[13px]"
                />
                <textarea
                  rows={3}
                  aria-label="Improved items (one per line)"
                  value={improvedLines}
                  onChange={(e) => setImprovedLines(e.target.value)}
                  placeholder="Improved (one bullet per line)"
                  className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-inter text-[13px]"
                />
                <textarea
                  rows={3}
                  aria-label="Fixed items (one per line)"
                  value={fixedLines}
                  onChange={(e) => setFixedLines(e.target.value)}
                  placeholder="Fixed (one bullet per line)"
                  className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-inter text-[13px]"
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={!canMutatePrivileged}>
                  Publish to What&apos;s New
                </Button>
              </div>
            </form>
          </Card>

          {(releases ?? []).map((rel) => (
            <Card key={rel.id} padding="md" className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-barlow text-[18px] font-bold uppercase">
                  Version {rel.version}
                </p>
                <span className="font-inter text-[11px] text-[var(--accent-mint)]">
                  {rel.isPublished ? "Published" : "Draft"} ·{" "}
                  {formatRegionalDate(rel.releaseDateIso, dateFmt, tz)}
                </span>
              </div>
              <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                {rel.summary}
              </p>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <Card padding="lg" className="space-y-4">
            <h2 className="font-barlow text-[20px] font-bold uppercase">
              Publish Help Centre Article
            </h2>
            {artNotice ? (
              <p className="font-inter text-[13px] text-[var(--accent-mint)]">
                {artNotice}
              </p>
            ) : null}
            <form onSubmit={handlePublishArticle} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  aria-label="Article category"
                  value={artCategory}
                  onChange={(e) => setArtCategory(e.target.value)}
                  placeholder="Category"
                  className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                />
                <input
                  type="text"
                  required
                  aria-label="Article title"
                  value={artTitle}
                  onChange={(e) => setArtTitle(e.target.value)}
                  placeholder="Guide title..."
                  className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                />
              </div>
              <input
                type="text"
                required
                aria-label="Article summary"
                value={artSummary}
                onChange={(e) => setArtSummary(e.target.value)}
                placeholder="One-sentence overview..."
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
              />
              <textarea
                rows={3}
                aria-label="Step-by-step instructions"
                value={artSteps}
                onChange={(e) => setArtSteps(e.target.value)}
                placeholder="Steps (one step per line)..."
                className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-inter text-[13px]"
              />
              <div className="flex justify-end">
                <Button type="submit" disabled={!canMutatePrivileged}>
                  Publish Help Article
                </Button>
              </div>
            </form>
          </Card>

          {(articles ?? []).map((art) => (
            <Card key={art.id} padding="md" className="space-y-1">
              <p className="font-inter text-[11px] uppercase text-[var(--accent-mint)]">
                {art.category}
              </p>
              <p className="font-barlow text-[18px] font-bold uppercase">
                {art.title}
              </p>
              <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                {art.summary}
              </p>
            </Card>
          ))}
        </div>
      )}
    </Container>
  );
}

// ─── Monitoring & Grouped Diagnostics (`/admin/monitoring`) ────────────────────

export function AdminMonitoringView() {
  const { actorId, hasPortalAccess, canMutatePrivileged, dateFmt, tz } =
    useAdminActorContext();
  const telemetry = useAdminTelemetrySnapshot();
  const errorReports = useLiveQuery(
    () =>
      getUlvenikDb()
        .clientErrorReports.orderBy("occurredAtIso")
        .reverse()
        .toArray(),
    [],
  );
  const outboxItems = useLiveQuery(
    () => getUlvenikDb().syncOutbox.toArray(),
    [],
  );
  const [notice, setNotice] = useState<string | null>(null);

  const groupedErrors = useMemo(
    () => groupClientErrorReports(errorReports ?? []),
    [errorReports],
  );

  return (
    <Container preset="admin" className="space-y-6 pb-12">
      <AdminRbacBanner />
      <SectionHeader
        eyebrow="Admin • Telemetry & Health"
        title="System Monitoring & Sync"
        subtitle="Factual IndexedDB outbox queue lengths, media storage footprint, and grouped client error diagnostics."
      />

      {notice ? (
        <Card padding="md" className="border-[var(--accent-mint)]/50">
          <p className="font-inter text-[13px] text-[var(--accent-mint)]">{notice}</p>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card padding="md" className="space-y-1">
          <p className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
            Sync Outbox Queue
          </p>
          <p className="font-barlow text-[26px] font-bold">
            {telemetry?.outboxPending ?? 0} pending
          </p>
          <p className="font-inter text-[12px] text-[var(--text-secondary)]">
            Failed / Retry: {telemetry?.outboxFailedOrRetry ?? 0} · Total logged: {outboxItems?.length ?? 0}
          </p>
        </Card>
        <Card padding="md" className="space-y-1">
          <p className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
            IndexedDB Media Storage
          </p>
          <p className="font-barlow text-[26px] font-bold">
            {formatBytes(telemetry?.mediaBytes ?? 0)}
          </p>
          <p className="font-inter text-[12px] text-[var(--text-secondary)]">
            Across {telemetry?.mediaCount ?? 0} media record(s)
          </p>
        </Card>
        <Card padding="md" className="space-y-2">
          <p className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
            Connection &amp; Actions
          </p>
          <SyncStatusBadge />
          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              disabled={!hasPortalAccess}
              className="min-h-[36px] px-3 py-1 text-[12px]"
              onClick={async () => {
                const count = await retryQueuedOutboxOpsAdmin({
                  actorAdminId: actorId,
                });
                setNotice(`Triggered retry scheduling on ${count} outbox item(s).`);
              }}
            >
              Retry Outbox Queue
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={!hasPortalAccess}
              className="min-h-[36px] px-3 py-1 text-[12px]"
              onClick={async () => {
                await captureClientErrorReport({
                  errorIdentifier: "ERR_DIAGNOSTIC_CHECK",
                  fingerprint: "diagnostic.sync.probe",
                  message: "Diagnostic verification event captured by operator.",
                  stackTrace: "at AdminMonitoringView (diagnostic probe)",
                });
                setNotice("Captured grouped diagnostic error report.");
              }}
            >
              Capture Diagnostic Event
            </Button>
          </div>
        </Card>
      </div>

      {/* Grouped Errors */}
      <div className="space-y-3">
        <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
          Grouped Error Reports ({groupedErrors.length})
        </h2>

        {groupedErrors.length === 0 ? (
          <EmptyState
            icon="training_time"
            title="Zero client errors captured"
            description="Unexpected runtime errors or sync exceptions group cleanly by fingerprint here without exposing personal training data."
          />
        ) : (
          groupedErrors.map((grp) => (
            <Card key={grp.fingerprint} padding="md" className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[13px] font-bold text-[var(--status-danger)]">
                      {grp.errorIdentifier}
                    </span>
                    <span className="rounded-[6px] border border-[var(--border-hairline)] px-2 py-0.5 font-inter text-[11px]">
                      {grp.count} occurrence{grp.count === 1 ? "" : "s"}
                    </span>
                    <span className="rounded-[6px] border border-[var(--border-hairline)] px-2 py-0.5 font-inter text-[11px]">
                      {grp.unresolvedCount > 0 ? "Open" : "Resolved"}
                    </span>
                  </div>
                  <p className="mt-1 font-inter text-[13px] text-[var(--text-primary)]">
                    {grp.sampleMessage}
                  </p>
                  <p className="font-inter text-[11px] text-[var(--text-muted)]">
                    Versions: {grp.affectedVersions.join(", ")} · Latest{" "}
                    {formatRegionalDate(grp.latestOccurredAtIso, dateFmt, tz)}
                  </p>
                </div>
                <Button
                  type="button"
                  disabled={!canMutatePrivileged}
                  variant={grp.unresolvedCount > 0 ? "primary" : "secondary"}
                  className="min-h-[36px] px-3.5 py-1 text-[12px]"
                  onClick={() =>
                    setErrorGroupResolved({
                      actorAdminId: actorId,
                      fingerprint: grp.fingerprint,
                      resolved: grp.unresolvedCount > 0,
                    })
                  }
                >
                  {grp.unresolvedCount > 0 ? "Resolve Group" : "Reopen"}
                </Button>
              </div>
              {grp.latestStackTrace ? (
                <pre className="overflow-x-auto rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
                  {grp.latestStackTrace}
                </pre>
              ) : null}
            </Card>
          ))
        )}
      </div>
    </Container>
  );
}

// ─── Read-Only Audit Log (`/admin/audit-logs`) ────────────────────────────────

export function AdminAuditLogsView() {
  const { dateFmt, tz } = useAdminActorContext();
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");

  const logs = useLiveQuery(
    () => getUlvenikDb().auditLogs.orderBy("timestamp").reverse().toArray(),
    [],
  );

  const actionTypes = useMemo(() => {
    const set = new Set((logs ?? []).map((l) => l.actionType));
    return ["all", ...Array.from(set).sort()];
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (logs ?? []).filter((l) => {
      if (actionFilter !== "all" && l.actionType !== actionFilter) return false;
      if (!q) return true;
      return (
        l.actionType.toLowerCase().includes(q) ||
        l.responsibleAdminId.toLowerCase().includes(q) ||
        l.targetId.toLowerCase().includes(q) ||
        l.metadataSummary.toLowerCase().includes(q)
      );
    });
  }, [logs, search, actionFilter]);

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <Container preset="admin" className="space-y-6 pb-12">
      <AdminRbacBanner />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SectionHeader
          eyebrow="Admin • Compliance"
          title="Read-Only Security Audit Log"
          subtitle="Immutable append-only record of role changes, pack overrides, redeem grants, feature flags, and triage operations."
        />
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={filtered.length === 0}
            className="min-h-[38px] px-3.5 py-1 text-[12px]"
            onClick={() =>
              downloadFile(
                serializeAuditLogsCsv(filtered),
                `ulvenik_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`,
                "text/csv",
              )
            }
          >
            Export CSV
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={filtered.length === 0}
            className="min-h-[38px] px-3.5 py-1 text-[12px]"
            onClick={() =>
              downloadFile(
                JSON.stringify(filtered, null, 2),
                `ulvenik_audit_logs_${new Date().toISOString().slice(0, 10)}.json`,
                "application/json",
              )
            }
          >
            Export JSON
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          aria-label="Search audit logs"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search admin ID, target ID, or action summary..."
          className="min-h-[42px] min-w-[220px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px]"
        />
        <select
          aria-label="Filter action type"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
        >
          {actionTypes.map((type) => (
            <option key={type} value={type}>
              {type === "all" ? "All Action Types" : type}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon="history"
          title="No audit events recorded"
          description="Every administrative mutation automatically records an immutable, non-deletable audit entry here."
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((entry) => (
            <Card key={entry.id} padding="md" className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[12px] font-bold text-[var(--accent-mint)]">
                  {entry.actionType}
                </span>
                <span className="font-inter text-[11px] text-[var(--text-muted)]">
                  {formatRegionalDate(entry.timestamp, dateFmt, tz)} · {entry.timestamp.slice(11, 19)} UTC
                </span>
              </div>
              <p className="font-inter text-[13px] text-[var(--text-primary)]">
                {entry.metadataSummary}
              </p>
              <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                Admin: {entry.responsibleAdminId} · Target: {entry.targetId}
              </p>
              {entry.beforeSnapshot || entry.afterSnapshot ? (
                <div className="grid grid-cols-1 gap-2 pt-1 font-mono text-[11px] sm:grid-cols-2">
                  {entry.beforeSnapshot ? (
                    <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 text-[var(--text-muted)]">
                      Before: {entry.beforeSnapshot}
                    </div>
                  ) : null}
                  {entry.afterSnapshot ? (
                    <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 text-[var(--accent-mint)]">
                      After: {entry.afterSnapshot}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </Container>
  );
}
