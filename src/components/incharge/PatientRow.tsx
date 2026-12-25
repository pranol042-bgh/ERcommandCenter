import { openGcsDrop, type Tile } from "@/lib/live/board";
import { stay } from "@/lib/live/format";
import type { pendingIn } from "@/lib/incharge/views";
import { PlaceName } from "@/components/live/BedBadge";
import { Chip } from "./Chip";

interface Props {
  tile: Tile;
  /** What to show for this patient; it depends on which number was pressed. */
  pending: ReturnType<typeof pendingIn>;
  onPress: () => void;
}

/** One patient in the box on the right. The whole row opens them; nothing is recorded from here. */
export function PatientRow({ tile, pending, onPress }: Props) {
  const drop = openGcsDrop(tile) ? tile.gcsDrop : null;
  return (
    <li>
      <button
        type="button"
        data-patient={tile.id}
        onClick={onPress}
        className="flex min-h-[3.125rem] w-full cursor-pointer items-center gap-2 rounded-md bg-live-page py-0.5 pr-2 pl-1.5 text-left focus-visible:outline-3 focus-visible:outline-live-accent"
      >
        {tile.unplaced ? (
          <span className="w-12 shrink-0 text-center text-[0.8125rem] leading-tight font-bold text-live-accent">ระบุเตียง</span>
        ) : (
          <PlaceName tile={tile} className="h-10 w-12" size="text-2xl leading-none" small="text-[0.8125rem] leading-tight" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] leading-normal font-semibold">
            {drop ? (
              <span className="mr-1.5 rounded bg-live-over px-1.5 text-white">
                GCS ลด {drop.from}→{drop.to}
              </span>
            ) : null}
            {pending?.action ?? tile.phase}
          </span>
          <span className="block truncate text-[0.8125rem] leading-normal text-live-soft">
            {[tile.esi ? `ESI ${tile.esi}` : null, tile.displayName, pending?.owner].filter(Boolean).join(" · ")}
          </span>
        </span>
        {pending ? (
          <Chip clock={pending.clock} followed={pending.ackedAt !== null} />
        ) : (
          <span className="text-sm whitespace-nowrap text-live-soft tabular-nums">อยู่ {stay(tile.stayMinutes)}</span>
        )}
      </button>
    </li>
  );
}
