import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type {
  DateFormatPattern,
  MediaItemRecord,
  SessionRecord,
  TimeFormatMode,
} from "@/core/db/schema";
import { formatDurationCompact, formatRegionalDate } from "@/core/domain/datetime";
import {
  formatEntryDateDisplay,
  type ComparePeriodsResult,
  type TimelineEntry,
  type TimelineStatisticsSummary,
} from "@/core/domain/timeline";

export type ExportFormat = "pdf" | "csv";

export interface GeneratedExportResult {
  readonly blob: Blob;
  readonly bytes: Uint8Array;
  readonly filename: string;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly format: ExportFormat;
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function sanitizeExportFilenamePart(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48) || "Ulvenik";
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = text.replace(/\r/g, "");
  const out: string[] = [];
  for (const para of clean.split("\n")) {
    if (!para.trim()) {
      out.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let current = "";
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ` ${word}`;
      } else {
        out.push(current);
        current = word;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

async function createUlvenikPdf(
  title: string,
  subtitle: string,
  sections: readonly {
    readonly heading: string;
    readonly lines: readonly string[];
    readonly photoBytes?: readonly { readonly bytes: Uint8Array; readonly mimeType: string }[];
  }[],
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let page = pdf.addPage([595.28, 841.89]); // A4
  const marginX = 46;
  const maxWidth = 595.28 - marginX * 2;
  let y = 795;

  const ensureSpace = (needed: number) => {
    if (y - needed < 54) {
      page = pdf.addPage([595.28, 841.89]);
      y = 795;
    }
  };

  // Header
  page.drawText("ULVENIK", {
    x: marginX,
    y,
    size: 10,
    font: fontBold,
    color: rgb(0.18, 0.36, 0.31),
  });
  y -= 20;

  for (const titleLine of wrapText(title, 62)) {
    page.drawText(titleLine, {
      x: marginX,
      y,
      size: 18,
      font: fontBold,
      color: rgb(0.08, 0.08, 0.08),
    });
    y -= 22;
  }

  for (const subLine of wrapText(subtitle, 85)) {
    page.drawText(subLine, {
      x: marginX,
      y,
      size: 10,
      font: fontRegular,
      color: rgb(0.35, 0.35, 0.35),
    });
    y -= 14;
  }

  y -= 6;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: marginX + maxWidth, y },
    thickness: 1,
    color: rgb(0.82, 0.82, 0.82),
  });
  y -= 18;

  for (const sec of sections) {
    ensureSpace(40);
    for (const hLine of wrapText(sec.heading, 72)) {
      ensureSpace(16);
      page.drawText(hLine, {
        x: marginX,
        y,
        size: 12,
        font: fontBold,
        color: rgb(0.12, 0.12, 0.12),
      });
      y -= 15;
    }

    for (const rawLine of sec.lines) {
      for (const wrapped of wrapText(rawLine, 86)) {
        ensureSpace(14);
        page.drawText(wrapped, {
          x: marginX,
          y,
          size: 9.5,
          font: fontRegular,
          color: rgb(0.24, 0.24, 0.24),
        });
        y -= 13;
      }
    }

    if (sec.photoBytes && sec.photoBytes.length > 0) {
      let thumbX = marginX;
      for (const pic of sec.photoBytes.slice(0, 3)) {
        try {
          const embedded =
            pic.mimeType === "image/png"
              ? await pdf.embedPng(pic.bytes)
              : await pdf.embedJpg(pic.bytes);
          const scale = Math.min(72 / embedded.width, 54 / embedded.height, 1);
          const w = embedded.width * scale;
          const h = embedded.height * scale;
          ensureSpace(h + 12);
          page.drawImage(embedded, { x: thumbX, y: y - h, width: w, height: h });
          thumbX += w + 8;
        } catch {
          // Skip unembeddable photo format gracefully without halting export
        }
      }
      y -= 62;
    }

    y -= 10;
  }

  return pdf.save();
}

