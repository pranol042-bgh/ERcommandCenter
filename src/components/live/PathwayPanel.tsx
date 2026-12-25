import { PATHWAY_LABELS } from "@/config/er-live.config";
import type { Tile } from "@/lib/live/board";
import { PATHWAY_COLUMNS, type StepResult } from "@/lib/live/pathways";
import { percent } from "@/lib/live/stats";
import type { PathwayKind, Stats24h } from "@/types/er-live";
import { PlaceName } from "./BedBadge";

const ROWS = 4;

interface PathwayPanelProps {
  kind: PathwayKind;
  tiles: Tile[];
  stats: Stats24h["pathways"][PathwayKind];
}

export function PathwayPanel({ kind, tiles, stats }: PathwayPanelProps) {
  const columns = PATHWAY_COLUMNS[kind];
  const bundle = percent(stats.bundle);
  const hidden = tiles.length - ROWS;

  return (
    <section className="min-w-0 rounded-lg bg-live-card px-3 py-2">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-bold leading-normal">
          {PATHWAY_LABELS[kind].title}
          <span className="ml-2 text-base font-semibold text-live-soft">{tiles.length} ราย</span>
        </h2>
        <span className="text-sm text-live-soft">
          ครบทุกข้อใน 24 ชม.{" "}
          <b className="text-lg text-live-ink">{bundle === null ? "–" : `${bundle}%`}</b>{" "}
          ({stats.bundle.met}/{stats.bundle.total})
        </span>
      </div>

      <table className="w-full table-fixed border-collapse text-center">
        <thead>
          <tr className="text-sm leading-tight">
            <th className="w-16 text-left font-normal text-live-faint">เตียง</th>
            {columns.map((column) => (
              <th key={column.key} className="px-0.5 pb-0.5 align-bottom font-semibold">
                <span className="block truncate">{column.label}</span>
                <span className="block font-normal text-live-soft">
                  {column.targetLabel ?? `≤${column.target.minutes}`}
                  {column.target.origin === "local" ? "*" : ""}
                </span>
              </th>
            ))}
          </tr>
          <tr className="border-y border-live-line text-sm leading-normal text-live-soft">
            <th className="text-left font-normal text-live-faint">24 ชม.</th>
            {columns.map((column) => {
              const pct = percent(stats.steps[column.key]);
              return (
                <td key={column.key} className="font-semibold">
                  {pct === null ? "–" : `${pct}%`}
                </td>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {tiles.slice(0, ROWS).map((tile) => (
            <tr key={tile.id} className="h-8 border-b border-live-line last:border-b-0">
              <th className="text-left leading-none">
                <PlaceName tile={tile} className="h-[1.625rem] w-fit min-w-8 px-1" size="text-xl leading-none" small="text-xs leading-none tracking-tight whitespace-nowrap" />
              </th>
              {tile.steps.map((step) => (
                <td key={step.key} className="px-0.5">
                  <StepCell step={step} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {tiles.length === 0 ? <p className="pt-2 text-base text-live-soft">ไม่มีผู้ป่วยในกลุ่มนี้</p> : null}
      {hidden > 0 ? <p className="text-sm font-semibold text-live-soft">อีก {hidden} ราย</p> : null}
    </section>
  );
}

export function StepCell({ step }: { step: StepResult }) {
  const { clock, violation } = step;
  if (!clock) return <span className="text-live-faint">–</span>;

  const minutes = Math.round(clock.elapsedMinutes);
  // Something still to be done always wins over a past failure.
  if (clock.status === "overdue") {
    return <Cell tone="bg-live-over text-white">+{Math.max(1, Math.floor(-clock.remainingMinutes))}</Cell>;
  }
  if (clock.status === "warning") {
    return <Cell tone="bg-live-warn text-live-page">{Math.ceil(clock.remainingMinutes)}</Cell>;
  }
  if (violation) return <span className="text-sm font-semibold text-live-missed whitespace-nowrap">✕ {violation}</span>;
  if (clock.status === "late") return <span className="font-semibold text-live-missed">✕ {minutes}</span>;
  if (clock.status === "met") {
    return (
      <span className="font-semibold text-live-soft">
        <span className="text-live-ok">✓</span> {minutes}
      </span>
    );
  }
  return <Cell tone="bg-live-raised text-live-ink">{Math.ceil(clock.remainingMinutes)}</Cell>;
}

function Cell({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={`inline-block min-w-10 rounded text-center px-1.5 text-base font-bold leading-snug ${tone}`}>{children}</span>;
}
