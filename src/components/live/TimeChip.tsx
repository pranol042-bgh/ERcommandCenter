import type { Clock } from "@/lib/live/clock";
import { countdown } from "@/lib/live/format";

/** Status is carried by the word and the fill together, never by colour alone. */
export function TimeChip({ clock, extra = 0 }: { clock: Clock; extra?: number }) {
  const tone =
    clock.status === "overdue"
      ? "bg-live-over text-white"
      : clock.status === "warning"
        ? "bg-live-warn text-live-page"
        : "bg-live-raised text-live-ink";
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <span className={`rounded px-2 py-0.5 text-lg font-bold leading-snug whitespace-nowrap ${tone}`}>
        {countdown(clock)}
        <span className="ml-0.5 text-sm font-semibold"> น.</span>
      </span>
      {extra > 0 ? <span className="text-sm font-semibold text-live-soft">+{extra}</span> : null}
    </span>
  );
}
