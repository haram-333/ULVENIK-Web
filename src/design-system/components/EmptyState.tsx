import type { ReactNode } from "react";
import { UlvenikIcon } from "../icons/UlvenikIcon";
import type { UlvenikIconName } from "../icons/types";
import { Card } from "./Card";

export interface EmptyStateProps {
  icon?: UlvenikIconName;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

/**
 * Truthful empty state card with zero hardcoded demo records and zero decorative
 * mountain placeholder spam.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <Card
      animate
      className={`flex flex-col items-center justify-center px-6 py-12 text-center ${className}`}
    >
      {icon ? (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--accent-mint)]">
          <UlvenikIcon name={icon} size={22} />
        </div>
      ) : null}
      <h3 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
        {title}
      </h3>
      <p className="mt-2 max-w-[520px] font-inter text-[13px] font-light leading-[1.65] text-[var(--text-secondary)]">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </Card>
  );
}