export async function generateTimelineExportFile(params: {
  readonly scopeLabel: string;
  readonly entries: readonly TimelineEntry[];
  readonly format: ExportFormat;
  readonly dateFormat: DateFormatPattern;
  readonly timeFormat: TimeFormatMode;
  readonly timeZoneIana: string;
  readonly exportDateIso: string;
  readonly photoBytesLoader?: (
    mediaId: string,
  ) => Promise<{ readonly bytes: Uint8Array; readonly mimeType: string } | null>;
}): Promise<GeneratedExportResult> {
  const dateTag = params.exportDateIso.slice(0, 10);
  const safeScope = sanitizeExportFilenamePart(params.scopeLabel);

  if (params.format === "csv") {
    const header = [
      "Dog",
      "Category",
      "Title",
      "Original Date",
      "Duration",
      "Summary",
      "Notes",
      "Rewards",
      "Equipment",
      "Attachments",
    ]
      .map(escapeCsvCell)
      .join(",");

    const rows = params.entries.map((e) =>
      [
        e.dogName,
        e.categoryLabel,
        e.title,
        formatEntryDateDisplay(
          e,
          params.dateFormat,
          params.timeFormat,
          params.timeZoneIana,
        ),
        e.durationSeconds > 0 ? formatDurationCompact(e.durationSeconds) : "",
        e.summaryLine ?? "",
        e.notes ?? "",
        e.rewardsText ?? "",
        e.equipmentText ?? "",
        e.attachmentNames.join("; "),
      ]
        .map(escapeCsvCell)
        .join(","),
    );

    const csvString = [header, ...rows].join("\r\n");
    const bytes = new TextEncoder().encode(csvString);
    const mimeType = "text/csv;charset=utf-8";
    const blob = new Blob([bytes], { type: mimeType });
    return {
      blob,
      bytes,
      filename: `Ulvenik_Timeline_${safeScope}_${dateTag}.csv`,
      mimeType,
      byteSize: bytes.byteLength,
      format: "csv",
    };
  }

  const sections = await Promise.all(
    params.entries.map(async (e) => {
      const lines: string[] = [
        `${e.dogName} · ${e.categoryLabel} · ${formatEntryDateDisplay(e, params.dateFormat, params.timeFormat, params.timeZoneIana)}`,
      ];
      if (e.durationSeconds > 0) {
        lines.push(`Duration: ${formatDurationCompact(e.durationSeconds)}`);
      }
      if (e.summaryLine) lines.push(`Details: ${e.summaryLine}`);
      if (e.rewardsText) lines.push(`Rewards: ${e.rewardsText}`);
      if (e.equipmentText) lines.push(`Equipment: ${e.equipmentText}`);
      if (e.notes) lines.push(`Notes: ${e.notes}`);
      if (e.attachmentNames.length > 0) {
        lines.push(`Attachments: ${e.attachmentNames.join(", ")}`);
      }

      const photoBytes: { readonly bytes: Uint8Array; readonly mimeType: string }[] = [];
      if (params.photoBytesLoader) {
        for (const id of e.mediaIds.slice(0, 3)) {
          const loaded = await params.photoBytesLoader(id);
          if (loaded) photoBytes.push(loaded);
        }
      }

      return { heading: e.title, lines, photoBytes };
    }),
  );

  const bytes = await createUlvenikPdf(
    `Timeline Export · ${params.scopeLabel}`,
    `Generated ${dateTag} · ${params.entries.length} event${params.entries.length === 1 ? "" : "s"}`,
    sections,
  );
  const mimeType = "application/pdf";
  const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
  return {
    blob,
    bytes,
    filename: `Ulvenik_Timeline_${safeScope}_${dateTag}.pdf`,
    mimeType,
    byteSize: bytes.byteLength,
    format: "pdf",
  };
}

