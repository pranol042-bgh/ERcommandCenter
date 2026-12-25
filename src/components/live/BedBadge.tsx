import type { Tile } from "@/lib/live/board";
import { bedLabel } from "@/lib/live/format";

const TONES = {
  taken: "bg-live-ink text-live-page",
  /** An empty bed, or one outside the group being looked at: quieter, still readable. */
  quiet: "bg-live-raised text-live-ink",
  /** On a cell that is itself raised or coloured. */
  sunk: "bg-live-page text-live-ink",
};

interface BedBadgeProps {
  label: string;
  tone?: keyof typeof TONES;
  /** Size of the block and of the text in it. */
  className: string;
}

/**
 * The bed is what staff look for first, so its number has a solid light block
 * of its own. Nothing else on either screen may look like this, least of all
 * the ESI level, which is also a single digit.
 */
export function BedBadge({ label, tone = "taken", className }: BedBadgeProps) {
  return (
    <span className={`grid shrink-0 place-items-center rounded pt-[0.06em] text-center font-bold ${TONES[tone]} ${className}`}>
      {label}
    </span>
  );
}

/** Where a patient is, in a narrow column. Only a real bed gets the block; "?" and "รอ" are not beds. */
export function PlaceName({ tile, className, size, small }: { tile: Tile; className: string; size: string; small: string }) {
  const label = bedLabel(tile);
  const text = label.length > 3 ? small : size;
  if (tile.bed) return <BedBadge label={label} className={`${className} ${text}`} />;
  return <span className={`grid shrink-0 place-items-center font-bold whitespace-nowrap ${className} ${text}`}>{label}</span>;
}
