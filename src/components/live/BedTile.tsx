import { PATHWAY_LABELS } from "@/config/er-live.config";
import { openGcsDrop, type Tile } from "@/lib/live/board";
import { countdown, stay } from "@/lib/live/format";
import { BedBadge } from "./BedBadge";
import { TimeChip } from "./TimeChip";

export function EsiBadge({ esi }: { esi: Tile["esi"] }) {
  if (!esi) {
    return (
      <span className="rounded border border-live-line px-1.5 text-sm font-semibold text-live-soft">ESI ?</span>
    );
  }
  // Acuity is shown by weight, not hue: red and amber are reserved for lateness.
  // Outlined, never filled: a filled block is a bed number.
  const tone = esi <= 2 ? "border-live-ink text-live-ink" : "border-live-line text-live-soft";
  return <span className={`rounded border px-1.5 text-sm font-bold whitespace-nowrap ${tone}`}>ESI {esi}</span>;
}

export function PatientLine({ tile }: { tile: Tile }) {
  const sex = tile.sex === "M" ? "ช" : tile.sex === "F" ? "ญ" : "";
  const who = [tile.displayName, `${sex} ${tile.age ?? ""}`.trim(), tile.complaint].filter(Boolean);
  return <span className="truncate">{who.join(" · ")}</span>;
}

/** As tall as the two lines beside it. */
function TileNumber({ id, free = false }: { id: string; free?: boolean }) {
  const text = id.length > 3 ? "px-1 text-lg leading-tight" : id.length > 1 ? "px-1.5 text-[1.75rem] leading-none" : "text-[2.75rem] leading-none";
  return <BedBadge label={id} tone={free ? "quiet" : "taken"} className={`h-[3.2rem] min-w-[3.2rem] max-w-[4.5rem] ${text}`} />;
}

/**
 * Only guideline care, the ESI 2 KPI, a falling GCS and anything about an ESI 1
 * patient tint the whole tile. If a late ankle film glowed as red as a missing
 * ECG, staff would learn to ignore both.
 */
export function toneOf(tile: Tile): string {
  const top = tile.tasks[0];
  if (openGcsDrop(tile)) return "border-l-live-over bg-live-over-wash";
  if (!top) return "border-l-live-line bg-live-card";
  const plain = top.rank === 3 && tile.esi !== 1;
  if (top.clock.status === "overdue") {
    return `border-l-live-over ${plain ? "bg-live-card" : "bg-live-over-wash"}`;
  }
  return `border-l-live-warn ${plain ? "bg-live-card" : "bg-live-warn-wash"}`;
}

interface BedTileProps {
  id: string;
  occupants: Tile[];
  /** Said on an empty bed in a shared area, so everyone knows whom it is for. */
  zone?: string;
  /** Double height: room for several tasks at once. */
  tall?: boolean;
}

export function BedTile({ id, occupants, zone, tall = false }: BedTileProps) {
  // Tiles arrive most urgent first, so a double-assigned bed shows the sicker patient.
  const [tile, ...others] = occupants;

  if (!tile) {
    return (
      <div className="flex items-start justify-between rounded-lg border border-dashed border-live-line px-3 py-1.5 text-live-faint">
        <TileNumber id={id} free />
        <span className="pt-1 text-base">ว่าง{zone ? ` · ${zone}` : ""}</span>
      </div>
    );
  }

  const top = tile.tasks[0];
  const next = tile.upcoming[0];
  return (
    <div className={`relative flex min-w-0 flex-col overflow-hidden rounded-lg border-l-[0.375rem] px-3 pt-1.5 pb-1.5 ${toneOf(tile)}`}>
      <div className="flex min-w-0 gap-2.5">
        <TileNumber id={id} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <EsiBadge esi={tile.esi} />
            {tile.pathway ? (
              <span className="rounded bg-live-raised px-1.5 text-sm font-bold text-live-accent">
                {PATHWAY_LABELS[tile.pathway].tag}
              </span>
            ) : null}
            <span className="ml-auto text-2xl font-bold leading-tight tabular-nums">{stay(tile.stayMinutes)}</span>
          </div>

          <div className="flex items-center gap-1.5 text-sm leading-normal text-live-soft">
            {others.length > 0 ? <Flag>ซ้ำเตียง +{others.length}</Flag> : null}
            {tile.temporary ? <Flag>ยังไม่มี HN</Flag> : null}
            {tile.previousEsi ? <Flag>เดิม ESI {tile.previousEsi}</Flag> : null}
            {tile.lateEntryMinutes ? <Flag>คัดกรองลงช้า {tile.lateEntryMinutes} น.</Flag> : null}
            {tile.gcsDrop ? (
              <span
                className={`shrink-0 rounded px-1.5 text-sm font-bold ${
                  tile.gcsDrop.ackedAt ? "border border-live-missed text-live-missed" : "bg-live-over text-white"
                }`}
              >
                {tile.gcsDrop.ackedAt ? "✓ " : ""}GCS ลด {tile.gcsDrop.from}→{tile.gcsDrop.to}
              </span>
            ) : null}
            <PatientLine tile={tile} />
          </div>
        </div>
      </div>

      <div className="mt-auto truncate text-lg leading-normal font-semibold">
        {top ? top.action : tile.phase}
      </div>
      <div className="flex h-8 min-w-0 items-center justify-between gap-2 text-base text-live-soft">
        {top ? (
          <>
            <span className="truncate">
              {top.ackedAt ? "✓ ตามแล้ว · " : ""}
              {tile.plan ? `→ ${tile.plan.text}` : top.owner}
            </span>
            <TimeChip clock={top.clock} extra={tall ? 0 : tile.tasks.length - 1} />
          </>
        ) : tile.plan ? (
          <span className="truncate">→ {tile.plan.text}</span>
        ) : next ? (
          <>
            <span className="truncate">ถัดไป {next.action}</span>
            <span className="shrink-0 font-semibold">{countdown(next.clock)} น.</span>
          </>
        ) : null}
      </div>

      {tall ? <MoreTasks tile={tile} /> : null}

      {tile.esi2 ? <StayBar elapsed={tile.esi2.elapsedMinutes} target={tile.esi2.targetMinutes} /> : null}
    </div>
  );
}

