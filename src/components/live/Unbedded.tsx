import type { Tile } from "@/lib/live/board";
import { bedLabel, stay } from "@/lib/live/format";
import { EsiBadge, PatientLine } from "./BedTile";

const COLUMNS = 3;
const ROWS = 3;

/** With 11 beds many patients wait without one, so they have a place of their own. */
export function Unbedded({ tiles, opd }: { tiles: Tile[]; opd: Tile[] }) {
  const opdLate = opd.filter((tile) => tile.tasks[0]?.clock.status === "overdue").length;
  const unplaced = tiles.filter((tile) => tile.unplaced).length;
  const cells = COLUMNS * ROWS;
  // The last cell says how many did not fit.
  const shown = tiles.length > cells ? tiles.slice(0, cells - 1) : tiles;
  return (
    <section className="min-w-0 rounded-lg bg-live-card px-3 py-1.5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg leading-normal font-bold">
          ไม่ได้อยู่ในเตียง <span className="text-base font-semibold text-live-soft">{tiles.length} ราย</span>
        </h2>
        <span className="text-base text-live-soft">
          ยังไม่ระบุเตียง <b className="text-live-ink">{unplaced}</b> · ไป OPD หน้า ER{" "}
          <b className="text-live-ink">{opd.length}</b>
          {opdLate > 0 ? ` (เกินเวลา ${opdLate})` : ""}
        </span>
      </div>
      <ul
        className="grid grid-flow-col grid-cols-3 gap-x-4"
        style={{ gridTemplateRows: `repeat(${ROWS}, 1.9rem)` }}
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
