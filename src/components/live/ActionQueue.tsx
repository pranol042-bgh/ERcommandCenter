import type { Tile } from "@/lib/live/board";
import { BedName } from "./BedTile";
import { TimeChip } from "./TimeChip";

const QUEUE_ROWS = 9;

export function ActionQueue({ queue }: { queue: Tile[] }) {
  const overdue = queue.filter((t) => t.tasks[0].clock.status === "overdue").length;
  return (
    <section className="flex min-h-0 flex-col rounded-lg bg-live-card px-3 py-2">
      <Heading title="ต้องทำตอนนี้" note={`เกินเวลา ${overdue} · ใกล้ครบ ${queue.length - overdue}`} />
      <ol className="flex flex-col">
        {queue.slice(0, QUEUE_ROWS).map((tile) => {
          const task = tile.tasks[0];
          return (
            <li key={tile.id} className="flex h-[3.25rem] items-center gap-3 border-t border-live-line">
              <BedName tile={tile} className="w-16 shrink-0 text-xl" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg font-semibold leading-snug">{task.action}</span>
                <span className="block truncate text-sm leading-snug text-live-soft">
                  {task.ackedAt ? "✓ ตามแล้ว · " : ""}
                  {tile.plan ? `→ ${tile.plan.text}` : `${task.owner} · ${tile.displayName}`}
                </span>
              </span>
              <TimeChip clock={task.clock} extra={tile.tasks.length - 1} />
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
