"use client";

import { useEffect, type ReactNode } from "react";
import { UlvenikIcon } from "../icons/UlvenikIcon";

export interface ResponsiveModalOrSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidthClass?: string;
  children: ReactNode;
}

/**
 * Renders as a clean centered modal on Tablet/Desktop (>=768px) and a docked bottom sheet
 * on Mobile (<768px), honoring responsive web guidelines across all pickers and dialogs.
 */
export function ResponsiveModalOrSheet({
  open,
  onClose,
  title,
  maxWidthClass = "md:max-w-[680px]",
  children,
}: ResponsiveModalOrSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="ulv-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-xs md:items-center md:p-6"
    >
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="fixed inset-0 cursor-default"
      />

      <div
        className={`ulv-sheet-modal-in relative z-10 flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[20px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] md:rounded-[16px] ${maxWidthClass}`}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
          <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-all duration-150 hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)] active:scale-[0.94]"
          >
            <UlvenikIcon action="action.back" size={16} />
          </button>
        </div>

        <div data-lenis-prevent className="flex-1 overflow-y-auto px-6 py-6">
          {children}
        </div>
      </div>
    </div>
  );
}
