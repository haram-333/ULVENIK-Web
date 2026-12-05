import type { ButtonHTMLAttributes, ReactNode } from "react";
import { UlvenikIcon } from "../icons/UlvenikIcon";
import type { UlvenikActionKey, UlvenikIconName } from "../icons/types";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  icon?: UlvenikIconName;
  actionIcon?: UlvenikActionKey;
  iconPosition?: "start" | "end";
  fullWidth?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--accent-primary)] text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] border border-transparent",
  secondary:
    "bg-[var(--bg-section)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] hover:border-[var(--accent-moss)]",
  ghost:
    "bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]",
  danger:
    "bg-[var(--danger-fill)] text-[var(--text-on-accent)] border border-transparent hover:opacity-95",
};

/**
 * Standard Ulvenik button enforcing 44px minimum touch target, snappy tactile response,
 * focus visibility, and exact official SVG icon binding.
 */
export function Button({
  variant = "primary",
  icon,
  actionIcon,
  iconPosition = "start",
  fullWidth = false,
  className = "",
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  const iconEl =
    icon || actionIcon ? (
      <UlvenikIcon name={icon} action={actionIcon} size={18} />
    ) : null;

  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2.5 rounded-[12px] px-6 py-2.5 font-inter text-[14px] font-medium transition-all duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-mint)] ${VARIANT_CLASSES[variant]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...rest}
    >
      {iconEl && iconPosition === "start" ? iconEl : null}
      <span>{children}</span>
      {iconEl && iconPosition === "end" ? iconEl : null}
    </button>
  );
}