export async function generateCompareExportFile(params: {
  readonly dogName: string;
  readonly categoryLabel: string;
  readonly firstRangeLabel: string;
  readonly secondRangeLabel: string;
  readonly result: ComparePeriodsResult;
  readonly format: ExportFormat;
  readonly exportDateIso: string;
}): Promise<GeneratedExportResult> {
  const dateTag = params.exportDateIso.slice(0, 10);
  const safeDog = sanitizeExportFilenamePart(params.dogName);

  if (params.format === "csv") {
    const header = [
      "Category",
      `${params.firstRangeLabel} (${params.result.firstDays} days)`,
      `${params.secondRangeLabel} (${params.result.secondDays} days)`,
      "Difference",
    ]
      .map(escapeCsvCell)
      .join(",");

    const rows = params.result.rows.map((r) =>
      [
        r.label,
        r.firstCount,
        r.secondCount,
        r.diff > 0 ? `+${r.diff}` : String(r.diff),
      ]
        .map(escapeCsvCell)
        .join(","),
    );
    const bytes = new TextEncoder().encode([header, ...rows].join("\r\n"));
    const mimeType = "text/csv;charset=utf-8";
    return {
      blob: new Blob([bytes], { type: mimeType }),
      bytes,
      filename: `Ulvenik_Compare_${safeDog}_${dateTag}.csv`,
      mimeType,
      byteSize: bytes.byteLength,
      format: "csv",
    };
  }

  const bytes = await createUlvenikPdf(
    `Recorded Activity Comparison · ${params.dogName}`,
    `Scope: ${params.categoryLabel} | ${params.firstRangeLabel} (${params.result.firstDays}d) vs ${params.secondRangeLabel} (${params.result.secondDays}d)`,
    [
      {
        heading: "Recorded Events Comparison",
        lines: params.result.rows.map((r) => {
          const signDiff = r.diff > 0 ? `+${r.diff}` : String(r.diff);
          return `${r.label}: ${r.firstCount} vs ${r.secondCount} (Difference: ${signDiff})`;
        }),
      },
    ],
  );
  const mimeType = "application/pdf";
  return {
    blob: new Blob([new Uint8Array(bytes)], { type: mimeType }),
    bytes,
    filename: `Ulvenik_Compare_${safeDog}_${dateTag}.pdf`,
    mimeType,
    byteSize: bytes.byteLength,
    format: "pdf",
  };
}

export async function generateStatisticsExportFile(params: {
  readonly dogName: string;
  readonly rangeLabel: string;
  readonly stats: TimelineStatisticsSummary;
  readonly format: ExportFormat;
  readonly exportDateIso: string;
}): Promise<GeneratedExportResult> {
  const dateTag = params.exportDateIso.slice(0, 10);
  const safeDog = sanitizeExportFilenamePart(params.dogName);

  if (params.format === "csv") {
    const lines = [
      ["Summary", "Count"].map(escapeCsvCell).join(","),
      ["Total Recorded Events", params.stats.total].map(escapeCsvCell).join(","),
      ...params.stats.byCategory.map((c) =>
        [c.label, c.count].map(escapeCsvCell).join(","),
      ),
      "",
      ["Period Bucket", "Count"].map(escapeCsvCell).join(","),
      ...params.stats.buckets.map((b) =>
        [b.isPartial ? `${b.label} (in progress)` : b.label, b.count]
          .map(escapeCsvCell)
          .join(","),
      ),
    ];
    const bytes = new TextEncoder().encode(lines.join("\r\n"));
    const mimeType = "text/csv;charset=utf-8";
    return {
      blob: new Blob([bytes], { type: mimeType }),
      bytes,
      filename: `Ulvenik_Statistics_${safeDog}_${dateTag}.csv`,
      mimeType,
      byteSize: bytes.byteLength,
      format: "csv",
    };
  }

  const bytes = await createUlvenikPdf(
    `Timeline Statistics · ${params.dogName}`,
    `Period: ${params.rangeLabel} · Total Recorded Events: ${params.stats.total}`,
    [
      {
        heading: "Records by Category",
        lines: params.stats.byCategory.map((c) => `${c.label}: ${c.count}`),
      },
      {
        heading: "Recorded Events Over Time",
        lines: params.stats.buckets.map(
          (b) => `${b.label}${b.isPartial ? " (in progress)" : ""}: ${b.count}`,
        ),
      },
    ],
  );
  const mimeType = "application/pdf";
  return {
    blob: new Blob([new Uint8Array(bytes)], { type: mimeType }),
    bytes,
    filename: `Ulvenik_Statistics_${safeDog}_${dateTag}.pdf`,
    mimeType,
    byteSize: bytes.byteLength,
    format: "pdf",
  };
}

