import type { ReactNode } from "react";
import { ULVENIK_CONTAINERS } from "../tokens/theme";

export type ContainerPreset = keyof typeof ULVENIK_CONTAINERS;

export interface ContainerProps {
  preset?: ContainerPreset;
  className?: string;
  children: ReactNode;
}

const PADDING_BY_PRESET: Record<ContainerPreset, string> = {
  auth: "px-5 sm:px-8",
  settings: "px-5 sm:px-8 md:px-10",
  units: "px-5 sm:px-8 md:px-10",
  billing: "px-5 sm:px-8 md:px-10",
  editorial: "px-5 sm:px-8 md:px-10",
  workspace: "px-5 sm:px-8 md:px-10 lg:px-14",
  admin: "px-5 sm:px-8 md:px-10 lg:px-14",
};

/**
 * Responsive page container honoring exact PDF max-widths (480 / 700 / 800 / 1000 / full).
 * Narrow auth/settings presets preserve full inner form width instead of over-padding at desktop.
 */
export function Container({
  preset = "workspace",
  className = "",
  children,
}: ContainerProps) {
  return (
    <div
      className={`mx-auto w-full ${PADDING_BY_PRESET[preset]} ${ULVENIK_CONTAINERS[preset]} ${className}`}
    >
      {children}
    </div>
  );
}