/** Two lines, for the beds put up when the ER overflows. */
export function SlimBedTile({ id, occupants }: { id: string; occupants: Tile[] }) {
  const [tile] = occupants;
  if (!tile) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-dashed border-live-line px-3 text-live-faint">
        <BedBadge label={id} tone="quiet" className="h-9 px-2 text-xl" />
        <span className="text-base">ว่าง</span>
      </div>
    );
  }
  const top = tile.tasks[0];
  return (
    <div className={`flex min-w-0 flex-col justify-center rounded-lg border-l-[0.375rem] px-3 ${toneOf(tile)}`}>
      <div className="flex items-center gap-2 leading-tight">
        <BedBadge label={id} className="px-1.5 text-lg leading-6" />
        <EsiBadge esi={tile.esi} />
        <span className="flex min-w-0 flex-1 text-sm text-live-soft">
          <PatientLine tile={tile} />
        </span>
        <span className="text-lg font-bold tabular-nums">{stay(tile.stayMinutes)}</span>
      </div>
      <div className="flex h-7 items-center justify-between gap-2 text-base">
        <span className="truncate font-semibold">
          {top?.ackedAt ? "✓ " : ""}
          {top?.action ?? tile.phase}
        </span>
        {top ? <TimeChip clock={top.clock} extra={tile.tasks.length - 1} /> : null}
      </div>
    </div>
  );
}

const MORE_ROWS = 4;

/** Everything else running on this patient, in the lower half of a tall tile. */
function MoreTasks({ tile }: { tile: Tile }) {
  // The first upcoming item is already on the main line when nothing is urgent.
  const onMainLine = tile.tasks.length === 0 && !tile.plan ? 1 : 0;
  const rows = [...tile.tasks.slice(1), ...tile.upcoming.slice(onMainLine)];
  return (
    <ul className="mt-2 flex h-[8.5rem] flex-col border-t border-live-line pt-1 text-base">
      {rows.slice(0, MORE_ROWS).map((task) => (
        <li key={task.key} className="flex h-8 items-center justify-between gap-2">
          <span className="truncate text-live-soft">
            {task.ackedAt ? "✓ " : ""}
            {task.action}
          </span>
          {task.clock.status === "pending" ? (
            <span className="shrink-0 font-semibold text-live-soft">{countdown(task.clock)} น.</span>
          ) : (
            <TimeChip clock={task.clock} />
          )}
        </li>
      ))}
    </ul>
  );
}

function Flag({ children }: { children: React.ReactNode }) {
  return (
    <span className="shrink-0 rounded border border-live-accent/60 px-1 text-sm font-semibold text-live-accent">
      {children}
    </span>
  );
}

function StayBar({ elapsed, target }: { elapsed: number; target: number }) {
  const share = Math.min(1, elapsed / target);
  const fill = elapsed > target ? "bg-live-over" : share >= 0.75 ? "bg-live-warn" : "bg-live-soft";
  return (
    <div className="absolute inset-x-0 bottom-0 h-1 bg-live-raised">
      <div className={`h-full ${fill}`} style={{ width: `${share * 100}%` }} />
    </div>
  );
}
