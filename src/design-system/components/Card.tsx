"use client";

import type { HTMLAttributes, PointerEvent, ReactNode } from "react";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  interactive?: boolean;
  animate?: boolean;
  padding?: "sm" | "md" | "lg";
  children: ReactNode;
}

const PADDING_MAP = {
  sm: "p-4 sm:p-5",
  md: "p-5 sm:p-6 md:p-7",
  lg: "p-6 sm:p-8",
};

/**
 * Core monochrome card surface (#1C1C1C/#191C1E dark, #FFFFFF light) with crisp 1px
 * hairline borders and pointer-tracked spotlight illumination when interactive.
 */
export function Card({
  elevated = false,
  interactive = false,
  animate = false,
  padding = "md",
  className = "",
  onPointerMove,
  children,
  ...rest
}: CardProps) {
  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (interactive) {
      const rect = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
      e.currentTarget.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
    }
    onPointerMove?.(e);
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      className={`rounded-[16px] border border-[var(--border-hairline)] ${
        elevated ? "bg-[var(--bg-elevated)]" : "bg-[var(--bg-section)]"
      } ${interactive ? "ulv-card-spotlight" : ""} ${
        animate ? "ulv-fade-rise" : ""
      } ${PADDING_MAP[padding]} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
