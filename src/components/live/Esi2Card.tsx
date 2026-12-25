import { ESI2_GOAL_PCT, TARGETS } from "@/config/er-live.config";
import { axisPosition, layoutAxis, type AxisSize } from "@/lib/live/axis";
import type { Tile } from "@/lib/live/board";
import { bedLabel, stay } from "@/lib/live/format";
import { percent } from "@/lib/live/stats";
import type { Tally } from "@/types/er-live";

/** The board is always 120rem wide, so the axis has a fixed length in rem. */
const AXIS: AxisSize = {
  width: 46,
  maxMinutes: 180,
  limitMinutes: TARGETS.esi2Stay.minutes,
  lanes: 3,
  gap: 0.25,
};
const LANE_HEIGHT = 1.4;

/** "รอ" alone is easily misread at this size, and here there is room to spell it out. */
const labelOf = (tile: Tile) => (tile.bed === null && !tile.unplaced && !tile.atOpd ? "นั่งรอ" : bedLabel(tile));
/** A room name needs more room than a number. */
const widthOf = (label: string) => (label.length > 7 ? 8.5 : label.length > 3 ? 6.75 : label.length > 2 ? 5.5 : 4.75);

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
  const limitLeft = axisPosition(limit, AXIS);
  const labels = tiles.map((tile) => {
    const label = labelOf(tile);
    return { tile, label, width: widthOf(label), overdue: tile.esi2?.status === "overdue" };
  });
  const { placed, hidden } = layoutAxis(
    labels.map(({ tile, width, overdue }) => ({ id: tile.id, minutes: tile.stayMinutes, overdue, width })),
    AXIS
  );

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
        <p className="flex justify-between text-base leading-normal text-live-soft">
          <span>
            ESI 2 ใน ER ตอนนี้ <b className="text-live-ink">{tiles.length}</b> · ใกล้ครบ{" "}
            <b className="text-live-ink">{near}</b> · เกินแล้ว <b className="text-live-ink">{over}</b>
          </span>
          <span className="text-sm leading-6">
            {hidden > 0 ? <b className="text-live-ink">อีก {hidden} รายไม่มีที่แสดง · </b> : null}
            ป้าย = เตียง + เวลาที่อยู่ (ชม.:นาที)
          </span>
        </p>
        <div className="relative h-[5.5rem]" style={{ width: `${AXIS.width}rem` }}>
          <div
            className="absolute top-0 right-0 bottom-5 rounded-r bg-live-over-wash"
            style={{ left: `${limitLeft}rem` }}
          />
          <div className="absolute inset-x-0 bottom-5 h-px bg-live-line" />
          <div className="absolute top-0 bottom-5 w-0.5 bg-live-over" style={{ left: `${limitLeft}rem` }} />
          {[0, 30, 60, 90, limit, 150, AXIS.maxMinutes].map((m) => (
            <span
              key={m}
              className={`absolute bottom-0 -translate-x-1/2 text-sm leading-none whitespace-nowrap ${
                m === limit ? "font-bold text-live-ink" : "text-live-faint"
              }`}
              style={{ left: `${axisPosition(m, AXIS)}rem` }}
            >
              {m === AXIS.maxMinutes ? `${m}+` : m}
              {m === limit ? " นาที" : ""}
            </span>
          ))}
          {labels.map(({ tile, label, width }) => {
            const at = placed.get(tile.id);
            if (!at) return null;
            const tone =
              tile.esi2?.status === "overdue"
                ? "bg-live-over text-white"
                : tile.esi2?.status === "warning"
                  ? "bg-live-warn text-live-page"
                  : "bg-live-raised text-live-ink";
            return (
              <span
                key={tile.id}
                data-axis-label
                className={`absolute flex h-5 items-center justify-between rounded pr-1.5 whitespace-nowrap ${tone}`}
                style={{ left: `${at.left}rem`, top: `${at.lane * LANE_HEIGHT}rem`, width: `${width}rem` }}
              >
                {/* Boxed, so that bed 3 at 1:06 cannot be read as one number. */}
                <span className={`flex h-full min-w-6 items-center justify-center rounded-l px-1.5 text-base leading-none font-bold ${tile.bed ? "bg-live-ink text-live-page" : "bg-live-page/30"}`}>
                  {label}
                </span>
                <span className="text-sm leading-none font-semibold tabular-nums">{stay(tile.stayMinutes)}</span>
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}
