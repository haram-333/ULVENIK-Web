import type { ReactNode } from "react";
import { ULVENIK_CONTAINERS } from "../tokens/theme";

export type ContainerPreset = keyof typeof ULVENIK_CONTAINERS;

export interface ContainerProps {
  preset?: ContainerPreset;
  className?: string;
  children: ReactNode;
}

/**
 * Responsive page container honoring both PDF max-widths (480 / 700 / 800 / 1000 / full)
 * and ULVENIK COMING SOON padding breakpoints (24px <768px | 48px 768-1023px | 64px >=1024px).
 */
export function Container({
  preset = "workspace",
  className = "",
  children,
}: ContainerProps) {
  return (
    <div
      className={`mx-auto w-full px-6 md:px-12 lg:px-16 ${ULVENIK_CONTAINERS[preset]} ${className}`}
    >
      {children}
    </div>
  );
}
