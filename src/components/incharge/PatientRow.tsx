import type { Tile } from "@/lib/live/board";
import { bedLabel, stay } from "@/lib/live/format";
import type { pendingIn } from "@/lib/incharge/views";
import { openGcsDrop } from "@/lib/incharge/views";
import { Chip } from "./Chip";

interface Props {
  tile: Tile;
  /** What to show for this patient; it depends on which number was pressed. */
  pending: ReturnType<typeof pendingIn>;
  onPress: () => void;
}

/** One patient in the box on the right. The whole row opens them; nothing is recorded from here. */
export function PatientRow({ tile, pending, onPress }: Props) {
  const place = tile.unplaced ? "ระบุเตียง" : bedLabel(tile);
  const drop = openGcsDrop(tile) ? tile.gcsDrop : null;
  return (
    <li>
      <button
        type="button"
        data-patient={tile.id}
        onClick={onPress}
        className="flex min-h-[3.125rem] w-full cursor-pointer items-center gap-2 rounded-md bg-live-page py-0.5 pr-2 pl-1 text-left focus-visible:outline-3 focus-visible:outline-live-accent"
      >
        <span
          className={`w-12 shrink-0 text-center leading-tight font-bold ${tile.unplaced ? "text-live-accent" : ""} ${place.length > 3 ? "text-[0.8125rem]" : "text-xl"}`}
        >
          {place}
        </span>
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
          <span className="font-semibold tabular-nums">{stay(tile.stayMinutes)}</span>
        )}
      </button>
    </li>
  );
}
