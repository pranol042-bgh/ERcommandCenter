import { ESI2_GOAL_PCT, TARGETS } from "@/config/er-live.config";
import type { Tile } from "@/lib/live/board";
import { bedLabel, stay } from "@/lib/live/format";
import { percent } from "@/lib/live/stats";
import type { Tally } from "@/types/er-live";

const AXIS_MAX = 180;
/** Room a marker needs, in % of the axis. A room name is longer than a number. */
const markerWidth = (tile: Tile) => (bedLabel(tile).length > 3 ? 14 : 9);
const LANES = 3;

interface Placed {
  tile: Tile;
  left: number;
  lane: number;
}

function place(tiles: Tile[]): Placed[] {
  const laneEnds = Array<number>(LANES).fill(-Infinity);
  return [...tiles]
    .sort((a, b) => a.stayMinutes - b.stayMinutes)
    .map((tile) => {
      const left = (Math.min(tile.stayMinutes, AXIS_MAX) / AXIS_MAX) * 100;
      const half = markerWidth(tile) / 2;
      const free = laneEnds.findIndex((end) => left - half >= end);
      const lane = free === -1 ? laneEnds.indexOf(Math.min(...laneEnds)) : free;
      laneEnds[lane] = left + half;
      return { tile, left, lane };
    });
}

interface Props {
  tiles: Tile[];
  tally: Tally;
  /** How many in the tally left by moving to observation. */
  toObservation: number;
}

export function Esi2Card({ tiles, tally, toObservation }: Props) {
  const pct = percent(tally);
  const belowGoal = pct !== null && pct < ESI2_GOAL_PCT;
  const limit = TARGETS.esi2Stay.minutes;
  const over = tiles.filter((t) => t.esi2?.status === "overdue").length;
  const near = tiles.filter((t) => t.esi2?.status === "warning").length;
  const limitLeft = (limit / AXIS_MAX) * 100;

  return (
    <section className="flex min-w-0 gap-6 rounded-lg bg-live-card px-4 py-2.5">
      <div className="w-72 shrink-0">
        <h2 className="text-lg font-semibold leading-normal">ESI 2 ออกจาก ER ใน {limit} นาที</h2>
        <div className="flex items-baseline gap-3">
          <span className="text-6xl font-bold leading-none">{pct === null ? "–" : `${pct}%`}</span>
          <span className={`text-lg font-bold ${belowGoal ? "text-live-missed" : "text-live-ok"}`}>
            {pct === null ? "" : belowGoal ? "▼ ต่ำกว่าเป้า" : "✓ ถึงเป้า"}
          </span>
        </div>
        <p className="text-sm leading-normal text-live-soft">
          {tally.met}/{tally.total} ใน 24 ชม. (ไป Obs {toObservation}) · เป้า ≥{ESI2_GOAL_PCT}%
        </p>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-base leading-normal text-live-soft">
          ESI 2 ใน ER ตอนนี้ <b className="text-live-ink">{tiles.length}</b> · ใกล้ครบ{" "}
          <b className="text-live-ink">{near}</b> · เกินแล้ว <b className="text-live-ink">{over}</b>
        </p>
        <div className="relative mr-8 h-[5.25rem]">
          <div
            className="absolute top-0 right-0 bottom-5 rounded-r bg-live-over-wash"
            style={{ left: `${limitLeft}%` }}
          />
          <div className="absolute inset-x-0 bottom-5 h-px bg-live-line" />
          <div className="absolute top-0 bottom-5 w-0.5 bg-live-over" style={{ left: `${limitLeft}%` }} />
          {[0, 30, 60, 90, limit, 150, AXIS_MAX].map((m) => (
            <span
              key={m}
              className={`absolute bottom-0 -translate-x-1/2 text-sm leading-none ${
                m === limit ? "font-bold text-live-ink" : "text-live-faint"
              }`}
              style={{ left: `${(m / AXIS_MAX) * 100}%` }}
            >
              {m === AXIS_MAX ? `${m}+` : m}
              {m === limit ? " นาที" : ""}
            </span>
          ))}
          {place(tiles).map(({ tile, left, lane }) => (
            <span
              key={tile.id}
              className={`absolute -translate-x-1/2 rounded px-1.5 text-base font-bold leading-snug whitespace-nowrap ring-2 ring-live-card ${
                tile.esi2?.status === "overdue"
                  ? "bg-live-over text-white"
                  : tile.esi2?.status === "warning"
                    ? "bg-live-warn text-live-page"
                    : "bg-live-raised text-live-ink"
              }`}
              style={{ left: `${left}%`, top: `${lane * 1.35}rem` }}
            >
              {/* Boxed, so that bed 3 at 1:06 cannot be read as one number. */}
              <span className="rounded-sm bg-live-page/30 px-1">{bedLabel(tile)}</span>
              <span className="ml-1 text-sm font-semibold tabular-nums">{stay(tile.stayMinutes)}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