export async function generateSingleSessionExportFile(params: {
  readonly session: SessionRecord;
  readonly dogName: string;
  readonly attachedMedia: readonly MediaItemRecord[];
  readonly format: ExportFormat;
  readonly dateFormat: DateFormatPattern;
  readonly timeZoneIana: string;
  readonly includeNotes?: boolean;
}): Promise<GeneratedExportResult> {
  const safeDog = sanitizeExportFilenamePart(params.dogName);
  const safeTitle = sanitizeExportFilenamePart(params.session.title);
  const origYmd = params.session.originalDate.slice(0, 10);
  const dateDisplay = formatRegionalDate(
    params.session.originalDate,
    params.dateFormat,
    params.timeZoneIana,
  );
  const attachments = params.attachedMedia.map((m) => m.fileName).join(", ");

  if (params.format === "csv") {
    const header = [
      "Dog",
      "Session Type",
      "Title",
      "Original Date",
      "Duration",
      "Notes",
      "Attachments",
    ]
      .map(escapeCsvCell)
      .join(",");
    const row = [
      params.dogName,
      params.session.category === "sc" ? "S&C Session" : "Training Session",
      params.session.title,
      dateDisplay,
      params.session.durationSeconds > 0
        ? formatDurationCompact(params.session.durationSeconds)
        : "",
      params.includeNotes !== false ? params.session.notes ?? "" : "",
      attachments,
    ]
      .map(escapeCsvCell)
      .join(",");
    const bytes = new TextEncoder().encode([header, row].join("\r\n"));
    const mimeType = "text/csv;charset=utf-8";
    return {
      blob: new Blob([bytes], { type: mimeType }),
      bytes,
      filename: `Ulvenik_${safeDog}_${safeTitle}_${origYmd}.csv`,
      mimeType,
      byteSize: bytes.byteLength,
      format: "csv",
    };
  }

  const lines = [
    `Dog: ${params.dogName}`,
    `Date: ${dateDisplay}`,
    params.session.durationSeconds > 0
      ? `Duration: ${formatDurationCompact(params.session.durationSeconds)}`
      : "Duration: Not recorded",
  ];
  if (params.includeNotes !== false && params.session.notes) {
    lines.push(`Notes: ${params.session.notes}`);
  }
  if (attachments) lines.push(`Attachments: ${attachments}`);

  const bytes = await createUlvenikPdf(
    params.session.title,
    `${params.dogName} · ${dateDisplay}`,
    [{ heading: "Session Record", lines }],
  );
  const mimeType = "application/pdf";
  return {
    blob: new Blob([new Uint8Array(bytes)], { type: mimeType }),
    bytes,
    filename: `Ulvenik_${safeDog}_${safeTitle}_${origYmd}.pdf`,
    mimeType,
    byteSize: bytes.byteLength,
    format: "pdf",
  };
}

export function triggerFileDownload(result: GeneratedExportResult): void {
  const url = URL.createObjectURL(result.blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = result.filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function shareExportFile(
  result: GeneratedExportResult,
): Promise<"shared" | "cancelled" | "unsupported"> {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
    return "unsupported";
  }
  try {
    const file = new File([result.blob], result.filename, { type: result.mimeType });
    if (
      typeof navigator.canShare === "function" &&
      !navigator.canShare({ files: [file] })
    ) {
      return "unsupported";
    }
    await navigator.share({ title: result.filename, files: [file] });
    return "shared";
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return "cancelled";
    }
    return "unsupported";
  }
}
