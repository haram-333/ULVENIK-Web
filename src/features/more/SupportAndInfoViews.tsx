"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import {
  APP_BUILD_INFO,
  APP_RELEASE_NOTES,
  OPEN_SOURCE_LICENCES,
} from "@/core/config/app-build";
import { APP_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import { formatRegionalDate } from "@/core/domain/datetime";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import {
  collectSafeDeviceDetailsPreview,
  setHelpArticleHelpfulFeedback,
  submitSupportOrFeatureEntry,
} from "@/core/repositories/libraries-support-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { useUlvenikTranslations } from "@/features/i18n/useTranslation";
import { useHasMounted } from "./useHasMounted";

function SupportHeader({
  eyebrow,
  title,
  backHref = APP_ROUTES.moreSupport,
}: {
  eyebrow: string;
  title: string;
  backHref?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <Link
        href={backHref as Route}
        aria-label="Back"
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] transition-colors hover:border-[var(--accent-moss)]"
      >
        <UlvenikIcon action="action.back" size={18} />
      </Link>
      <div>
        <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-mint)]">
          {eyebrow}
        </p>
        <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
          {title}
        </h1>
      </div>
    </div>
  );
}

// ─── Help & Support Hub (`/more/support`) ─────────────────────────────────────

export function HelpAndSupportHubView() {
  const { dict } = useUlvenikTranslations();

  const links: ReadonlyArray<{
    readonly title: string;
    readonly subtitle: string;
    readonly href: string;
  }> = [
    {
      title: "Help Centre",
      subtitle: "Guides covering dogs, sessions, S&C, packs, sync & offline storage.",
      href: APP_ROUTES.moreHelpCentre,
    },
    {
      title: "Contact Support",
      subtitle: "Tell us what you need help with",
      href: APP_ROUTES.moreContactSupport,
    },
    {
      title: "Report a Bug",
      subtitle: "Tell us what went wrong so we can investigate",
      href: APP_ROUTES.moreReportBug,
    },
    {
      title: dict.featureRequestsTitle,
      subtitle: "Suggest a feature",
      href: APP_ROUTES.moreFeatureRequests,
    },
  ];

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <SupportHeader
        eyebrow={dict.groupSupport}
        title={dict.helpSupportTitle}
        backHref={APP_ROUTES.more}
      />

      <div className="space-y-3">
        {links.map((item) => (
          <Link key={item.href} href={item.href as Route} className="block">
            <Card
              interactive
              padding="md"
              className="flex items-center justify-between gap-3"
            >
              <div>
                <p className="font-barlow text-[19px] font-bold uppercase tracking-[0.03em]">
                  {item.title}
                </p>
                <p className="mt-0.5 font-inter text-[13px] text-[var(--text-secondary)]">
                  {item.subtitle}
                </p>
              </div>
              <UlvenikIcon
                action="action.details"
                size={16}
                className="shrink-0 text-[var(--text-muted)]"
              />
            </Card>
          </Link>
        ))}
      </div>

      <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
            Direct Support Email
          </p>
          <p className="font-inter text-[12px] text-[var(--text-muted)]">
            {APP_BUILD_INFO.supportEmail}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 font-inter text-[12px] text-[var(--accent-mint)]">
          <Link href={APP_ROUTES.about} className="hover:underline">
            {dict.aboutTitle}
          </Link>
          <Link href={APP_ROUTES.privacy} className="hover:underline">
            Privacy Policy
          </Link>
          <Link href={APP_ROUTES.terms} className="hover:underline">
            Terms &amp; Conditions
          </Link>
        </div>
      </Card>
    </Container>
  );
}

// ─── Help Centre (`/more/support/help`) ───────────────────────────────────────

interface HelpArticle {
  readonly id: string;
  readonly category: string;
  readonly title: string;
  readonly summary: string;
  readonly steps: readonly string[];
}

