"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Lightweight event-driven scroll progress indicator (zero idle ticker / zero layout thrash),
 * keeping native 120Hz trackpad/touch scrolling responsive across all dashboard and editorial routes.
 */
export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let rafPending = false;

    const updateProgressBar = () => {
      rafPending = false;
      const bar = progressBarRef.current;
      if (!bar) return;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 24) {
        bar.style.opacity = "0";
        bar.style.transform = "scaleX(0)";
        return;
      }
      const ratio = Math.min(1, Math.max(0, window.scrollY / docHeight));
      bar.style.opacity = ratio > 0.01 ? "1" : "0";
      bar.style.transform = `scaleX(${ratio})`;
    };

    const scheduleUpdate = () => {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(updateProgressBar);
    };

    updateProgressBar();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, []);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2px] bg-transparent"
      >
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left bg-[var(--accent-mint)] opacity-0 transition-opacity duration-200 will-change-transform"
          style={{ transform: "scaleX(0)" }}
        />
      </div>
      {children}
    </>
  );
}
