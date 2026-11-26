import type { HTMLAttributes, ReactNode } from "react";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  interactive?: boolean;
  padding?: "sm" | "md" | "lg";
  children: ReactNode;
}

const PADDING_MAP = {
  sm: "p-4",
  md: "p-5 md:p-6",
  lg: "p-6 md:p-8",
};

/**
 * Core monochrome card surface (#1C1C1C/#191C1E dark, #FFFFFF light) with crisp 1px
 * hairline borders matching both Developer Rules and ULVENIK COMING SOON grid rhythm.
 */
export function Card({
  elevated = false,
  interactive = false,
  padding = "md",
  className = "",
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={`rounded-[16px] border border-[var(--border-hairline)] ${
        elevated ? "bg-[var(--bg-elevated)]" : "bg-[var(--bg-section)]"
      } ${
        interactive
          ? "transition-colors duration-200 hover:border-[var(--accent-moss)]"
          : ""
      } ${PADDING_MAP[padding]} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
