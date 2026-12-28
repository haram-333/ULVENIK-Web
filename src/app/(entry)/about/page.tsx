import Link from "next/link";
import { APP_BUILD_INFO } from "@/core/config/app-build";
import { APP_ROUTES } from "@/core/config/routes";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { ThemeSwitchPill } from "@/design-system/components/ThemeSwitchPill";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import {
  DirectionLink,
  PageTransition,
} from "@/design-system/motion/MotionPrimitives";

export default function AboutPage() {
  return (
    <div className="min-h-screen w-full bg-[var(--bg-deep)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-50 w-full border-b border-[var(--border-hairline)] bg-[var(--bg-deep)]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <DirectionLink
            href={APP_ROUTES.welcome}
            direction="back"
            aria-label="Back"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] transition-all duration-150 hover:border-[var(--accent-moss)] hover:bg-[var(--bg-elevated)] active:scale-[0.95]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </DirectionLink>
          <ThemeSwitchPill />
        </div>
      </header>

      <PageTransition transitionKey={APP_ROUTES.about} variant="horizontal">
        <Container preset="editorial" className="space-y-8 py-12 sm:py-16">
          <div className="flex flex-col items-center text-center">
            <BrandLogo
              variant="stack"
              tone="auto"
              width={160}
              height={110}
              priority
              className="h-auto w-[148px]"
            />
            <p className="mt-4 font-inter text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Version {APP_BUILD_INFO.version} ({APP_BUILD_INFO.buildNumber})
            </p>
            <h1 className="mt-2 font-barlow text-[34px] font-extrabold uppercase leading-none sm:text-[42px]">
              {APP_BUILD_INFO.tagline}
            </h1>
            <p className="mt-2 font-barlow text-[18px] font-bold uppercase tracking-[0.06em] text-[var(--accent-mint)] sm:text-[20px]">
              Where Drive Meets Control.
            </p>
            <p className="mt-4 max-w-[46rem] font-inter text-[14px] font-light leading-[1.72] text-[var(--text-secondary)] sm:text-[15px]">
              Ulvenik is a dog training journal for owners, sport handlers and
              trainers. Keep training and strength &amp; conditioning sessions,
              health records, goals and media together, so you can review
              progress over time. From everyday training to competition
              preparation, build a record of the work behind the progress.
            </p>
          </div>

          <Card padding="lg" className="space-y-3">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Build &amp; Contact
            </h2>
            <div className="grid grid-cols-1 gap-3 font-inter text-[13px] sm:grid-cols-3">
              <div>
                <p className="text-[var(--text-muted)]">Version</p>
                <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {APP_BUILD_INFO.version} ({APP_BUILD_INFO.buildNumber})
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Platform</p>
                <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                  Web
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Contact</p>
                <a
                  href={`mailto:${APP_BUILD_INFO.supportEmail}`}
                  className="mt-0.5 inline-block font-medium text-[var(--accent-mint)] hover:underline"
                >
                  {APP_BUILD_INFO.supportEmail}
                </a>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link
              href={APP_ROUTES.moreWhatsNew}
              className="flex min-h-[48px] items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 font-inter text-[14px] font-medium text-[var(--text-primary)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-moss)] active:scale-[0.99]"
            >
              <span>What&apos;s New</span>
              <UlvenikIcon action="action.details" size={16} />
            </Link>
            <Link
              href={APP_ROUTES.moreLicences}
              className="flex min-h-[48px] items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 font-inter text-[14px] font-medium text-[var(--text-primary)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-moss)] active:scale-[0.99]"
            >
              <span>Open Source Licences</span>
              <UlvenikIcon action="action.details" size={16} />
            </Link>
            <Link
              href={APP_ROUTES.privacy}
              className="flex min-h-[48px] items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 font-inter text-[14px] font-medium text-[var(--text-primary)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-moss)] active:scale-[0.99]"
            >
              <span>Privacy Policy</span>
              <UlvenikIcon action="action.details" size={16} />
            </Link>
            <Link
              href={APP_ROUTES.terms}
              className="flex min-h-[48px] items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-4 font-inter text-[14px] font-medium text-[var(--text-primary)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-moss)] active:scale-[0.99]"
            >
              <span>Terms &amp; Conditions</span>
              <UlvenikIcon action="action.details" size={16} />
            </Link>
          </div>
        </Container>
      </PageTransition>
    </div>
  );
}
