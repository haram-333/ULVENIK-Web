import type { SVGProps } from "react";
import {
  ULVENIK_ACTION_ICON_MAP,
  type UlvenikActionKey,
  type UlvenikIconName,
} from "./types";

interface IconGeometry {
  readonly viewBox?: string;
  readonly filled?: boolean;
  readonly render: () => React.ReactNode;
}

const ICON_GEOMETRIES: Record<UlvenikIconName, IconGeometry> = {
  add: {
    render: () => <path d="M12 4v16M4 12h16" fill="none" />,
  },
  back: {
    render: () => <path d="M20 12H4M10 6l-6 6 6 6" fill="none" />,
  },
  calendar: {
    render: () => (
      <>
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" fill="none" />
        <path d="M3.5 10h17M8 3v4M16 3v4" fill="none" />
        <path d="M8.5 15h7" fill="none" />
      </>
    ),
  },
  card_view: {
    render: () => (
      <>
        <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.8" />
        <rect x="13" y="3.5" width="7.5" height="7.5" rx="1.8" />
        <rect x="3.5" y="13" width="7.5" height="7.5" rx="1.8" />
        <rect x="13" y="13" width="7.5" height="7.5" rx="1.8" />
      </>
    ),
  },
  clients: {
    render: () => (
      <>
        <circle cx="9" cy="8" r="3.5" fill="none" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0" fill="none" />
        <circle cx="17" cy="9" r="2.5" fill="none" />
        <path d="M16.5 14.2a5 5 0 0 1 5 5.8" fill="none" />
      </>
    ),
  },
  completed: {
    render: () => (
      <>
        <circle cx="12" cy="12" r="9" fill="none" />
        <path d="m7.8 12.3 3 3 5.5-6" fill="none" />
      </>
    ),
  },
  details: {
    render: () => <path d="m9 4 8 8-8 8" fill="none" />,
  },
  dogs: {
    filled: true,
    render: () => (
      <>
        <ellipse cx="5.5" cy="11" rx="2" ry="2.7" transform="rotate(-20 5.5 11)" />
        <ellipse cx="9.8" cy="5.8" rx="2" ry="2.8" transform="rotate(-8 9.8 5.8)" />
        <ellipse cx="14.2" cy="5.8" rx="2" ry="2.8" transform="rotate(8 14.2 5.8)" />
        <ellipse cx="18.5" cy="11" rx="2" ry="2.7" transform="rotate(20 18.5 11)" />
        <path d="M12 11c-3 0-6 3.5-6 6.2 0 2 1.6 2.8 3 2.8 1.2 0 2-.5 3-.5s1.8.5 3 .5c1.4 0 3-.8 3-2.8C18 14.5 15 11 12 11z" />
      </>
    ),
  },
  edit: {
    render: () => (
      <>
        <path
          d="M4 20l.8-4L16 4.8a1.8 1.8 0 0 1 2.5 0l.7.7a1.8 1.8 0 0 1 0 2.5L8 19.2z"
          fill="none"
        />
        <path d="M14 7l3 3" fill="none" />
      </>
    ),
  },
  equipment: {
    render: () => (
      <>
        <path d="M10.4 3.5h3.2l4.6 14.5H5.8z" />
        <path d="M8.6 9.2h6.8M7.3 13.4h9.4" />
        <rect x="3" y="18" width="18" height="2.8" rx="1.4" />
      </>
    ),
  },
  exercises: {
    render: () => (
      <>
        <rect x="5" y="4.5" width="14" height="17" rx="2.5" fill="none" />
        <rect x="9" y="2.5" width="6" height="4" rx="1" fill="none" />
        <path d="M8.5 12h7M8.5 15.5h7M8.5 19h3" fill="none" />
      </>
    ),
  },
  favourite: {
    render: () => (
      <path d="M12 20s-7.5-4.6-8.9-9.4C2.2 7.5 4.2 4.5 7.4 4.5c2 0 3.5 1.2 4.6 2.8 1.1-1.6 2.6-2.8 4.6-2.8 3.2 0 5.2 3 4.3 6.1C19.5 15.4 12 20 12 20z" />
    ),
  },
  favourite_filled: {
    filled: true,
    render: () => (
      <path
        d="M12 20s-7.5-4.6-8.9-9.4C2.2 7.5 4.2 4.5 7.4 4.5c2 0 3.5 1.2 4.6 2.8 1.1-1.6 2.6-2.8 4.6-2.8 3.2 0 5.2 3 4.3 6.1C19.5 15.4 12 20 12 20z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  goals: {
    render: () => (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <path d="m21 3-9 9" />
        <path d="m15.5 3.5 5 5" />
      </>
    ),
  },
  health: {
    render: () => (
      <>
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        <path d="M6.5 12h2.5l1.5-3 2.5 6 1.5-3h3" />
      </>
    ),
  },
  history: {
    render: () => (
      <>
        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" fill="none" />
        <path d="M3 3v5h5" fill="none" />
        <path d="M12 7v5l4 2" fill="none" />
      </>
    ),
  },
  home: {
    render: () => (
      <>
        <path d="M3 11.5 12 3.5l9 8" fill="none" />
        <path d="M5.5 10v10.5h13V10" fill="none" />
        <path d="M10 20.5v-5.5h4v5.5" fill="none" />
      </>
    ),
  },
  journey: {
    render: () => (
      <>
        <circle cx="5" cy="19" r="2" />
        <path d="M7 19h2a4 4 0 0 0 4-4v-2a4 4 0 0 1 4-4h1" />
        <path d="M18 2a3.5 3.5 0 0 0-3.5 3.5c0 2.5 3.5 5.5 3.5 5.5s3.5-3 3.5-5.5A3.5 3.5 0 0 0 18 2z" />
        <circle cx="18" cy="5.5" r="1" fill="currentColor" />
      </>
    ),
  },
  list_view: {
    render: () => (
      <>
        <rect x="3.5" y="5" width="3" height="3" rx=".6" />
        <rect x="3.5" y="10.5" width="3" height="3" rx=".6" />
        <rect x="3.5" y="16" width="3" height="3" rx=".6" />
        <path d="M10 6.5h10.5M10 12h10.5M10 17.5h10.5" />
      </>
    ),
  },
  male: {
    render: () => (
      <>
        <circle cx="10" cy="14" r="5.5" fill="none" />
        <path d="m14 10 6-6M15 4h5v5" fill="none" />
      </>
    ),
  },
  more: {
    filled: true,
    render: () => (
      <>
        <circle cx="4.5" cy="12" r="2" />
        <circle cx="12" cy="12" r="2" />
        <circle cx="19.5" cy="12" r="2" />
      </>
    ),
  },
  notifications: {
    render: () => (
      <>
        <path d="M12 2.5v1.2" fill="none" />
        <path d="M12 3.7a6 6 0 0 0-6 6v4.8L4 18.5h16l-2-4V9.7a6 6 0 0 0-6-6z" fill="none" />
        <path d="M9.8 21a2.4 2.4 0 0 0 4.4 0" fill="none" />
      </>
    ),
  },
  overflow_menu: {
    filled: true,
    render: () => (
      <>
        <circle cx="12" cy="4.5" r="2" />
        <circle cx="12" cy="12" r="2" />
        <circle cx="12" cy="19.5" r="2" />
      </>
    ),
  },
  play: {
    render: () => (
      <>
        <circle cx="12" cy="12" r="9" fill="none" />
        <path d="M10 8.2v7.6l6-3.8z" fill="none" />
      </>
    ),
  },
  progress: {
    render: () => (
      <>
        <rect x="3.5" y="13" width="4" height="7.5" rx="1" fill="none" />
        <rect x="10" y="8.5" width="4" height="12" rx="1" fill="none" />
        <rect x="16.5" y="3.5" width="4" height="17" rx="1" fill="none" />
      </>
    ),
  },
  record_session: {
    render: () => (
      <>
        <path
          d="M11 21H7a2.5 2.5 0 0 1-2.5-2.5v-13A2.5 2.5 0 0 1 7 3h7l5.5 5.5V11"
          fill="none"
        />
        <path d="M14 3v4a1.5 1.5 0 0 0 1.5 1.5h4" fill="none" />
        <path d="M8 12h4M8 16h3" fill="none" />
        <path d="M17 14v6M14 17h6" fill="none" />
      </>
    ),
  },
  rewards: {
    render: () => (
      <>
        <circle cx="9.5" cy="14.5" r="6.5" />
        <path d="M4.2 10.8c2.4 1.6 3.4 4.8 2.4 9" />
        <path d="M14.8 18.2c-2.4-1.6-3.4-4.8-2.4-9" />
        <path d="M14.2 9.8l1.9-1.9" />
        <ellipse cx="18.3" cy="5.7" rx="1.7" ry="3.3" transform="rotate(45 18.3 5.7)" />
      </>
    ),
  },
  save: {
    render: () => (
      <>
        <path
          d="M5 3.5h11.2l3.3 3.3V18.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"
          transform="translate(.5 0)"
        />
        <path d="M8.5 3.5v4.5h6V3.5" />
        <rect x="7.5" y="13" width="10" height="7.5" rx="1" />
      </>
    ),
  },
  scheduled_training: {
    render: () => (
      <>
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" fill="none" />
        <path d="M3.5 10h17M8 3v4M16 3v4" fill="none" />
        <path d="m9 15.5 2.2 2.2 4-4.3" fill="none" />
      </>
    ),
  },
  search: {
    render: () => (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" fill="none" />
        <path d="M15.5 15.5 21 21" fill="none" />
      </>
    ),
  },
  skills: {
    render: () => (
      <>
        <path d="M12 3.5 21 8l-9 4.5L3 8z" fill="none" />
        <path d="m3 12 9 4.5 9-4.5" fill="none" />
        <path d="m3 16 9 4.5 9-4.5" fill="none" />
      </>
    ),
  },
  sort: {
    render: () => (
      <path d="M7 20V4M3.5 7.5 7 4l3.5 3.5M17 4v16M13.5 16.5 17 20l3.5-3.5" fill="none" />
    ),
  },
  strength_conditioning: {
    render: () => (
      <>
        <g transform="rotate(45 12 12)">
          <path d="M8 12h8" />
          <rect x="5.6" y="9.2" width="2.4" height="5.6" rx=".9" />
          <rect x="16" y="9.2" width="2.4" height="5.6" rx=".9" />
          <path d="M3.6 10.9v2.2M20.4 10.9v2.2" />
        </g>
        <g transform="rotate(-45 12 12)">
          <path d="M8 12h8" />
          <rect x="5.6" y="9.2" width="2.4" height="5.6" rx=".9" />
          <rect x="16" y="9.2" width="2.4" height="5.6" rx=".9" />
          <path d="M3.6 10.9v2.2M20.4 10.9v2.2" />
        </g>
      </>
    ),
  },
  timeline: {
    render: () => (
      <>
        <circle cx="5" cy="18" r="2.5" />
        <circle cx="12" cy="11" r="2.5" />
        <circle cx="19" cy="5" r="2.5" />
        <line x1="6.8" y1="16.2" x2="10.2" y2="12.8" />
        <line x1="13.8" y1="9.2" x2="17.2" y2="6.8" />
      </>
    ),
  },
  trainer_notes: {
    render: () => (
      <>
        <path
          d="M6 3.5h8.5L19.5 8.5V19a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z"
          fill="none"
        />
        <path d="M14.5 3.5V8.5h5" fill="none" />
        <path d="M8 12h8M8 15.5h5" fill="none" />
      </>
    ),
  },
  trainer_profile: {
    render: () => (
      <>
        <circle cx="9.5" cy="7.5" r="3.5" fill="none" />
        <path d="M3 20a6.5 6.5 0 0 1 13 0" fill="none" />
        <path d="m16.5 11.5 2 2 3.5-4" fill="none" />
      </>
    ),
  },
  training: {
    render: () => (
      <>
        <rect x="4.5" y="3.5" width="15" height="17" rx="2.5" fill="none" />
        <path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" fill="none" />
      </>
    ),
  },
  training_time: {
    render: () => (
      <>
        <circle cx="12" cy="12" r="9" fill="none" />
        <path d="M12 7v5.5l3.5 2" fill="none" />
      </>
    ),
  },
};

export interface UlvenikIconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  /** Direct official SVG identifier from public/icons/ulvenik/ */
  name?: UlvenikIconName;
  /** Semantic UI action key resolving via ULVENIK_ACTION_ICON_MAP */
  action?: UlvenikActionKey;
  /** Icon size in CSS px (default 20px) */
  size?: number;
  /** Optional accessible title */
  label?: string;
}

/**
 * Renders any of the 35 official Ulvenik SVG icons as a zero-network, theme-aware inline vector.
 * Automatically honors currentColor in both Dark Mode (#121212/#141618) and Light Mode (#F7F7F4).
 */
export function UlvenikIcon({
  name,
  action,
  size = 20,
  label,
  className = "",
  ...rest
}: UlvenikIconProps) {
  const resolvedName: UlvenikIconName =
    name ?? (action ? ULVENIK_ACTION_ICON_MAP[action] : "training");
  const spec = ICON_GEOMETRIES[resolvedName];

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={spec.viewBox ?? "0 0 24 24"}
      width={size}
      height={size}
      fill={spec.filled ? "currentColor" : "none"}
      stroke={spec.filled && resolvedName !== "favourite_filled" ? undefined : "currentColor"}
      strokeWidth={spec.filled && resolvedName !== "favourite_filled" ? undefined : 2}
      strokeLinecap={spec.filled && resolvedName !== "favourite_filled" ? undefined : "round"}
      strokeLinejoin={spec.filled && resolvedName !== "favourite_filled" ? undefined : "round"}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
      className={`shrink-0 inline-block ${className}`}
      {...rest}
    >
      {spec.render()}
    </svg>
  );
}
