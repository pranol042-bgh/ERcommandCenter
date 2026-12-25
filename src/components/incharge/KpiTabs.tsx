import { PATHWAY_LABELS, TARGETS } from "@/config/er-live.config";
import type { ViewKey } from "@/lib/incharge/views";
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

const pathwayLate = (tiles: Tile[]) =>
  tiles.filter((tile) => tile.steps.some((step) => step.clock?.status === "overdue")).length;

/** Every KPI and SLA figure; the patients behind the pressed one are listed below. */
export function KpiTabs({ board, stats, view, onView }: Props) {
  const tab = (key: ViewKey, label: string, value: number, over: number, pct?: number | null) => (
    <button
      key={key}
      type="button"
      aria-pressed={view === key}
      onClick={() => onView(key)}
      className="h-12 min-w-14 flex-auto cursor-pointer rounded-md bg-live-page px-2 text-left whitespace-nowrap focus-visible:outline-3 focus-visible:outline-live-accent aria-pressed:bg-live-raised aria-pressed:ring-2 aria-pressed:ring-live-ink aria-pressed:ring-inset"
    >
      <span className="block text-[0.8125rem] leading-snug text-live-soft">{label}</span>
      <span className="flex h-5.5 items-center gap-1.5">
        <b className={`text-[1.0625rem] leading-none tabular-nums ${value === 0 ? "text-live-faint" : ""}`}>{value}</b>
        {over > 0 ? (
          <span className="rounded bg-live-over px-1.5 text-xs leading-[1.1875rem] font-bold text-white">เกิน {over}</span>
        ) : null}
        {pct === undefined ? null : (
          <span className="ml-auto pl-1 text-[0.8125rem] text-live-soft tabular-nums">{pct === null ? "–" : `${pct}%`}</span>
        )}
      </span>
    </button>
  );

  return (
    <div className="flex flex-col gap-1.5">
      <Group title="KPI" note="% 24 ชม.">
        {tab(
          "esi2",
          `ESI 2 ≤${TARGETS.esi2Stay.minutes} น.`,
          board.esi2.length,
          board.esi2.filter((tile) => tile.esi2?.status === "overdue").length,
          percent(stats.esi2)
        )}
        {(Object.keys(PATHWAY_LABELS) as PathwayKind[]).map((kind) =>
          tab(
            kind,
            kind === "acs" ? "ACS" : PATHWAY_LABELS[kind].title,
            board.pathways[kind].length,
            pathwayLate(board.pathways[kind]),
            percent(stats.pathways[kind].bundle)
          )
        )}
      </Group>
      <Group title="SLA" note="ที่ค้าง">
        {SLA_ROWS.map(({ key, label }) => tab(`sla:${key}`, label, board.sla[key].open, board.sla[key].overdue))}
      </Group>
    </div>
  );
}

function Group({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-1.5">
      <h3 className="w-14 shrink-0 self-center text-[0.8125rem] leading-snug text-live-faint">
        <b className="block text-live-soft">{title}</b>
        {note}
      </h3>
      <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">{children}</div>
    </div>
  );
}
