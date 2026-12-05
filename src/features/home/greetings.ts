/**
 * Approved 15 Rotating Dashboard Greetings (Ulvenik_Review_v07.txt Pages 2-3).
 * Cycles through a shuffled queue without repeating consecutive app launches,
 * using the logged-in user's first name when available.
 */

export interface GreetingTemplate {
  readonly withName: (firstName: string) => string;
  readonly withoutName: string;
}

export const APPROVED_DASHBOARD_GREETINGS: readonly GreetingTemplate[] = [
  {
    withName: (n) => `Ready to work, ${n}?`,
    withoutName: "Ready to work?",
  },
  {
    withName: (n) => `Let's get to work, ${n}.`,
    withoutName: "Let's get to work.",
  },
  {
    withName: (n) => `Every session counts, ${n}.`,
    withoutName: "Every session counts.",
  },
  {
    withName: (n) => `The work continues, ${n}.`,
    withoutName: "The work continues.",
  },
  {
    withName: (n) => `Back at it, ${n}?`,
    withoutName: "Back at it?",
  },
  {
    withName: () => "Progress is earned.",
    withoutName: "Progress is earned.",
  },
  {
    withName: () => "Another day. Another session.",
    withoutName: "Another day. Another session.",
  },
  {
    withName: (n) => `Keep building, ${n}.`,
    withoutName: "Keep building.",
  },
  {
    withName: () => "Consistency builds progress.",
    withoutName: "Consistency builds progress.",
  },
  {
    withName: () => "Time to put the work in.",
    withoutName: "Time to put the work in.",
  },
  {
    withName: () => "Strong foundations. Lasting progress.",
    withoutName: "Strong foundations. Lasting progress.",
  },
  {
    withName: (n) => `Let's make progress, ${n}.`,
    withoutName: "Let's make progress.",
  },
  {
    withName: (n) => `The journey continues, ${n}.`,
    withoutName: "The journey continues.",
  },
  {
    withName: (n) => `Make today count, ${n}.`,
    withoutName: "Make today count.",
  },
  {
    withName: () => "Built through consistency.",
    withoutName: "Built through consistency.",
  },
];

const QUEUE_STORAGE_KEY = "ulvenik.greeting_queue.v1";

function shuffleIndices(length: number, avoidFirst?: number): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (avoidFirst !== undefined && arr[0] === avoidFirst && arr.length > 1) {
    [arr[0], arr[1]] = [arr[1], arr[0]];
  }
  return arr;
}

export function pickNextGreetingIndex(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(QUEUE_STORAGE_KEY);
    const parsed: { queue: number[]; lastShown?: number } = raw
      ? JSON.parse(raw)
      : { queue: [] };

    let queue = Array.isArray(parsed.queue) ? parsed.queue : [];
    if (queue.length === 0) {
      queue = shuffleIndices(
        APPROVED_DASHBOARD_GREETINGS.length,
        parsed.lastShown,
      );
    }
    const [nextIdx, ...rest] = queue;
    window.localStorage.setItem(
      QUEUE_STORAGE_KEY,
      JSON.stringify({ queue: rest, lastShown: nextIdx }),
    );
    return nextIdx ?? 0;
  } catch {
    return 0;
  }
}

export function formatDashboardGreeting(
  index: number,
  firstName?: string | null,
): string {
  const entry =
    APPROVED_DASHBOARD_GREETINGS[
      Math.abs(index) % APPROVED_DASHBOARD_GREETINGS.length
    ];
  const clean = (firstName ?? "").trim();
  return clean ? entry.withName(clean) : entry.withoutName;
}
