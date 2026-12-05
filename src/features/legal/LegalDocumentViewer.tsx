"use client";

import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { APP_ROUTES } from "@/core/config/routes";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { ThemeSwitchPill } from "@/design-system/components/ThemeSwitchPill";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import {
  PageTransition,
  setNextNavigationDirection,
} from "@/design-system/motion/MotionPrimitives";

export interface LegalSectionItem {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly bullets?: readonly string[];
}

export interface LegalDocumentViewerProps {
  title: string;
  lastUpdated: string;
  searchPlaceholder: string;
  sections: readonly LegalSectionItem[];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countOccurrences(haystack: string, query: string): number {
  if (!query) return 0;
  const regex = new RegExp(escapeRegExp(query), "gi");
  return haystack.match(regex)?.length ?? 0;
}

/**
 * Reusable Legal Document Viewer (MORE Pages 12, 13 & Review Page 42):
 * - Non-destructive in-document find highlighting every occurrence while keeping
 *   the full document readable, plus Previous/Next match jumping & Clear search.
 * - Sticky Table of Contents scrolling cleanly to `#sec.id` with `scroll-mt-24`.
 * - Copy Policy / Copy Terms button with compact inline confirmation.
 * - Smart back navigation returning to previous More page when inside workspace.
 */
export function LegalDocumentViewer({
  title,
  lastUpdated,
  searchPlaceholder,
  sections,
}: LegalDocumentViewerProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const normalizedQuery = query.trim();
  const copyButtonLabel = title.toLowerCase().includes("privacy")
    ? "Copy Policy"
    : "Copy Terms";

  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement;
      const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
      setScrollProgress(
        Math.min(100, Math.round((window.scrollY / maxScroll) * 100)),
      );
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const totalMatches = useMemo(() => {
    if (!normalizedQuery) return 0;
    let total = 0;
    for (const sec of sections) {
      total += countOccurrences(sec.heading, normalizedQuery);
      for (const p of sec.paragraphs) {
        total += countOccurrences(p, normalizedQuery);
      }
      if (sec.bullets) {
        for (const b of sec.bullets) {
          total += countOccurrences(b, normalizedQuery);
        }
      }
    }
    return total;
  }, [sections, normalizedQuery]);

  const jumpToMatch = (nextIdx: number) => {
    if (totalMatches === 0) return;
    const bounded =
      ((nextIdx % totalMatches) + totalMatches) % totalMatches;
    setActiveMatchIdx(bounded);
    const el = document.querySelector<HTMLElement>(
      `[data-legal-match="${bounded}"]`,
    );
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const renderHighlighted = (text: string, counter: { value: number }): ReactNode => {
    if (!normalizedQuery) return text;
    const regex = new RegExp(`(${escapeRegExp(normalizedQuery)})`, "gi");
    const parts = text.split(regex);
    if (parts.length <= 1) return text;
    return parts.map((part, idx) => {
      if (part.toLowerCase() === normalizedQuery.toLowerCase()) {
        const matchNumber = counter.value;
        counter.value += 1;
        const isCurrent = matchNumber === activeMatchIdx % Math.max(1, totalMatches);
        return (
          <mark
            key={idx}
            data-legal-match={matchNumber}
            className={`rounded-[3px] px-0.5 text-[var(--text-primary)] ${
              isCurrent
                ? "bg-[var(--accent-mint)] font-semibold text-[var(--bg-deep)]"
                : "bg-[var(--accent-mint)]/30"
            }`}
          >
            {part}
          </mark>
        );
      }
      return <Fragment key={idx}>{part}</Fragment>;
    });
  };

  const handleCopyFullText = async () => {
    const body = [
      `${title}\nLast Updated: ${lastUpdated}`,
      ...sections.map((sec) => {
        const lines = [sec.heading, ...sec.paragraphs];
        if (sec.bullets?.length) {
          lines.push(...sec.bullets.map((b) => `- ${b}`));
        }
        return lines.join("\n\n");
      }),
    ].join("\n\n---\n\n");
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const handleBack = () => {
    setNextNavigationDirection("back");
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(APP_ROUTES.welcome);
  };

  const matchCounter = { value: 0 };

  return (
    <div className="min-h-screen w-full bg-[var(--bg-deep)] text-[var(--text-primary)]">
      {/* Sticky Header + Reading Progress */}
      <header className="sticky top-0 z-50 w-full border-b border-[var(--border-hairline)] bg-[var(--bg-deep)]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Back"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] transition-all duration-150 hover:border-[var(--accent-moss)] hover:bg-[var(--bg-elevated)] active:scale-[0.95]"
            >
              <UlvenikIcon action="action.back" size={18} />
            </button>
            <BrandLogo
              variant="mountain_svg"
              tone="auto"
              width={64}
              height={28}
              className="hidden h-[24px] w-auto sm:block"
            />
          </div>

          <ThemeSwitchPill />
        </div>

        <div className="h-[2px] w-full bg-[var(--border-hairline)]">
          <div
            aria-hidden="true"
            style={{ width: `${scrollProgress}%` }}
            className="h-full bg-[var(--accent-primary)] transition-[width] duration-150"
          />
        </div>
      </header>

      <PageTransition variant="horizontal">
        <Container preset="editorial" className="py-10 sm:py-14">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-7">
            <div>
              <p className="font-barlow text-[13px] font-semibold uppercase tracking-[0.2em] text-[var(--accent-mint)]">
                Legal Information
              </p>
              <h1 className="mt-2 font-barlow text-[36px] font-extrabold uppercase leading-tight tracking-[0.02em] sm:text-[48px]">
                {title}
              </h1>
              <p className="mt-2 font-inter text-[13px] text-[var(--text-muted)]">
                Last Updated: {lastUpdated}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {copied ? (
                <span className="font-inter text-[12px] font-medium text-[var(--accent-mint)]">
                  Copied
                </span>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                className="min-h-[38px] px-4 py-1.5 text-[13px]"
                onClick={handleCopyFullText}
              >
                {copyButtonLabel}
              </Button>
            </div>
          </div>

          {/* In-Document Find Bar */}
          <div className="mt-6 space-y-2.5">
            <label htmlFor="legal-search" className="sr-only">
              {searchPlaceholder}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex min-w-[220px] flex-1 items-center">
                <UlvenikIcon
                  action="action.search"
                  size={18}
                  className="pointer-events-none absolute start-3.5 text-[var(--text-muted)]"
                />
                <input
                  id="legal-search"
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveMatchIdx(0);
                  }}
                  placeholder={searchPlaceholder}
                  className="min-h-[46px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] py-2.5 pe-4 ps-10 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none md:text-[14px]"
                />
              </div>
              {normalizedQuery ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-inter text-[12px] text-[var(--text-secondary)]">
                    {totalMatches === 0
                      ? "0 matches"
                      : `${(activeMatchIdx % totalMatches) + 1} / ${totalMatches} matches`}
                  </span>
                  {totalMatches > 1 ? (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-[36px] px-3 py-1 text-[12px]"
                        onClick={() => jumpToMatch(activeMatchIdx - 1)}
                      >
                        Prev
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-[36px] px-3 py-1 text-[12px]"
                        onClick={() => jumpToMatch(activeMatchIdx + 1)}
                      >
                        Next
                      </Button>
                    </>
                  ) : null}
                  <Button
                    type="button"
                    variant="secondary"
                    className="min-h-[36px] px-3 py-1 text-[12px]"
                    onClick={() => {
                      setQuery("");
                      setActiveMatchIdx(0);
                    }}
                  >
                    Clear search
                  </Button>
                </div>
              ) : null}
            </div>
            {normalizedQuery && totalMatches === 0 ? (
              <p className="font-inter text-[12px] text-[var(--text-muted)]">
                No matches found for &ldquo;{normalizedQuery}&rdquo;. Full document remains shown below.
              </p>
            ) : null}
          </div>

          {/* Clickable Table of Contents */}
          <Card className="mt-6" padding="md">
            <h2 className="font-barlow text-[16px] font-bold uppercase tracking-[0.08em] text-[var(--accent-mint)]">
              Table of Contents
            </h2>
            <nav aria-label="Document sections" className="mt-3">
              <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {sections.map((sec) => (
                  <li key={sec.id}>
                    <a
                      href={`#${sec.id}`}
                      className="block rounded-[8px] px-2 py-1 font-inter text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    >
                      {sec.heading}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </Card>

          {/* All Sections Always Readable */}
          <div className="mt-8 space-y-8">
            {sections.map((sec) => (
              <section key={sec.id} id={sec.id} className="scroll-mt-24 space-y-3">
                <h2 className="font-barlow text-[22px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                  {renderHighlighted(sec.heading, matchCounter)}
                </h2>
                {sec.paragraphs.map((p, i) => (
                  <p
                    key={i}
                    className="font-inter text-[14px] font-light leading-[1.78] text-[var(--text-secondary)] sm:text-[15px]"
                  >
                    {renderHighlighted(p, matchCounter)}
                  </p>
                ))}
                {sec.bullets ? (
                  <ul className="list-disc space-y-1.5 ps-5 font-inter text-[14px] font-light leading-[1.7] text-[var(--text-secondary)]">
                    {sec.bullets.map((b, i) => (
                      <li key={i}>{renderHighlighted(b, matchCounter)}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}
          </div>
        </Container>
      </PageTransition>
    </div>
  );
}