const HELP_ARTICLES: readonly HelpArticle[] = [
  {
    id: "dogs-add-edit",
    category: "Dogs & Profiles",
    title: "Adding dogs and managing My Dogs vs Client Dogs",
    summary:
      "Every personal dog belongs in My Dogs, while client-owned dogs appear separately when Trainer Pack is active.",
    steps: [
      "Open the Dogs tab and choose New Dog.",
      "Fill in the dog's name, breed, and optional birth date or weight baseline.",
      "Trainer Pack users keep Client Dogs cleanly separated inside Trainer Workspace -> My Clients.",
    ],
  },
  {
    id: "training-sc-logging",
    category: "Training & S&C",
    title: "Recording Training, Strength & Conditioning, and Sport sessions",
    summary:
      "Log skills, exercises, duration, custom Rewards, and custom Equipment from the Training tab or any dog profile.",
    steps: [
      "Start a session from Training or a Dog Profile and attach custom Rewards or Equipment created in your libraries.",
      "With Sport Pack active, assign one session to multiple sports — dog-wide totals count each session once without double-counting.",
    ],
  },
  {
    id: "offline-sync-storage",
    category: "Sync & Offline",
    title: "How offline-first persistence works in Ulvenik",
    summary:
      "Your logs, drafts, and media save locally in IndexedDB first so spotty field reception never loses a session.",
    steps: [
      "Inspect pending changes and local media footprint under More -> Storage & Sync.",
      "Use Sync Now when connected or Clear Temporary Files to clean stale form drafts safely without touching originals.",
    ],
  },
  {
    id: "regional-units-tz",
    category: "Account & Settings",
    title: "Formatting units, dates, languages, and DST time zones safely",
    summary:
      "Changing Regional Preferences updates how values are presented across the app without modifying historical numbers.",
    steps: [
      "Visit More -> Regional Preferences to set Country, Language, Time Zone, Date/Time format, or Custom Units.",
      "Toggle Arabic to inspect full RTL workspace layout mirroring.",
    ],
  },
  {
    id: "packs-subscription",
    category: "Packs & Billing",
    title: "Understanding Core, Sport Pack, and Trainer Pack",
    summary:
      "Core covers unlimited My Dogs, Training, S&C, Health, Goals, Timeline, Calendar & Media.",
    steps: [
      "Sport Pack unlocks Dog Sport tabs, multi-sport session attribution, Sport Progress, and Competitions.",
      "Trainer Pack adds My Clients, Trainer Profile, Client Dogs, Homework, Private Notes, and Share-Safe Reports.",
    ],
  },
];

