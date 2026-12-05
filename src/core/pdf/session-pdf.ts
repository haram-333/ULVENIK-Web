import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { SessionRecord } from "@/core/db/schema";
import { formatDurationCompact } from "@/core/domain/datetime";

export interface SessionPdfPayload {
  readonly session: SessionRecord;
  readonly dogName: string;
  readonly skillItemsDisplay: readonly {
    readonly skillName: string;
    readonly exerciseName?: string;
    readonly successRatePercent?: number | null;
  }[];
  readonly scItemsDisplay: readonly {
    readonly activityName: string;
    readonly metricsSummary: string;
  }[];
  readonly sportItemsDisplay?: readonly {
    readonly sportName: string;
    readonly summary: string;
  }[];
  readonly rewardNames: readonly string[];
  readonly equipmentNames: readonly string[];
  readonly mediaFileNames: readonly string[];
}

function wrapText(text: string, maxChars = 78): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const w of words) {
      if ((current + " " + w).trim().length <= maxChars) {
        current = (current + " " + w).trim();
      } else {
        if (current) lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * Builds a genuine downloadable binary PDF document using `pdf-lib`
 * for Saved Session Details (`Export as PDF` in 3-dot overflow menu).
 */
export async function generateSessionPdfBytes(
  payload: SessionPdfPayload,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  let page = doc.addPage([595.28, 841.89]); // A4
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  let y = 795;
  const left = 50;

  const ensureSpace = (needed = 24) => {
    if (y - needed < 50) {
      page = doc.addPage([595.28, 841.89]);
      y = 795;
    }
  };

  const drawHeading = (txt: string, size = 13) => {
    ensureSpace(28);
    y -= 10;
    page.drawText(txt, {
      x: left,
      y,
      size,
      font: fontBold,
      color: rgb(0.184, 0.365, 0.314), // Ulvenik Forest Green #2F5D50
    });
    y -= size + 6;
  };

  const drawBodyLine = (txt: string, bold = false, size = 10.5) => {
    for (const line of wrapText(txt, 82)) {
      ensureSpace(16);
      page.drawText(line, {
        x: left,
        y,
        size,
        font: bold ? fontBold : fontReg,
        color: rgb(0.12, 0.12, 0.12),
      });
      y -= 15;
    }
  };

  // Document Header
  page.drawText("ULVENIK  |  SESSION RECORD", {
    x: left,
    y,
    size: 10,
    font: fontBold,
    color: rgb(0.184, 0.365, 0.314),
  });
  y -= 24;

  page.drawText(payload.session.title, {
    x: left,
    y,
    size: 20,
    font: fontBold,
    color: rgb(0.08, 0.08, 0.08),
  });
  y -= 24;

  const dateStr = new Date(payload.session.originalDate).toUTCString();
  const durationStr =
    payload.session.durationSeconds > 0
      ? formatDurationCompact(payload.session.durationSeconds)
      : "Not recorded";

  drawBodyLine(`Dog: ${payload.dogName}`);
  drawBodyLine(
    `Type: ${
      payload.session.category === "sc"
        ? "Strength & Conditioning"
        : payload.session.category === "sport"
          ? "Sport Session"
          : "Training"
    }`,
  );
  drawBodyLine(`Recorded Date & Time: ${dateStr}`);
  drawBodyLine(`Duration: ${durationStr}`);
  if (payload.session.locationName) {
    drawBodyLine(`Location: ${payload.session.locationName}`);
  }
  if (payload.session.rating) {
    drawBodyLine(`Session Rating: ${payload.session.rating.replace("_", " ").toUpperCase()}`);
  }
  if (payload.session.purpose) {
    drawHeading("Purpose");
    drawBodyLine(payload.session.purpose);
  }

  if (payload.skillItemsDisplay.length > 0) {
    drawHeading("Skills & Exercises");
    for (const item of payload.skillItemsDisplay) {
      const exPart = item.exerciseName ? ` — ${item.exerciseName}` : "";
      const srPart =
        typeof item.successRatePercent === "number"
          ? ` (Success Rate: ${item.successRatePercent}%)`
          : "";
      drawBodyLine(`• ${item.skillName}${exPart}${srPart}`);
    }
  }

  if (payload.scItemsDisplay.length > 0) {
    drawHeading("Strength & Conditioning Activities");
    for (const item of payload.scItemsDisplay) {
      drawBodyLine(
        `• ${item.activityName}${item.metricsSummary ? ` (${item.metricsSummary})` : ""}`,
      );
    }
  }

  if (payload.sportItemsDisplay && payload.sportItemsDisplay.length > 0) {
    drawHeading("Sports Practised");
    for (const item of payload.sportItemsDisplay) {
      drawBodyLine(
        `• ${item.sportName}${item.summary ? ` — ${item.summary}` : ""}`,
      );
    }
  }

  if (payload.rewardNames.length > 0) {
    drawHeading("Rewards Used");
    drawBodyLine(payload.rewardNames.join(", "));
  }

  if (payload.equipmentNames.length > 0) {
    drawHeading("Equipment Used");
    drawBodyLine(payload.equipmentNames.join(", "));
  }

  if (payload.session.notes) {
    drawHeading("Session Notes");
    drawBodyLine(payload.session.notes);
  }

  if (payload.mediaFileNames.length > 0) {
    drawHeading("Attached Media");
    for (const fname of payload.mediaFileNames) {
      drawBodyLine(`• ${fname}`);
    }
  }

  return doc.save();
}
