import { PATHWAY_LABELS, TARGETS } from "@/config/er-live.config";
import { freeBeds } from "@/lib/incharge/placing";
import { actionQueue, isLate, isNear, isUnfollowed, type ViewKey } from "@/lib/incharge/views";
import type { Board, Tile } from "@/lib/live/board";
import { stay } from "@/lib/live/format";
import { SLA_ROWS } from "@/lib/live/sla";
import { percent } from "@/lib/live/stats";
import type { PathwayKind, Stats24h } from "@/types/er-live";

interface Props {
  board: Board;
  stats: Stats24h;
  view: ViewKey | null;
  onView: (view: ViewKey) => void;
  /** Takes the place of the second row, so that nothing below it moves. */
  alert: string | null;
}

const pathwayLate = (tiles: Tile[]) =>
  tiles.filter((tile) => tile.steps.some((step) => step.clock?.status === "overdue")).length;

/** The state of the whole ER. Every number keeps its place and opens the patients behind it. */
export function StatusStrip({ board, stats, view, onView, alert }: Props) {
  const queue = actionQueue(board);
  const late = queue.filter(isLate);
  const near = queue.filter(isNear);
  const unplaced = board.tiles.filter((tile) => tile.unplaced).length;
  const free = freeBeds(board);
  const opdLate = board.opd.filter(isLate).length;
  const longest = Math.max(0, ...board.tiles.map((tile) => tile.stayMinutes));
  const solid = (tiles: Tile[], tone: string, outline: string) =>
    tiles.length === 0 ? "bg-live-card" : tiles.some(isUnfollowed) ? tone : outline;

  const figure = (key: ViewKey, label: React.ReactNode, value: number, note: string, tone = "bg-live-card") => (
    <button
      key={key}
      type="button"
      aria-pressed={view === key}
      onClick={() => onView(key)}
      className={`flex h-14 low-screen:h-12 min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-lg px-2.5 text-left focus-visible:outline-3 focus-visible:outline-live-accent aria-pressed:outline-3 aria-pressed:outline-live-ink max-lg:flex-col max-lg:items-start max-lg:justify-center max-lg:gap-0 max-lg:px-2 ${tone}`}
    >
      <b className={`text-3xl leading-none tabular-nums max-lg:text-2xl ${value === 0 ? "text-live-faint" : ""}`}>{value}</b>
      <span className="min-w-0 max-w-full">
        <span className="block truncate text-[0.9375rem] leading-snug font-semibold max-lg:text-sm max-md:text-xs">{label}</span>
        <span className="block truncate text-[0.8125rem] leading-snug max-lg:hidden">{note}</span>
      </span>
    </button>
  );

  const small = (key: ViewKey, label: string, value: number, over: number, pct?: number | null) => (
    <button
      key={key}
      type="button"
      aria-pressed={view === key}
      onClick={() => onView(key)}
      className="h-11 min-w-11 flex-auto whitespace-nowrap max-md:shrink-0 cursor-pointer rounded-md bg-live-card px-2 text-left max-[70rem]:px-1.5 focus-visible:outline-3 focus-visible:outline-live-accent aria-pressed:bg-live-raised aria-pressed:outline-3 aria-pressed:outline-live-ink"
    >
      <span className="block text-[0.8125rem] leading-snug whitespace-nowrap text-live-soft">{label}</span>
      <span className="flex h-5.5 items-center gap-1.5">
        <b className={`text-[1.0625rem] leading-none tabular-nums ${value === 0 ? "text-live-faint" : ""}`}>{value}</b>
        {over > 0 ? (
          <span className="rounded bg-live-over px-1.5 text-xs leading-[1.1875rem] font-bold whitespace-nowrap text-white">
            เกิน {over}
          </span>
        ) : null}
        {pct === undefined ? null : (
          <span className="ml-auto pl-1 text-[0.8125rem] text-live-soft tabular-nums">{pct === null ? "–" : `${pct}%`}</span>
        )}
      </span>
    </button>
  );

  return (
    <nav aria-label="สถานะรวม" className="flex flex-col gap-1.5">
      <div className="grid grid-cols-4 gap-1.5 md:grid-cols-7">
        {figure(
          "late",
          <>
            <span className="max-[70rem]:hidden">เกิน / GCS ลด</span>
            <span className="min-[70rem]:hidden">เกิน/GCS</span>
          </>,
          late.length,
          late.length ? `ยังไม่ตาม ${late.filter(isUnfollowed).length}` : "ไม่มี",
          solid(late, "bg-live-over text-white", "bg-live-card ring-2 ring-inset ring-live-missed")
        )}
        {figure(
          "near",
          "ใกล้ครบเวลา",
          near.length,
          near.length ? `ยังไม่ตาม ${near.filter(isUnfollowed).length}` : "ไม่มี",
          solid(near, "bg-live-warn text-live-page", "bg-live-card ring-2 ring-inset ring-live-warn")
        )}
        {figure(
          "unplaced",
          "ยังไม่ระบุเตียง",
          unplaced,
          unplaced ? "กดเพื่อลงเตียง" : "ครบทุกคน",
          unplaced ? "border-2 border-dashed border-live-accent text-live-accent" : "bg-live-card"
        )}
        {figure("free", "เตียงว่าง", free.regular.length, `เสริมว่าง ${free.extra.length}`)}
        {figure("all", "ใน ER", board.census.total, `บนเตียง ${board.occupiedBeds}/${board.bedCount}`)}
        {figure("opd", "OPD หน้า ER", board.opd.length, opdLate ? `เกินเวลา ${opdLate}` : "ไม่มีเกินเวลา")}
        {figure("long_stay", "อยู่เกิน 4 ชม.", board.census.longStay, `นานสุด ${stay(longest)}`)}
      </div>

      {alert ? (
        <p role="alert" className="flex min-h-11 items-center justify-center rounded-md bg-live-over px-4 text-center text-lg font-bold text-white">
          {alert}
        </p>
      ) : (
        <div className="flex flex-col gap-x-2.5 gap-y-1 max-md:overflow-x-auto lg:flex-row">
          <Group title="KPI" note="% 24 ชม.">
            {small(
              "esi2",
              `ESI 2 ≤${TARGETS.esi2Stay.minutes} น.`,
              board.esi2.length,
              board.esi2.filter((tile) => tile.esi2?.status === "overdue").length,
              percent(stats.esi2)
            )}
            {(Object.keys(PATHWAY_LABELS) as PathwayKind[]).map((kind) =>
              small(
                kind,
                kind === "acs" ? "ACS" : PATHWAY_LABELS[kind].title,
                board.pathways[kind].length,
                pathwayLate(board.pathways[kind]),
                percent(stats.pathways[kind].bundle)
              )
            )}
          </Group>
          <Group title="SLA" note="ที่ค้าง" grow>
            {SLA_ROWS.map(({ key, label }) => small(`sla:${key}`, label, board.sla[key].open, board.sla[key].overdue))}
          </Group>
        </div>
      )}
    </nav>
  );
}

function Group({ title, note, grow = false, children }: { title: string; note: string; grow?: boolean; children: React.ReactNode }) {
  return (
    <div className={`flex gap-1 ${grow ? "lg:flex-1" : ""}`}>
      <h2 className="shrink-0 self-center pr-1 text-[0.8125rem] leading-snug text-live-faint max-lg:w-16">
        <b className="block text-live-soft">{title}</b>
        {note}
      </h2>
      {children}
    </div>
  );
}