export function HelpCentreView() {
  const accountCtx = useActiveAccountContext();
  const { dict } = useUlvenikTranslations();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [expandedId, setExpandedId] = useState<string | null>(HELP_ARTICLES[0].id);
  const [savedIds, setSavedIds] = useState<string[]>([]);

  const toggleSavedArticle = (id: string) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const publishedAdminArticles = useLiveQuery(
    () =>
      getUlvenikDb()
        .adminHelpArticles.filter((a) => a.isPublished)
        .toArray(),
    [],
  );

  const allArticles = useMemo<readonly HelpArticle[]>(() => {
    const dynamicArticles: HelpArticle[] = (publishedAdminArticles ?? [])
      .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso))
      .map((a) => ({
        id: a.id,
        category: a.category,
        title: a.title,
        summary: a.summary,
        steps: a.steps,
      }));
    return [...dynamicArticles, ...HELP_ARTICLES];
  }, [publishedAdminArticles]);

  const feedbackRows = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const list = await db.helpFeedback
      .where("ownerUserId")
      .equals(accountCtx.ownerUserId)
      .toArray();
    return new Map(list.map((f) => [f.articleId, f.helpful]));
  }, [accountCtx.ownerUserId]);

  const categories = useMemo(
    () => ["All", ...new Set(allArticles.map((a) => a.category))],
    [allArticles],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allArticles.filter((a) => {
      if (category !== "All" && a.category !== category) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.steps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [allArticles, search, category]);

  const savedArticles = useMemo(
    () => allArticles.filter((a) => savedIds.includes(a.id)),
    [allArticles, savedIds],
  );

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <SupportHeader eyebrow={dict.helpSupportTitle} title="Help Centre" />

      <div className="space-y-3">
        <input
          type="search"
          aria-label="Search Help Centre"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search help guides..."
          className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none"
        />

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[34px] rounded-[8px] border px-3 font-inter text-[12px] font-medium ${
                category === cat
                  ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="px-1 font-barlow text-[15px] font-bold uppercase tracking-[0.1em] text-[var(--text-muted)]">
          Saved Articles
        </h2>
        {savedArticles.length === 0 ? (
          <Card padding="md" className="text-center">
            <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.03em]">
              No Saved Articles Yet
            </p>
            <p className="mt-1 font-inter text-[13px] text-[var(--text-muted)]">
              Save guides you want to revisit quickly here.
            </p>
          </Card>
        ) : (
          <div className="space-y-2">
            {savedArticles.map((art) => (
              <Card
                key={`saved-${art.id}`}
                padding="md"
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(art.id)}
                  className="min-w-0 flex-1 text-start"
                >
                  <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                    {art.category}
                  </p>
                  <p className="font-barlow text-[17px] font-bold uppercase tracking-[0.02em]">
                    {art.title}
                  </p>
                </button>
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-[34px] px-3 py-1 text-[12px]"
                  onClick={() => toggleSavedArticle(art.id)}
                >
                  Remove
                </Button>
              </Card>
            ))}
          </div>
        )}
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          icon="goals"
          title="No matching articles"
          description="Try another keyword or reach out directly through Contact Support."
          action={
            <Link href={APP_ROUTES.moreContactSupport}>
              <Button className="min-h-[38px] px-4 py-1.5 text-[13px]">
                Contact Support
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((art) => {
            const expanded = expandedId === art.id;
            const helpfulVote = feedbackRows?.get(art.id);
            return (
              <Card key={art.id} padding="md" className="space-y-3">
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : art.id)}
                  className="flex w-full items-start justify-between gap-3 text-start"
                >
                  <div>
                    <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                      {art.category}
                    </p>
                    <h2 className="mt-0.5 font-barlow text-[19px] font-bold uppercase tracking-[0.02em]">
                      {art.title}
                    </h2>
                    <p className="mt-1 font-inter text-[13px] text-[var(--text-secondary)]">
                      {art.summary}
                    </p>
                  </div>
                  <span className="font-inter text-[12px] text-[var(--text-muted)]">
                    {expanded ? "Hide" : "Read"}
                  </span>
                </button>

                {expanded ? (
                  <div className="space-y-3 border-t border-[var(--border-hairline)] pt-3">
                    <ol className="list-decimal space-y-1.5 ps-5 font-inter text-[13px] leading-[1.6] text-[var(--text-primary)]">
                      {art.steps.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ol>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="font-inter text-[12px] text-[var(--text-muted)]">
                        {helpfulVote === undefined
                          ? "Was this helpful?"
                          : helpfulVote
                            ? "Thanks for your feedback."
                            : "Feedback noted — reach out if you need direct help."}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          className="min-h-[36px] px-3.5 py-1 text-[12px]"
                          variant={savedIds.includes(art.id) ? "primary" : "secondary"}
                          onClick={() => toggleSavedArticle(art.id)}
                        >
                          {savedIds.includes(art.id) ? "Saved" : "Save Article"}
                        </Button>
                        <Button
                          type="button"
                          className="min-h-[36px] px-3.5 py-1 text-[12px]"
                          variant={helpfulVote === true ? "primary" : "secondary"}
                          onClick={() =>
                            setHelpArticleHelpfulFeedback({
                              articleId: art.id,
                              ownerUserId: accountCtx.ownerUserId,
                              helpful: true,
                            })
                          }
                        >
                          Yes
                        </Button>
                        <Button
                          type="button"
                          className="min-h-[36px] px-3.5 py-1 text-[12px]"
                          variant={helpfulVote === false ? "primary" : "secondary"}
                          onClick={() =>
                            setHelpArticleHelpfulFeedback({
                              articleId: art.id,
                              ownerUserId: accountCtx.ownerUserId,
                              helpful: false,
                            })
                          }
                        >
                          No
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-inter text-[13px] text-[var(--text-secondary)]">
          Still need help?
        </p>
        <Link href={APP_ROUTES.moreContactSupport}>
          <Button
            variant="secondary"
            className="min-h-[38px] px-4 py-1.5 text-[13px]"
          >
            Contact Support
          </Button>
        </Link>
      </Card>
    </Container>
  );
}

// ─── Contact Support (`/more/support/contact`) ────────────────────────────────

export function ContactSupportView() {
  const accountCtx = useActiveAccountContext();
  const { dict, languageCode } = useUlvenikTranslations();

  const [category, setCategory] = useState("General Enquiry");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [replyEmailDraft, setReplyEmailDraft] = useState<string | null>(null);
  const replyEmail = replyEmailDraft ?? accountCtx.account?.email ?? "";
  const [attachments, setAttachments] = useState<string[]>([]);
  const [includeDetails, setIncludeDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const mounted = useHasMounted();
  const previewText = useMemo(
    () => (mounted ? collectSafeDeviceDetailsPreview(languageCode) : ""),
    [mounted, languageCode],
  );

  const handleFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? [...e.target.files] : [];
    e.target.value = "";
    if (files.length === 0) return;
    setAttachments((prev) => [...prev, ...files.map((f) => f.name)]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSubmittedRef(null);
    try {
      const saved = await submitSupportOrFeatureEntry(
        { ownerUserId: accountCtx.ownerUserId, deviceId: accountCtx.deviceId },
        {
          kind: "contact_support",
          category,
          title,
          message,
          replyEmail,
          includeDeviceDetails: includeDetails,
          deviceDetailsSummary: includeDetails ? previewText : null,
          attachmentNames: attachments,
        },
      );
      setTitle("");
      setMessage("");
      setAttachments([]);
      setSubmittedRef(saved.id.slice(0, 8).toUpperCase());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send support message.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <SupportHeader eyebrow={dict.helpSupportTitle} title="Contact Support" />

      <p className="font-inter text-[14px] text-[var(--text-secondary)]">
        Tell us what you need help with
      </p>

      {submittedRef ? (
        <Card padding="lg" className="border-[var(--accent-mint)]/60 space-y-1.5">
          <p className="font-barlow text-[20px] font-bold uppercase text-[var(--accent-mint)]">
            Support Request Saved (#{submittedRef})
          </p>
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Your message has been logged in this workspace. Replies will use{" "}
            {replyEmail} or {APP_BUILD_INFO.supportEmail}.
          </p>
        </Card>
      ) : null}

      <Card padding="lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <p className="font-inter text-[13px] text-[var(--status-danger)]">
              {error}
            </p>
          ) : null}

          <div>
            <label
              htmlFor="support-category"
              className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Topic
            </label>
            <select
              id="support-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-[44px] w-full truncate rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pe-8 ps-3 font-inter text-[14px] text-[var(--text-primary)]"
            >
              <option>General Enquiry</option>
              <option>Account &amp; Sign-In</option>
              <option>Membership &amp; Billing</option>
              <option>Backup, Sync &amp; Offline Access</option>
              <option>Training &amp; Strength and Conditioning</option>
              <option>Health Records &amp; Reminders</option>
              <option>Calendar &amp; Notifications</option>
              <option>Media &amp; Documents</option>
              <option>Sport Pack</option>
              <option>Trainer Pack</option>
              <option>Privacy, Security &amp; Data Export</option>
              <option>Other</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="support-subject"
              className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Subject *
            </label>
            <input
              id="support-subject"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="support-reply-email"
              className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Reply Email *
            </label>
            <input
              id="support-reply-email"
              type="email"
              required
              value={replyEmail}
              onChange={(e) => setReplyEmailDraft(e.target.value)}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="support-message"
              className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Message *
            </label>
            <textarea
              id="support-message"
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 py-2 font-inter text-[13px] font-medium hover:border-[var(--accent-moss)]">
              <span>Attach Screenshot or File (Optional)</span>
              <input
                type="file"
                multiple
                onChange={handleFiles}
                className="sr-only"
              />
            </label>
            {attachments.length > 0 ? (
              <ul className="space-y-1 font-inter text-[12px] text-[var(--text-secondary)]">
                {attachments.map((name, idx) => (
                  <li key={`${name}-${idx}`} className="flex items-center gap-2">
                    <span>{name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-[var(--status-danger)] hover:underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
                  Include Device Details (Optional)
                </p>
                <p className="font-inter text-[11px] text-[var(--text-muted)]">
                  Adds version, platform, viewport &amp; language only. Never includes private notes or passwords.
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Include Device Details"
                checked={includeDetails}
                onChange={(e) => setIncludeDetails(e.target.checked)}
                className="h-5 w-5 accent-[var(--accent-primary)]"
              />
            </div>
            {includeDetails ? (
              <p className="font-mono text-[11px] text-[var(--accent-mint)]">
                {previewText}
              </p>
            ) : null}
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>
              {busy ? "Sending..." : dict.send}
            </Button>
          </div>
        </form>
      </Card>
    </Container>
  );
}

// ─── Report a Bug (`/more/support/bug`) ───────────────────────────────────────

export function ReportBugView() {
  const accountCtx = useActiveAccountContext();
  const { dict, languageCode } = useUlvenikTranslations();

  const [category, setCategory] = useState("App Error / Unexpected Behaviour");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [steps, setSteps] = useState("");
  const [attachments, setAttachments] = useState<string[]>([]);
  const [includeDetails, setIncludeDetails] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const mounted = useHasMounted();
  const previewText = useMemo(
    () => (mounted ? collectSafeDeviceDetailsPreview(languageCode) : ""),
    [mounted, languageCode],
  );

  const handleFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? [...e.target.files] : [];
    e.target.value = "";
    if (files.length === 0) return;
    setAttachments((prev) => [...prev, ...files.map((f) => f.name)]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSubmittedRef(null);
    try {
      const saved = await submitSupportOrFeatureEntry(
        { ownerUserId: accountCtx.ownerUserId, deviceId: accountCtx.deviceId },
        {
          kind: "bug_report",
          category,
          title,
          message,
          stepsToReproduce: steps || null,
          includeDeviceDetails: includeDetails,
          deviceDetailsSummary: includeDetails ? previewText : null,
          attachmentNames: attachments,
        },
      );
      setTitle("");
      setMessage("");
      setSteps("");
      setAttachments([]);
      setSubmittedRef(saved.id.slice(0, 8).toUpperCase());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save bug report.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <SupportHeader eyebrow={dict.helpSupportTitle} title="Report a Bug" />

      <p className="font-inter text-[14px] text-[var(--text-secondary)]">
        Tell us what went wrong so we can investigate
      </p>

      {submittedRef ? (
        <Card padding="lg" className="border-[var(--accent-mint)]/60 space-y-1.5">
          <p className="font-barlow text-[20px] font-bold uppercase text-[var(--accent-mint)]">
            Bug Report Recorded (#{submittedRef})
          </p>
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Thank you. Your report details have been saved cleanly.
          </p>
        </Card>
      ) : null}

      <Card padding="lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <p className="font-inter text-[13px] text-[var(--status-danger)]">
              {error}
            </p>
          ) : null}

          <div>
            <label
              htmlFor="bug-category"
              className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Issue Area
            </label>
            <select
              id="bug-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-[44px] w-full truncate rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pe-8 ps-3 font-inter text-[14px] text-[var(--text-primary)]"
            >
              <option>App Error / Unexpected Behaviour</option>
              <option>Sync / Offline Storage</option>
              <option>Layout / Display</option>
              <option>Timer / Media</option>
              <option>Notifications</option>
              <option>Other</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="bug-title"
              className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Summary *
            </label>
            <input
              id="bug-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="bug-description"
              className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
            >
              What happened? *
            </label>
            <textarea
              id="bug-description"
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="bug-steps"
              className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Steps to Reproduce (Optional)
            </label>
            <textarea
              id="bug-steps"
              rows={3}
              value={steps}
              onChange={(e) => setSteps(e.target.value)}
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 py-2 font-inter text-[13px] font-medium hover:border-[var(--accent-moss)]">
              <span>Attach Screenshot (Optional)</span>
              <input
                type="file"
                multiple
                onChange={handleFiles}
                className="sr-only"
              />
            </label>
            {attachments.length > 0 ? (
              <ul className="space-y-1 font-inter text-[12px] text-[var(--text-secondary)]">
                {attachments.map((name, idx) => (
                  <li key={`${name}-${idx}`} className="flex items-center gap-2">
                    <span>{name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-[var(--status-danger)] hover:underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-inter text-[13px] font-medium text-[var(--text-primary)]">
                  Include Device Details (Optional)
                </p>
                <p className="font-inter text-[11px] text-[var(--text-muted)]">
                  Safe build &amp; viewport diagnostics only — private notes and account keys are never attached.
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Include Device Details"
                checked={includeDetails}
                onChange={(e) => setIncludeDetails(e.target.checked)}
                className="h-5 w-5 accent-[var(--accent-primary)]"
              />
            </div>
            {includeDetails ? (
              <p className="font-mono text-[11px] text-[var(--accent-mint)]">
                {previewText}
              </p>
            ) : null}
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>
              {busy ? "Sending..." : "Send Report"}
            </Button>
          </div>
        </form>
      </Card>
    </Container>
  );
}

// ─── Feature Requests (Private Suggest + My Requests, Zero Fake Voting) ────────

export function FeatureRequestsView() {
  const accountCtx = useActiveAccountContext();
  const { dict } = useUlvenikTranslations();

  const [tab, setTab] = useState<"suggest" | "mine">("suggest");
  const [category, setCategory] = useState("Training");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [useCase, setUseCase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const myRequests = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const list = await db.supportSubmissions
      .filter(
        (s) =>
          !s.isDeleted &&
          s.ownerUserId === accountCtx.ownerUserId &&
          s.kind === "feature_request",
      )
      .toArray();
    return list.sort((a, b) => b.submittedAtIso.localeCompare(a.submittedAtIso));
  }, [accountCtx.ownerUserId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await submitSupportOrFeatureEntry(
        { ownerUserId: accountCtx.ownerUserId, deviceId: accountCtx.deviceId },
        {
          kind: "feature_request",
          category,
          title,
          message,
          stepsToReproduce: useCase || null,
          includeDeviceDetails: false,
        },
      );
      setTitle("");
      setMessage("");
      setUseCase("");
      setNotice("Suggestion submitted to your private request list.");
      setTab("mine");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit suggestion.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <SupportHeader
        eyebrow={dict.helpSupportTitle}
        title={dict.featureRequestsTitle}
      />

      <p className="font-inter text-[14px] text-[var(--text-secondary)]">
        Suggest a feature
      </p>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("suggest")}
          className={`min-h-[38px] rounded-[10px] border px-3.5 font-inter text-[13px] font-medium ${
            tab === "suggest"
              ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
          }`}
        >
          Suggest a Feature
        </button>
        <button
          type="button"
          onClick={() => setTab("mine")}
          className={`min-h-[38px] rounded-[10px] border px-3.5 font-inter text-[13px] font-medium ${
            tab === "mine"
              ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
          }`}
        >
          My Requests ({myRequests?.length ?? 0})
        </button>
      </div>

      {notice ? (
        <Card padding="md" className="border-[var(--accent-mint)]/50">
          <p className="font-inter text-[13px] text-[var(--accent-mint)]">
            {notice}
          </p>
        </Card>
      ) : null}

      {tab === "suggest" ? (
        <Card padding="lg">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? (
              <p className="font-inter text-[13px] text-[var(--status-danger)]">
                {error}
              </p>
            ) : null}

            <div>
              <label
                htmlFor="fr-category"
                className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
              >
                Area
              </label>
              <select
                id="fr-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[44px] w-full truncate rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pe-8 ps-3 font-inter text-[14px] text-[var(--text-primary)]"
              >
                <option>Training</option>
                <option>Strength &amp; Conditioning</option>
                <option>Health &amp; Goals</option>
                <option>Sport Pack</option>
                <option>Trainer Pack</option>
                <option>Timeline &amp; Media</option>
                <option>General</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="fr-title"
                className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
              >
                Feature Title *
              </label>
              <input
                id="fr-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="fr-description"
                className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
              >
                Description *
              </label>
              <textarea
                id="fr-description"
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="fr-usecase"
                className="mb-1.5 block font-inter text-[12px] font-medium text-[var(--text-secondary)]"
              >
                How you would use it (Optional)
              </label>
              <textarea
                id="fr-usecase"
                rows={2}
                value={useCase}
                onChange={(e) => setUseCase(e.target.value)}
                className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-mint)] focus:outline-none"
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>
                {busy ? "Submitting..." : "Submit Suggestion"}
              </Button>
            </div>
          </form>
        </Card>
      ) : (myRequests ?? []).length === 0 ? (
        <EmptyState
          icon="goals"
          title="No feature requests yet"
          description="Your private suggestions submitted from this workspace appear here."
          action={
            <Button
              type="button"
              className="min-h-[38px] px-4 py-1.5 text-[13px]"
              onClick={() => setTab("suggest")}
            >
              Suggest a Feature
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {(myRequests ?? []).map((req) => (
            <Card key={req.id} padding="md" className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.02em]">
                  {req.title}
                </p>
                <span className="rounded-[6px] border border-[var(--accent-mint)]/50 bg-[var(--accent-primary)]/15 px-2 py-0.5 font-inter text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                  {req.status}
                </span>
              </div>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                {req.category} ·{" "}
                {formatRegionalDate(
                  req.submittedAtIso,
                  accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY",
                  accountCtx.account?.regional.timeZoneIana || "UTC",
                )}
              </p>
              <p className="font-inter text-[13px] text-[var(--text-secondary)]">
                {req.message}
              </p>
            </Card>
          ))}
        </div>
      )}
    </Container>
  );
}

// ─── What's New (`/more/whats-new`) ───────────────────────────────────────────

export function WhatsNewView() {
  const accountCtx = useActiveAccountContext();
  const { dict } = useUlvenikTranslations();

  const publishedAdminReleases = useLiveQuery(
    () =>
      getUlvenikDb()
        .adminReleaseNotes.filter((r) => r.isPublished)
        .toArray(),
    [],
  );

  const allReleases = useMemo(() => {
    const dynamicNotes = (publishedAdminReleases ?? [])
      .sort((a, b) => b.releaseDateIso.localeCompare(a.releaseDateIso))
      .map((r) => ({
        version: r.version,
        buildNumber: r.buildNumber,
        releaseDateIso: r.releaseDateIso,
        summary: r.summary,
        added: r.added,
        improved: r.improved,
        fixed: r.fixed,
      }));
    return [...dynamicNotes, ...APP_RELEASE_NOTES];
  }, [publishedAdminReleases]);

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <SupportHeader
        eyebrow={dict.groupAboutLegal}
        title={dict.whatsNewTitle}
        backHref={APP_ROUTES.more}
      />

      {allReleases.map((rel) => (
        <Card key={rel.version} padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
            <div>
              <h2 className="font-barlow text-[24px] font-extrabold uppercase tracking-[0.03em]">
                Version {rel.version}
              </h2>
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                Build {rel.buildNumber}
              </p>
            </div>
            <span className="font-inter text-[12px] text-[var(--accent-mint)]">
              {/^\d{4}$/.test(rel.releaseDateIso)
                ? rel.releaseDateIso
                : formatRegionalDate(
                    rel.releaseDateIso,
                    accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY",
                    accountCtx.account?.regional.timeZoneIana || "UTC",
                  )}
            </span>
          </div>

          <p className="font-inter text-[14px] leading-[1.6] text-[var(--text-secondary)]">
            {rel.summary}
          </p>

          <div className="space-y-3">
            <div>
              <h3 className="font-barlow text-[15px] font-bold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                Added
              </h3>
              <ul className="mt-1 list-disc space-y-1 ps-5 font-inter text-[13px] text-[var(--text-primary)]">
                {rel.added.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-barlow text-[15px] font-bold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                Improved
              </h3>
              <ul className="mt-1 list-disc space-y-1 ps-5 font-inter text-[13px] text-[var(--text-primary)]">
                {rel.improved.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-barlow text-[15px] font-bold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                Fixed
              </h3>
              <ul className="mt-1 list-disc space-y-1 ps-5 font-inter text-[13px] text-[var(--text-primary)]">
                {rel.fixed.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      ))}
    </Container>
  );
}

// ─── Open Source Licences (`/more/licences`) ──────────────────────────────────

export function OpenSourceLicencesView() {
  const { dict } = useUlvenikTranslations();
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return OPEN_SOURCE_LICENCES;
    return OPEN_SOURCE_LICENCES.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.licenceType.toLowerCase().includes(q),
    );
  }, [search]);

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <SupportHeader
        eyebrow={dict.groupAboutLegal}
        title={dict.licencesTitle}
        backHref={APP_ROUTES.more}
      />

      <input
        type="search"
        aria-label="Search open source packages"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search libraries..."
        className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none"
      />

      <div className="space-y-2.5">
        {filtered.map((pkg) => {
          const isOpen = openId === pkg.id;
          return (
            <Card key={pkg.id} padding="md" className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.02em]">
                    {pkg.name}{" "}
                    <span className="font-inter text-[12px] font-normal text-[var(--text-muted)]">
                      v{pkg.version}
                    </span>
                  </p>
                  <p className="font-inter text-[12px] text-[var(--text-secondary)]">
                    {pkg.licenceType} · {pkg.copyrightNotice}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    className="min-h-[36px] px-3.5 py-1 text-[12px]"
                    variant="secondary"
                    onClick={() => setOpenId(isOpen ? null : pkg.id)}
                  >
                    {isOpen ? "Hide Notice" : "View Licence"}
                  </Button>
                </div>
              </div>

              {isOpen ? (
                <div className="space-y-2 border-t border-[var(--border-hairline)] pt-2.5">
                  <a
                    href={pkg.repositoryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block font-inter text-[12px] text-[var(--accent-mint)] hover:underline"
                  >
                    {pkg.repositoryUrl}
                  </a>
                  <pre className="max-h-[220px] overflow-y-auto whitespace-pre-wrap rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-mono text-[11px] leading-[1.55] text-[var(--text-secondary)]">
                    {pkg.licenceText}
                  </pre>
                </div>
              ) : null}
            </Card>
          );
        })}
      </div>
    </Container>
  );
}
