"use client";

import gsap from "gsap";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AnalyticsDateRange } from "@/core/domain/counting";
import type { MonthlyMetricPoint, RankedBarItem } from "@/core/domain/analytics";
import { Card } from "@/design-system/components/Card";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { isReducedMotionActive } from "@/design-system/motion/MotionPrimitives";

const PERIOD_OPTIONS: readonly { value: AnalyticsDateRange; label: string }[] = [
  { value: "lifetime", label: "Lifetime" },
  { value: "this_year", label: "This Year" },
  { value: "last_6_months", label: "Last 6 Months" },
  { value: "this_month", label: "This Month" },
];

export function formatTimePeriodLabel(range: AnalyticsDateRange): string {
  return PERIOD_OPTIONS.find((p) => p.value === range)?.label ?? "Lifetime";
}

/**
 * Approved `Select Time Period` bottom sheet / dialog shared across
 * `/training`, Training Analytics tabs, and S&C Progress (`Training Remaining Screens v34 p.9`).
 */
export function TimePeriodSheet({
  open,
  onClose,
  value,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  value: AnalyticsDateRange;
  onChange: (next: AnalyticsDateRange) => void;
}) {
  return (
    <ResponsiveModalOrSheet open={open} onClose={onClose} title="Select Time Period">
      <div className="space-y-2">
        {PERIOD_OPTIONS.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                onClose();
              }}
              className={`flex min-h-[48px] w-full items-center justify-between rounded-[12px] border px-4 font-inter text-[14px] font-medium transition-colors ${
                active
                  ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/15 text-[var(--text-primary)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent-moss)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span>{opt.label}</span>
              {active ? (
                <UlvenikIcon
                  action="action.completed"
                  size={18}
                  className="text-[var(--accent-mint)]"
                />
              ) : null}
            </button>
          );
        })}
      </div>
    </ResponsiveModalOrSheet>
  );
}

/**
 * Interactive SVG Line Graph matching Ulvenik `#1C1C1C` & `#2F5D50` visual styling.
 * Supports period/metric hover or click readout + custom empty state override (for S&C Progress).
 */
export function AnalyticsLineGraph({
  title,
  subtitle,
  points,
  unitLabel = "sessions",
  onPointClick,
  emptyContent,
}: {
  title: string;
  subtitle?: string;
  points: readonly {
    readonly key: string;
    readonly label: string;
    readonly value: number;
    readonly detail?: string;
  }[];
  unitLabel?: string;
  onPointClick?: (pointKey: string) => void;
  emptyContent?: ReactNode;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const linePathRef = useRef<SVGPathElement | null>(null);
  const areaPathRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    const lineEl = linePathRef.current;
    const areaEl = areaPathRef.current;
    if (!lineEl || points.length === 0 || isReducedMotionActive()) return;

    const len = lineEl.getTotalLength();
    const ctx = gsap.context(() => {
      gsap.set(lineEl, { strokeDasharray: len, strokeDashoffset: len });
      gsap.to(lineEl, {
        strokeDashoffset: 0,
        duration: 0.72,
        ease: "power3.out",
      });
      if (areaEl) {
        gsap.fromTo(
          areaEl,
          { opacity: 0 },
          { opacity: 1, duration: 0.5, delay: 0.15, ease: "power2.out" },
        );
      }
    }, svgRef);
    return () => ctx.revert();
  }, [points]);

  if (points.length === 0) {
    if (emptyContent) return <>{emptyContent}</>;
    return (
      <Card className="space-y-3">
        <div>
          <h3 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            {title}
          </h3>
          {subtitle ? (
            <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
              {subtitle}
            </p>
          ) : null}
        </div>
        <p className="py-6 text-center font-inter text-[13px] text-[var(--text-muted)]">
          No recorded activity for this period yet.
        </p>
      </Card>
    );
  }

  const width = 640;
  const height = 190;
  const padX = 28;
  const padTop = 20;
  const padBottom = 30;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(1, ...points.map((p) => p.value));
  const minVal = 0;

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * plotW;
    const ratio = (pt.value - minVal) / Math.max(1, maxVal - minVal);
    const y = padTop + plotH - ratio * plotH;
    return { ...pt, x, y };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  const activePoint =
    coords.find((c) => c.key === selectedKey) ?? coords[coords.length - 1];

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
            {title}
          </h3>
          {subtitle ? (
            <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
              {subtitle}
            </p>
          ) : null}
        </div>
        {activePoint ? (
          <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 font-inter text-[12px]">
            <span className="text-[var(--text-muted)]">{activePoint.label}: </span>
            <span className="font-semibold text-[var(--accent-mint)]">
              {activePoint.detail ?? `${activePoint.value} ${unitLabel}`}
            </span>
          </div>
        ) : null}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="h-[190px] w-full min-w-[300px]"
          role="img"
          aria-label={title}
        >
          {/* Subtle gridlines */}
          {[0.25, 0.5, 0.75, 1].map((t) => {
            const gy = padTop + plotH * (1 - t);
            return (
              <line
                key={t}
                x1={padX}
                y1={gy}
                x2={width - padX}
                y2={gy}
                stroke="var(--border-hairline)"
                strokeDasharray="3 4"
              />
            );
          })}

          {areaPath ? (
            <path
              ref={areaPathRef}
              d={areaPath}
              fill="var(--accent-primary)"
              fillOpacity={0.14}
            />
          ) : null}
          {linePath ? (
            <path
              ref={linePathRef}
              d={linePath}
              fill="none"
              stroke="var(--accent-mint)"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {coords.map((pt) => {
            const isSel = activePoint?.key === pt.key;
            return (
              <g key={pt.key}>
                <text
                  x={pt.x}
                  y={height - 8}
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize="11"
                >
                  {pt.label}
                </text>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSel ? 6 : 4.5}
                  fill={isSel ? "var(--accent-mint)" : "var(--accent-primary)"}
                  stroke="var(--bg-section)"
                  strokeWidth={2}
                  className="cursor-pointer transition-all"
                  onClick={() => {
                    setSelectedKey(pt.key);
                    onPointClick?.(pt.key);
                  }}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </Card>
  );
}

/**
 * Approved Single-Month Calendar Activity Heatmap (Mon-Sun grid, < Month YYYY >, 4 levels:
 * 0 charcoal, 1 muted green, 2 medium green, 3+ stronger green).
 * Month navigation stays strictly independent of global AnalyticsDateRange.
 */
export function MonthlyActivityHeatmap({
  heading = "Training Activity Heatmap",
  subtitle = "See your training consistency throughout the month.",
  dayCountsByYmd,
  unitNoun = "session",
  initialYear,
  initialMonthZeroBased,
}: {
  heading?: string;
  subtitle?: string;
  dayCountsByYmd: Readonly<Record<string, number>>;
  unitNoun?: string;
  initialYear: number;
  initialMonthZeroBased: number;
}) {
  const [cursor, setCursor] = useState({
    year: initialYear,
    month: initialMonthZeroBased,
  });
  const [selectedYmd, setSelectedYmd] = useState<string | null>(null);

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const next = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
    });
    setSelectedYmd(null);
  };

  const firstDay = new Date(Date.UTC(cursor.year, cursor.month, 1));
  const daysInMonth = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
  const jsDay = firstDay.getUTCDay();
  const leadingEmpty = jsDay === 0 ? 6 : jsDay - 1;

  const monthTitle = new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(firstDay);

  const selectedCount = selectedYmd ? (dayCountsByYmd[selectedYmd] ?? 0) : null;
  const pluralNoun = (n: number) => (n === 1 ? unitNoun : `${unitNoun}s`);

  return (
    <Card className="space-y-4">
      <div>
        <h3 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
          {heading}
        </h3>
        <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
          {subtitle}
        </p>
      </div>

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="Previous month"
          className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          &lt;
        </button>
        <span className="font-inter text-[14px] font-semibold text-[var(--text-primary)]">
          {monthTitle}
        </span>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="Next month"
          className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
        >
          &gt;
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center font-inter text-[11px] font-medium text-[var(--text-muted)]">
        {["M", "T", "W", "T", "F", "S", "S"].map((lbl, idx) => (
          <span key={idx}>{lbl}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: leadingEmpty }, (_, i) => (
          <div key={`empty-${i}`} className="h-9 sm:h-10" aria-hidden="true" />
        ))}
        {Array.from({ length: daysInMonth }, (_, idx) => {
          const day = idx + 1;
          const mm = String(cursor.month + 1).padStart(2, "0");
          const dd = String(day).padStart(2, "0");
          const ymd = `${cursor.year}-${mm}-${dd}`;
          const count = dayCountsByYmd[ymd] ?? 0;
          const isSelected = selectedYmd === ymd;

          const toneClass =
            count === 0
              ? "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              : count === 1
                ? "bg-[#2F5D50]/45 text-[#F0ECE4]"
                : count === 2
                  ? "bg-[#2F5D50]/75 text-[#F0ECE4]"
                  : "bg-[#2F5D50] text-[#F0ECE4] font-semibold";

          return (
            <button
              key={ymd}
              type="button"
              onClick={() => setSelectedYmd(ymd)}
              aria-label={`${day} ${monthTitle}: ${count} ${pluralNoun(count)}`}
              className={`flex h-9 items-center justify-center rounded-[8px] font-inter text-[12px] transition-all sm:h-10 ${toneClass} ${
                isSelected ? "ring-2 ring-[var(--accent-mint)]" : ""
              }`}
            >
              {day}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 font-inter text-[11px] text-[var(--text-muted)]">
        <div className="flex items-center gap-2">
          <span className="uppercase tracking-[0.06em]">
            {pluralNoun(2).toUpperCase()} PER DAY
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-[3px] bg-[var(--bg-elevated)]" />0
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-[3px] bg-[#2F5D50]/45" />1
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-[3px] bg-[#2F5D50]/75" />2
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-[3px] bg-[#2F5D50]" />3+
          </span>
        </div>

        <span>
          {selectedYmd && selectedCount !== null
            ? `${selectedYmd}: ${selectedCount} ${pluralNoun(selectedCount)}`
            : "Tap a day for details"}
        </span>
      </div>
    </Card>
  );
}

/**
 * Approved Seven-Day Weekday Bar Chart (`Training Patterns` / `S&C Training Patterns`),
 * showing counts above bars, dynamic `Most Active: [Weekday]` without repeating count,
 * and tap-to-inspect interaction.
 */
export function WeekdayPatternsChart({
  heading = "Training Patterns",
  weekdayCountsMonToSun,
  mostActiveWeekdayLabel,
  unitNoun = "session",
}: {
  heading?: string;
  weekdayCountsMonToSun: readonly number[];
  mostActiveWeekdayLabel: string | null;
  unitNoun?: string;
}) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const barsGridRef = useRef<HTMLDivElement | null>(null);
  const daysShort = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const daysFull = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ];

  const maxVal = Math.max(0, ...weekdayCountsMonToSun);

  useEffect(() => {
    const grid = barsGridRef.current;
    if (!grid || maxVal === 0 || isReducedMotionActive()) return;
    const cols = grid.querySelectorAll("[data-weekday-bar]");
    if (cols.length === 0) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        cols,
        { scaleY: 0, transformOrigin: "bottom center" },
        {
          scaleY: 1,
          duration: 0.5,
          stagger: 0.035,
          ease: "power3.out",
          clearProps: "transform",
        },
      );
    }, barsGridRef);
    return () => ctx.revert();
  }, [weekdayCountsMonToSun, maxVal]);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
          {heading}
        </h3>
        {mostActiveWeekdayLabel ? (
          <span className="font-inter text-[12px] font-medium text-[var(--accent-mint)]">
            Most Active: {mostActiveWeekdayLabel}
          </span>
        ) : null}
      </div>

      {maxVal === 0 ? (
        <p className="py-6 text-center font-inter text-[13px] text-[var(--text-muted)]">
          No recorded sessions for this period yet.
        </p>
      ) : (
        <>
          <div ref={barsGridRef} className="grid grid-cols-7 items-end gap-2 pt-4">
            {weekdayCountsMonToSun.map((count, idx) => {
              const pct = Math.max(10, Math.round((count / maxVal) * 100));
              const isPeak = count > 0 && count === maxVal;
              const isSelected = selectedIdx === idx;
              return (
                <button
                  key={daysShort[idx]}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className="flex flex-col items-center gap-1.5 text-center focus-visible:outline-none"
                >
                  <span className="font-inter text-[11px] font-medium text-[var(--text-secondary)]">
                    {count}
                  </span>
                  <div className="flex h-[108px] w-full items-end justify-center">
                    <div
                      data-weekday-bar
                      style={{ height: `${count === 0 ? 6 : pct}%` }}
                      className={`w-full max-w-[34px] rounded-t-[8px] transition-all duration-200 ${
                        isPeak
                          ? "bg-[var(--accent-primary)]"
                          : "bg-[var(--bg-elevated)] hover:bg-[var(--accent-moss)]/60"
                      } ${isSelected ? "ring-2 ring-[var(--accent-mint)]" : ""}`}
                    />
                  </div>
                  <span className="font-inter text-[11px] text-[var(--text-muted)]">
                    {daysShort[idx]}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedIdx !== null ? (
            <p className="font-inter text-[12px] text-[var(--accent-mint)]">
              {daysFull[selectedIdx]}: {weekdayCountsMonToSun[selectedIdx]}{" "}
              {weekdayCountsMonToSun[selectedIdx] === 1 ? unitNoun : `${unitNoun}s`}
            </p>
          ) : null}
        </>
      )}
    </Card>
  );
}

/**
 * Approved Horizontal Ranked Session-Count Bars (`Most Trained Skills`,
 * `Most Trained Exercises`, `Most Used Locations`, `Most Trained Activities`).
 */
export function HorizontalRankedBars({
  title,
  items,
  unitLabel = "sessions",
  monthlyFallbackPoints,
  emptyMessage,
  onSelectItem,
}: {
  title: string;
  items: readonly RankedBarItem[];
  unitLabel?: string;
  monthlyFallbackPoints?: readonly MonthlyMetricPoint[];
  emptyMessage?: string;
  onSelectItem?: (item: RankedBarItem) => void;
}) {
  const barsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = barsRef.current;
    if (!el || items.length === 0 || isReducedMotionActive()) return;
    const bars = el.querySelectorAll("[data-ranked-bar]");
    if (bars.length === 0) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        bars,
        { scaleX: 0, transformOrigin: "left center" },
        {
          scaleX: 1,
          duration: 0.55,
          stagger: 0.045,
          ease: "power3.out",
          clearProps: "transform",
        },
      );
    }, barsRef);
    return () => ctx.revert();
  }, [items]);

  if (items.length === 0 && (!monthlyFallbackPoints || monthlyFallbackPoints.length === 0)) {
    return (
      <Card className="space-y-3">
        <h3 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
          {title}
        </h3>
        <p className="py-6 text-center font-inter text-[13px] text-[var(--text-muted)]">
          {emptyMessage ?? "No recorded sessions for this period yet."}
        </p>
      </Card>
    );
  }
  const maxCount = Math.max(1, ...items.map((i) => i.sessionCount));

  return (
    <Card className="space-y-4">
      <h3 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
        {title}
      </h3>
      <div ref={barsRef} className="space-y-3">
        {items.map((item) => {
          const val = item.sessionCount;
          const widthPct = Math.max(8, Math.round((val / maxCount) * 100));
          const inner = (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-3 font-inter text-[13px]">
                <span className="truncate font-medium text-[var(--text-primary)]">
                  {item.label}
                </span>
                <span className="shrink-0 text-[var(--text-secondary)]">
                  {val} {val === 1 ? unitLabel.replace(/s$/, "") : unitLabel}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                <div
                  data-ranked-bar
                  style={{ width: `${widthPct}%` }}
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300 ease-out"
                />
              </div>
            </div>
          );

          return onSelectItem ? (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectItem(item)}
              className="block w-full rounded-[8px] p-1 text-left transition-colors hover:bg-[var(--bg-canvas)]"
            >
              {inner}
            </button>
          ) : (
            <div key={item.id}>{inner}</div>
          );
        })}
      </div>
    </Card>
  );
}
