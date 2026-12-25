import { EsiBadge, PatientLine } from "@/components/live/BedTile";
import { TimeChip } from "@/components/live/TimeChip";
import { PATHWAY_LABELS } from "@/config/er-live.config";
import type { Tile } from "@/lib/live/board";
import { bedLabel, stay } from "@/lib/live/format";

interface Props {
  tiles: Tile[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function PatientList({ tiles, selectedId, onSelect }: Props) {
  if (tiles.length === 0) {
    return <p className="rounded-lg bg-live-card px-4 py-6 text-center text-live-soft">ไม่มีผู้ป่วยในกลุ่มนี้</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {tiles.map((tile) => {
        const task = tile.tasks[0];
        return (
          <li key={tile.id}>
            <button
              type="button"
              aria-current={tile.id === selectedId ? "true" : undefined}
              onClick={() => onSelect(tile.id)}
              className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-live-accent ${
                tile.id === selectedId ? "bg-live-raised ring-2 ring-live-accent" : "bg-live-card hover:bg-live-raised"
              }`}
            >
              {tile.unplaced ? (
                <span className="w-16 shrink-0 rounded border-2 border-dashed border-live-accent py-1 text-center text-sm leading-tight font-bold text-live-accent">
                  ระบุ
                  <br />
                  เตียง
                </span>
              ) : (
                <span className="w-16 shrink-0 text-center text-2xl font-bold">{bedLabel(tile)}</span>
              )}
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <EsiBadge esi={tile.esi} />
                  {tile.pathway ? (
                    <span className="rounded bg-live-raised px-1.5 text-sm font-bold text-live-accent">
                      {PATHWAY_LABELS[tile.pathway].tag}
                    </span>
                  ) : null}
                  {tile.gcsDrop && !tile.gcsDrop.ackedAt ? (
                    <span className="rounded bg-live-over px-1.5 text-sm font-bold whitespace-nowrap text-white">
                      GCS ลด {tile.gcsDrop.from}→{tile.gcsDrop.to}
                    </span>
                  ) : null}
                  <PatientLine tile={tile} />
                </span>
                <span className="mt-0.5 block truncate text-live-soft">
                  {task?.ackedAt ? "✓ ตามแล้ว · " : ""}
                  <span className={task ? "font-semibold text-live-ink" : ""}>{task?.action ?? tile.phase}</span>
                  {task ? ` · ${task.owner}` : ""}
                  {tile.plan ? ` · → ${tile.plan.text}` : ""}
                </span>
              </span>
              {task ? <TimeChip clock={task.clock} extra={tile.tasks.length - 1} /> : null}
              <span className="w-12 shrink-0 text-right text-lg font-bold tabular-nums">{stay(tile.stayMinutes)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
