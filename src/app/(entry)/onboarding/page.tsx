"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ONBOARDING_SEEN_KEY } from "@/core/auth/local-auth-service";
import { APP_ROUTES } from "@/core/config/routes";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Button } from "@/design-system/components/Button";
import {
  AnimatedText,
  setNextNavigationDirection,
} from "@/design-system/motion/MotionPrimitives";
import { useUlvenikTheme } from "@/design-system/providers/ThemeProvider";
import { AuthChrome } from "@/features/auth/AuthChrome";

interface OnboardingSlide {
  readonly stepNumber: string;
  readonly heading: string;
  readonly body: string;
  readonly ctaLabel: string;
}

/**
 * Exact 3-step Introduction specified in ULVENIK_Loading_Onboarding_Sign_In_Review.pdf (p. 2).
 */
const SLIDES: readonly OnboardingSlide[] = [
  {
    stepNumber: "01 / 03",
    heading: "Welcome to Ulvenik",
    body: "Keep your dog's training, records and progress together in one place.",
    ctaLabel: "Continue",
  },
  {
    stepNumber: "02 / 03",
    heading: "Train your way",
    body: "Create your own skills, exercises, rewards and equipment to suit you and your dog.",
    ctaLabel: "Continue",
  },
  {
    stepNumber: "03 / 03",
    heading: "Record the work. See the progress.",
    body: "Bring sessions, health records, notes and media together to review your dog's progress over time.",
    ctaLabel: "Get started",
  },
];

export default function OnboardingPage() {
  const router = useRouter();
  const { direction } = useUlvenikTheme();
  const [step, setStep] = useState(0);

  const goToStep = (nextStep: number) => {
    setStep(Math.max(0, Math.min(SLIDES.length - 1, nextStep)));
  };

  const finishOnboarding = () => {
    try {
      window.localStorage.setItem(ONBOARDING_SEEN_KEY, "1");
    } catch {
      // Ignore storage error
    }
    setNextNavigationDirection("forward");
    router.push(APP_ROUTES.welcome);
  };

  const current = SLIDES[step];
  const isLast = step === SLIDES.length - 1;
  const trackShiftPct = direction === "rtl" ? step * 100 : -step * 100;

  return (
    <AuthChrome
      onBackClick={step > 0 ? () => goToStep(step - 1) : undefined}
      topLogo={
        <BrandLogo
          variant="stack"
          tone="auto"
          width={150}
          height={102}
          priority
          className="h-auto w-[136px] sm:w-[144px]"
        />
      }
      rightAction={
        !isLast ? (
          <button
            type="button"
            onClick={finishOnboarding}
            className="min-h-[36px] rounded-[8px] px-3 font-inter text-[13px] font-medium text-[var(--text-secondary)] transition-all duration-150 hover:text-[var(--text-primary)] active:scale-[0.96]"
          >
            Skip
          </button>
        ) : null
      }
      footer={
        <p className="text-center font-barlow text-[11px] font-semibold uppercase tracking-[0.26em] text-[var(--accent-mint)]">
          TRAIN • RECORD • PROGRESS
        </p>
      }
    >
      <div className="flex flex-col items-center text-center">
        {/* True 100%-width horizontal slide carousel track with clean exit/enter — zero ghost overlap or height jump */}
        <div className="w-full overflow-hidden">
          <div
            data-onboarding-track
            style={{ transform: `translate3d(${trackShiftPct}%, 0, 0)` }}
            className="flex w-full items-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
          >
            {SLIDES.map((slide, idx) => {
              const active = idx === step;
              return (
                <div
                  key={slide.stepNumber}
                  data-onboarding-slide={idx}
                  aria-hidden={!active}
                  className={`flex w-full shrink-0 flex-col items-center px-2 transition-[opacity,scale] duration-260 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    active ? "scale-100 opacity-100" : "pointer-events-none scale-[0.97] opacity-0"
                  }`}
                >
                  <p className="font-barlow text-[13px] font-semibold uppercase tracking-[0.2em] text-[var(--accent-mint)]">
                    {slide.stepNumber}
                  </p>

                  <h1 className="mt-2 font-barlow text-[34px] font-extrabold uppercase leading-[0.98] text-[var(--text-primary)] sm:text-[42px]">
                    {slide.heading}
                  </h1>

                  <p className="mt-3 max-w-[480px] font-inter text-[14px] font-light leading-[1.65] text-[var(--text-secondary)] sm:text-[15px]">
                    {slide.body}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-7 w-full">
          <Button
            variant="primary"
            fullWidth
            onClick={() => {
              if (isLast) {
                finishOnboarding();
              } else {
                goToStep(step + 1);
              }
            }}
          >
            <AnimatedText transitionKey={current.ctaLabel}>
              {current.ctaLabel}
            </AnimatedText>
          </Button>
        </div>

        {/* Centered 3-step indicator dots */}
        <div
          className="mt-5 flex items-center justify-center gap-2"
          aria-label={`Step ${step + 1} of ${SLIDES.length}`}
        >
          {SLIDES.map((s, idx) => (
            <button
              key={s.stepNumber}
              type="button"
              aria-label={`Go to step ${idx + 1}`}
              onClick={() => goToStep(idx)}
              className={`h-2 rounded-full transition-all duration-260 ease-out active:scale-[0.92] ${
                idx === step
                  ? "w-7 bg-[var(--accent-primary)]"
                  : "w-2 bg-[var(--border-hairline)] hover:bg-[var(--accent-moss)]"
              }`}
            />
          ))}
        </div>
      </div>
    </AuthChrome>
  );
}
