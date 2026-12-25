import type { Clock } from "@/lib/live/clock";
import { countdown } from "@/lib/live/format";

interface Props {
  clock: Clock;
  /** Somebody has taken it on: an outline, so that solid colour always means "nobody has yet". */
  followed?: boolean;
  small?: boolean;
}

export function Chip({ clock, followed = false, small = false }: Props) {
  const tone =
    clock.status === "overdue"
      ? followed
        ? "ring-[1.5px] ring-inset ring-live-missed text-live-missed"
        : "bg-live-over text-white"
      : clock.status === "warning"
        ? followed
          ? "ring-[1.5px] ring-inset ring-live-warn text-live-warn"
          : "bg-live-warn text-live-page"
        : "bg-live-raised text-live-ink";
  return (
    <span
      className={`shrink-0 rounded font-bold whitespace-nowrap ${small ? "px-1.5 text-sm leading-5" : "px-2 text-base leading-[1.625rem] cell-low:leading-6 cell-narrow:px-1 cell-narrow:text-xs cell-narrow:leading-5"} ${tone}`}
    >
      {followed ? "✓ " : ""}
      {countdown(clock)}
      <span className="text-xs font-semibold"> น.</span>
    </span>
  );
}
