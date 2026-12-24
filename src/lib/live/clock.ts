import { WARN_RATIO } from "@/config/er-live.config";

export type ClockStatus = "met" | "late" | "pending" | "warning" | "overdue";

export interface Clock {
  status: ClockStatus;
  targetMinutes: number;
  dueAt: number;
  /** Minutes taken when done, minutes running so far when not. */
  elapsedMinutes: number;
  /** Negative once overdue. Meaningless when done. */
  remainingMinutes: number;
}

export const MINUTE = 60_000;

export function runClock(
  start: string | number,
  done: string | null,
  targetMinutes: number,
  now: number
): Clock {
  const startMs = typeof start === "number" ? start : Date.parse(start);
  const dueAt = startMs + targetMinutes * MINUTE;
  const endMs = done ? Date.parse(done) : now;
  // Work done before the clock started (e.g. a prehospital ECG) counts as 0 min.
  const elapsedMinutes = Math.max(0, (endMs - startMs) / MINUTE);

  let status: ClockStatus;
  if (done) {
    status = endMs <= dueAt ? "met" : "late";
  } else if (now > dueAt) {
    status = "overdue";
  } else {
    status = elapsedMinutes >= targetMinutes * WARN_RATIO ? "warning" : "pending";
  }

  return { status, targetMinutes, dueAt, elapsedMinutes, remainingMinutes: (dueAt - now) / MINUTE };
}

/** A clock counts toward compliance once its outcome can no longer change. */
export function verdict(status: ClockStatus): boolean | null {
  if (status === "met") return true;
  if (status === "late" || status === "overdue") return false;
  return null;
}

export function needsAttention(status: ClockStatus): status is "warning" | "overdue" {
  return status === "warning" || status === "overdue";
}
