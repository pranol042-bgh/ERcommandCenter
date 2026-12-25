/** Puts the ESI 2 labels on their time axis so that none overlap. Lengths are in rem. */

export interface AxisItem {
  id: string;
  minutes: number;
  overdue: boolean;
  width: number;
}

export interface AxisSize {
  width: number;
  maxMinutes: number;
  limitMinutes: number;
  lanes: number;
  gap: number;
}

export interface AxisLayout {
  placed: Map<string, { left: number; lane: number }>;
  /** No room left; the screen must say how many. */
  hidden: number;
}

export const axisPosition = (minutes: number, axis: AxisSize) =>
  (Math.min(minutes, axis.maxMinutes) / axis.maxMinutes) * axis.width;

/**
 * Each label goes as near its own time as there is room for, but never across
 * the limit: whatever stands on the red side is overdue, and nothing else is.
 * The longest stays choose first, so they are the last to be left out.
 */
export function layoutAxis(items: AxisItem[], axis: AxisSize): AxisLayout {
  const { gap } = axis;
  const limit = axisPosition(axis.limitMinutes, axis);
  const lanes = Array.from({ length: axis.lanes }, (): { left: number; right: number }[] => []);
  const placed: AxisLayout["placed"] = new Map();

  for (const { id, minutes, overdue, width } of [...items].sort((a, b) => b.minutes - a.minutes)) {
    const min = overdue ? limit + gap : 0;
    const max = (overdue ? axis.width : limit - gap) - width;
    const wanted = Math.min(Math.max(axisPosition(minutes, axis) - width / 2, min), max);
    let best: { left: number; lane: number } | null = null;
    for (const [lane, taken] of lanes.entries()) {
      const candidates = [wanted, ...taken.flatMap((t) => [t.left - gap - width, t.right + gap])];
      for (const left of candidates) {
        const free = taken.every((t) => left + width + gap <= t.left + 1e-6 || left >= t.right + gap - 1e-6);
        if (left < min || left > max || !free) continue;
        if (!best || Math.abs(left - wanted) < Math.abs(best.left - wanted)) best = { left, lane };
      }
    }
    if (!best) continue;
    lanes[best.lane].push({ left: best.left, right: best.left + width });
    placed.set(id, best);
  }
  return { placed, hidden: items.length - placed.size };
}
