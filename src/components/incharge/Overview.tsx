import { PATHWAY_LABELS, TARGETS } from "@/config/er-live.config";
import { needsAction, type ViewKey } from "@/lib/incharge/views";
import type { Board, Tile } from "@/lib/live/board";
import { SLA_ROWS } from "@/lib/live/sla";
import { percent } from "@/lib/live/stats";
import type { PathwayKind, Stats24h } from "@/types/er-live";

interface Props {
  board: Board;
  stats: Stats24h;
  view: ViewKey;
  onView: (view: ViewKey) => void;
}

const overdue = (tiles: Tile[]) =>
  tiles.filter((tile) => tile.tasks.some((task) => task.clock.status === "overdue")).length;
const pathwayOverdue = (tiles: Tile[]) =>
  tiles.filter((tile) => tile.steps.some((step) => step.clock?.status === "overdue")).length;

export function Overview({ board, stats, view, onView }: Props) {
  const row = (key: ViewKey, label: string, count: number, late = 0, pct?: number | null) => (
    <Row key={key} {...{ label, count, late, pct }} active={view === key} onClick={() => onView(key)} />
  );
  return (
    <nav aria-label="ภาพรวม ER" className="flex flex-col gap-3">
      <Group title="ตอนนี้">
        {row("all", "ผู้ป่วยใน ER", board.census.total)}
        {row("unplaced", "ยังไม่ระบุเตียง", board.tiles.filter((t) => t.unplaced).length)}
        {row("opd", "ไป OPD หน้า ER", board.opd.length, overdue(board.opd))}
        {row("act", "ต้องทำตอนนี้", board.tiles.filter(needsAction).length, overdue(board.queue))}
        {row("long_stay", "อยู่เกิน 4 ชม.", board.census.longStay)}
      </Group>
      <Group title="KPI และ guideline" note="24 ชม.">
        {row(
          "esi2",
          `ESI 2 ≤${TARGETS.esi2Stay.minutes}`,
          board.esi2.length,
          board.esi2.filter((t) => t.esi2?.status === "overdue").length,
          percent(stats.esi2)
        )}
        {(Object.keys(PATHWAY_LABELS) as PathwayKind[]).map((kind) =>
          row(
            kind,
            PATHWAY_LABELS[kind].title,
            board.pathways[kind].length,
            pathwayOverdue(board.pathways[kind]),
            percent(stats.pathways[kind].bundle)
          )
        )}
      </Group>
      <Group title="SLA ที่ค้างอยู่" note="24 ชม.">
        {SLA_ROWS.map(({ key, label }) =>
          row(`sla:${key}`, label, board.sla[key].open, board.sla[key].overdue, percent(stats.sla[key]))
        )}
      </Group>
    </nav>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-live-card p-1.5">
      <h2 className="flex justify-between px-2 pb-1 text-sm font-semibold text-live-faint">
        {title}
        {note ? <span className="font-normal">{note}</span> : null}
      </h2>
      {children}
    </div>
  );
}

interface RowProps {
  label: string;
  count: number;
  late: number;
  /** Undefined = this number has no 24-hour record. */
  pct?: number | null;
  active: boolean;
  onClick: () => void;
}

function Row({ label, count, late, pct, active, onClick }: RowProps) {
  return (
    <button
      type="button"
      aria-current={active ? "true" : undefined}
      onClick={onClick}
      className={`flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left focus-visible:outline-2 focus-visible:outline-live-accent ${
        active ? "bg-live-raised font-bold" : "hover:bg-live-raised/60"
      }`}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {late > 0 ? (
        <span className="rounded bg-live-over px-1.5 text-sm font-bold whitespace-nowrap text-white">
          เกิน {late}
        </span>
      ) : null}
      <span className="min-w-6 text-right text-lg font-bold tabular-nums">{count}</span>
      {pct === undefined ? null : (
        <span className="w-11 text-right text-sm text-live-soft tabular-nums">
          {pct === null ? "–" : `${pct}%`}
        </span>
      )}
    </button>
  );
}
