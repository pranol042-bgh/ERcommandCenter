import { isLate, openGcsDrop, type Tile } from "@/lib/live/board";
import { PlaceName } from "./BedBadge";
import { TimeChip } from "./TimeChip";

const QUEUE_ROWS = 9;

export function ActionQueue({ queue }: { queue: Tile[] }) {
  const late = queue.filter(isLate).length;
  return (
    <section className="flex min-h-0 flex-col rounded-lg bg-live-card px-3 py-2">
      <Heading title="ต้องทำตอนนี้" note={`เกิน / GCS ลด ${late} · ใกล้ครบ ${queue.length - late}`} />
      <ol className="flex flex-col">
        {queue.slice(0, QUEUE_ROWS).map((tile) => {
          // A fall in GCS has no clock of its own, so there may be no task at all.
          const task = tile.tasks.at(0);
          const drop = openGcsDrop(tile) ? tile.gcsDrop : null;
          return (
            <li key={tile.id} className="flex h-[3.25rem] items-center gap-3 border-t border-live-line">
              <PlaceName tile={tile} className="h-10 w-14" size="text-[1.75rem] leading-none" small="text-sm leading-tight" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg font-semibold leading-snug">
                  {drop ? (
                    <span className="mr-2 rounded bg-live-over px-1.5 text-base text-white">
                      GCS ลด {drop.from}→{drop.to}
                    </span>
                  ) : null}
                  {task?.action ?? (drop ? "แจ้งแพทย์" : tile.phase)}
                </span>
                <span className="block truncate text-sm leading-snug text-live-soft">
                  {task?.ackedAt ? "✓ ตามแล้ว · " : ""}
                  {tile.plan ? `→ ${tile.plan.text}` : [task?.owner, tile.displayName].filter(Boolean).join(" · ")}
                </span>
              </span>
              {task ? <TimeChip clock={task.clock} extra={tile.tasks.length - 1} /> : null}
            </li>
          );
        })}
      </ol>
      {queue.length === 0 ? <Quiet>ไม่มีงานที่ใกล้ครบหรือเกินเวลา</Quiet> : null}
      <More count={queue.length - QUEUE_ROWS} />
    </section>
  );
}

function Heading({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex items-baseline justify-between pb-1">
      <h2 className="text-lg font-bold leading-normal">{title}</h2>
      <span className="text-sm text-live-soft">{note}</span>
    </div>
  );
}

function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="border-t border-live-line py-2 text-base text-live-soft">{children}</p>;
}

function More({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <p className="border-t border-live-line pt-0.5 text-sm font-semibold text-live-soft">
      อีก {count} ราย
    </p>
  );
}
