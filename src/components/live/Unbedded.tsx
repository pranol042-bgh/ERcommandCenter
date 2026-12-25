import type { Tile } from "@/lib/live/board";
import { bedLabel, stay } from "@/lib/live/format";
import { EsiBadge, PatientLine } from "./BedTile";

const COLUMNS = 4;
const ROWS = 3;

/** With 11 beds many patients never get one, so they have a place of their own. */
export function Unbedded({ tiles }: { tiles: Tile[] }) {
  const unplaced = tiles.filter((tile) => tile.unplaced).length;
  const cells = COLUMNS * ROWS;
  // The last cell says how many did not fit.
  const shown = tiles.length > cells ? tiles.slice(0, cells - 1) : tiles;
  return (
    <section className="rounded-lg bg-live-card px-3 py-1.5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg leading-normal font-bold">
          ไม่ได้อยู่ในเตียง <span className="text-base font-semibold text-live-soft">{tiles.length} ราย</span>
        </h2>
        <span className="text-sm text-live-soft">? ยังไม่ระบุเตียง {unplaced} ราย</span>
      </div>
      <ul
        className="grid grid-flow-col grid-cols-4 gap-x-4"
        style={{ gridTemplateRows: `repeat(${ROWS}, 2rem)` }}
      >
        {shown.map((tile) => (
          <li key={tile.id} className="flex min-w-0 items-center gap-2 border-t border-live-line text-base">
            <span className="w-5 shrink-0 text-center font-bold">{bedLabel(tile)}</span>
            <EsiBadge esi={tile.esi} />
            <span className="flex min-w-0 flex-1 text-live-soft">
              <PatientLine tile={tile} />
            </span>
            <StayTime tile={tile} />
          </li>
        ))}
        {tiles.length > cells ? (
          <li className="flex items-center border-t border-live-line font-semibold text-live-soft">
            อีก {tiles.length - shown.length} ราย
          </li>
        ) : null}
      </ul>
      {tiles.length === 0 ? <p className="-mt-24 h-24 text-base text-live-soft">ทุกคนอยู่ในเตียงแล้ว</p> : null}
    </section>
  );
}

/** Marked when something is due; what exactly is in the action queue. */
function StayTime({ tile }: { tile: Tile }) {
  const status = tile.tasks[0]?.clock.status;
  const tone =
    status === "overdue"
      ? "rounded bg-live-over px-1.5 text-white"
      : status === "warning"
        ? "rounded bg-live-warn px-1.5 text-live-page"
        : "";
  return <span className={`shrink-0 font-bold tabular-nums ${tone}`}>{stay(tile.stayMinutes)}</span>;
}
