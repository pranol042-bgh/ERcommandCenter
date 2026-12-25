import { freeBeds } from "@/lib/incharge/placing";
import { isKpiView, isUnfollowed, type ViewKey } from "@/lib/incharge/views";
import { isLate, isNear, type Board, type Tile } from "@/lib/live/board";

interface Props {
  board: Board;
  view: ViewKey | null;
  onView: (view: ViewKey) => void;
  /** Takes the place of the numbers, which are then no longer true. */
  alert: string | null;
}

const TO_ANSWER = "border-2 border-dashed border-live-accent text-live-accent";

/**
 * One row: the team's screen on the wall already shows the state of the ER.
 * Here every number is the way to the patients behind it, and keeps its place.
 */
export function StatusStrip({ board, view, onView, alert }: Props) {
  if (alert) {
    return (
      <p role="alert" className="flex min-h-11 items-center justify-center rounded-lg bg-live-over px-4 text-center text-lg font-bold text-white">
        {alert}
      </p>
    );
  }

  const late = board.queue.filter(isLate);
  const near = board.queue.filter(isNear);
  const unplaced = board.tiles.filter((tile) => tile.unplaced).length;
  const leaving = board.tiles.filter((tile) => tile.leaving);
  const solid = (tiles: Tile[], tone: string, outline: string) =>
    tiles.length === 0 ? "" : tiles.some(isUnfollowed) ? tone : outline;

  const figure = (key: ViewKey, label: string, value: number | null, tone = "", pressed = view === key) => (
    <button
      key={key}
      type="button"
      aria-pressed={pressed}
      onClick={() => onView(key)}
      className={`flex h-11 min-w-0 flex-auto cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 whitespace-nowrap focus-visible:outline-3 focus-visible:outline-live-accent aria-pressed:outline-3 aria-pressed:outline-live-ink ${tone || "bg-live-card"}`}
    >
      {value === null ? null : (
        <b className={`min-w-[1ch] text-2xl leading-none tabular-nums ${value === 0 ? "text-live-faint" : ""}`}>{value}</b>
      )}
      <span className="truncate text-sm font-semibold max-[70rem]:text-[0.8125rem]">{label}</span>
    </button>
  );

  return (
    <nav aria-label="สถานะรวม" className="grid grid-cols-3 gap-1.5 md:flex md:flex-wrap">
      {figure("late", "เกิน / GCS ลด", late.length, solid(late, "bg-live-over text-white", "bg-live-card ring-2 ring-inset ring-live-missed"))}
      {figure("near", "ใกล้ครบ", near.length, solid(near, "bg-live-warn text-live-page", "bg-live-card ring-2 ring-inset ring-live-warn"))}
      {figure("unplaced", "ยังไม่ระบุเตียง", unplaced, unplaced ? TO_ANSWER : "")}
      {figure("leaving", "รอยืนยันออก", leaving.length, leaving.some((tile) => tile.leaving === "likely") ? TO_ANSWER : "")}
      {figure("free", "เตียงว่าง", freeBeds(board).regular.length)}
      {figure("all", "ใน ER", board.census.total)}
      {figure("opd", "OPD หน้า ER", board.opd.length)}
      {figure("long_stay", "เกิน 4 ชม.", board.census.longStay)}
      {figure(isKpiView(view) ? view! : "kpi", "KPI / SLA", null, "", isKpiView(view))}
    </nav>
  );
}
