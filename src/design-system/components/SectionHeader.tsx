import type { ReactNode } from "react";

export interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  align?: "left" | "center";
  action?: ReactNode;
  className?: string;
}

/**
 * Mirrors ULVENIK COMING SOON editorial structure: Barlow Condensed SemiBold uppercase
 * eyebrow with subtle forest-green hairline underline + ExtraBold uppercase heading.
 */
export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  align = "left",
  action,
  className = "",
}: SectionHeaderProps) {
  const centered = align === "center";
  return (
    <div
      className={`flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between ${
        centered ? "items-center text-center sm:flex-col sm:items-center" : ""
      } ${className}`}
    >
      <div className={centered ? "flex flex-col items-center" : ""}>
        {eyebrow ? (
          <p className="w-fit border-b border-[var(--accent-primary)]/60 pb-1 font-barlow text-[13px] font-semibold uppercase leading-none tracking-[0.17em] text-[var(--accent-mint)] md:text-[14px]">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="mt-2.5 font-barlow text-[28px] font-extrabold uppercase leading-[1.02] tracking-[0.02em] text-[var(--text-primary)] sm:text-[34px]">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-2 max-w-[44rem] font-inter text-[13px] font-light leading-[1.65] text-[var(--text-secondary)] sm:text-[14px]">
            {subtitle}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
