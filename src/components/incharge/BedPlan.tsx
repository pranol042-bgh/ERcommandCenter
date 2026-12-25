import { BED_ZONES, EXTRA_CELL, FLOOR_PLAN, OPD_ESI, PATHWAY_LABELS, WAITING_CELL } from "@/config/er-live.config";
import { EsiBadge } from "@/components/live/BedTile";
import { isLate, openGcsDrop } from "@/lib/incharge/views";
import { PLAN_CELLS, zoneOf } from "@/lib/live/beds";
import type { Board, Tile } from "@/lib/live/board";
import { countdown, stay } from "@/lib/live/format";
import type { Placement } from "@/types/er-ops";
import { Button } from "./Button";
import { Chip } from "./Chip";

const EXTRA_BEDS = BED_ZONES.filter((zone) => zone.extra).flatMap((zone) => zone.beds);
const WAITING_CARDS = 6;
const OPD_CARDS = 5;

interface Props {
  board: Board;
  /** The bed or patient whose details are open on the right. */
  selected: { bed: string | null; patient: string | null };
  /** Patients behind the number pressed at the top; the others are dimmed. */
  highlighted: ReadonlySet<string> | null;
  highlightFree: boolean;
  /** Set while the nurse is choosing where this patient goes: the plan is then the way to answer. */
  choosing: Tile | null;
  /** The occupied bed the box on the right is asking about. */
  asked: string | null;
  busy: boolean;
  onBed: (bed: string) => void;
  onPatient: (id: string) => void;
  onChoose: (placement: Placement) => void;
  onCancelChoosing: () => void;
  onMore: (view: "unbedded" | "opd") => void;
}

/** Every bed where it stands in the room, and everyone who is not on one. */
export function BedPlan(props: Props) {
  const { board, selected, highlighted, highlightFree, choosing, asked, busy, onBed } = props;
  const bed = (id: string, shape: Shape) => {
    const occupants = board.occupants.get(id) ?? [];
    if (choosing) {
      return <TargetCell key={id} {...{ id, occupants, shape, choosing, busy }} asked={asked === id} onPress={() => onBed(id)} />;
    }
    const open = selected.bed === id || occupants.some((tile) => tile.id === selected.patient);
    const outside = occupants.length > 0 ? !(highlighted?.has(occupants[0].id) ?? true) : highlighted !== null && !highlightFree;
    // Following somebody up can take them out of the group while they are still open.
    const dimmed = outside && !open;
    return <BedCell key={id} {...{ id, occupants, shape, dimmed, open }} onPress={() => onBed(id)} />;
  };
  return (
    <section
      aria-label={choosing ? `เลือกเตียงให้ ${choosing.displayName}` : "ทุกเตียง"}
      className="grid min-h-0 gap-2 lg:grid-rows-[minmax(0,1fr)_3.25rem] low-screen:grid-rows-[minmax(0,1fr)_2.75rem]"
    >
      <div
        className="grid min-h-0 gap-1.5 max-md:grid-rows-[repeat(3,7rem)_minmax(7rem,auto)] md:grid-rows-[repeat(3,7.75rem)_8.5rem] lg:grid-rows-[repeat(3,minmax(5.875rem,1fr))_minmax(8rem,1fr)]"
        style={{ gridTemplateColumns: `repeat(${FLOOR_PLAN[0].length}, minmax(0, 1fr))` }}
      >
        {PLAN_CELLS.map(({ name, area, rows }) => (
          <div key={name} className="grid min-h-0 min-w-0 gap-1.5" style={{ gridArea: area }}>
            {name === WAITING_CELL ? (
              <Waiting {...props} />
            ) : name === EXTRA_CELL ? (
              EXTRA_BEDS.map((id) => bed(id, "slim"))
            ) : (
              bed(name, rows > 1 ? "tall" : "normal")
            )}
          </div>
        ))}
      </div>
      {choosing ? <ChoosingBar {...props} choosing={choosing} /> : <OpdRow {...props} />}
    </section>
  );
}

type Shape = "normal" | "tall" | "slim";

const CELL =
  "relative flex h-full w-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-lg px-2 pt-1 pb-1.5 text-left focus-visible:outline-3 focus-visible:outline-live-accent disabled:cursor-default";
/** Each cell adapts to its own height and width. */
const SLOT = "grid min-h-0 min-w-0 [container-type:size]";
const OPEN = "outline-3 outline-live-ink";

/** Same rule as the TV: only guideline care, the ESI 2 KPI and a falling GCS tint the whole cell. */
function toneOf(tile: Tile): string {
  const [top] = tile.tasks;
  if (openGcsDrop(tile)) return "border-l-live-over bg-live-over-wash";
  if (!top) return "border-l-live-line bg-live-card";
  if (top.clock.status === "overdue") return `border-l-live-over ${top.rank === 3 ? "bg-live-card" : "bg-live-over-wash"}`;
  return `border-l-live-warn ${top.rank === 3 ? "bg-live-card" : "bg-live-warn-wash"}`;
}

/** The "ESI 2:" of the task is already on the badge. */
const actionOf = (tile: Tile) => (!tile.tasks[0] || tile.tasks[0].rank === 2 ? tile.phase : tile.tasks[0].action);

function BedNumber({ id }: { id: string }) {
  const size =
    id.length > 6 ? "text-sm cell-narrow:text-xs" : id.length > 3 ? "text-base cell-narrow:text-sm" : "text-[1.625rem] cell-narrow:text-lg";
  return <span className={`shrink-0 leading-none font-bold whitespace-nowrap ${size}`}>{id}</span>;
}

const Tag = ({ tone, children }: { tone: string; children: React.ReactNode }) => (
  <span className={`shrink-0 rounded px-1.5 text-[0.8125rem] leading-5 font-bold whitespace-nowrap ${tone}`}>{children}</span>
);

interface BedCellProps {
  id: string;
  occupants: Tile[];
  shape: Shape;
  dimmed: boolean;
  open: boolean;
  onPress: () => void;
}

function BedCell({ id, occupants, shape, dimmed, open, onPress }: BedCellProps) {
  // Most urgent first, so a double-assigned bed shows the sicker patient.
  const [tile, ...others] = occupants;
  const slim = shape === "slim";
  const common = { type: "button" as const, "data-bed": id, "aria-pressed": open, onClick: onPress };

  if (!tile) {
    const zone = zoneOf(id);
    return (
      <div className={SLOT}>
        <button
          {...common}
          className={`${CELL} border-2 border-dashed border-live-line text-live-soft ${open ? OPEN : ""} ${dimmed ? "opacity-40" : ""} ${slim ? "!flex-row items-center justify-between" : ""}`}
        >
          <BedNumber id={id} />
          {slim ? null : (
            <span className="text-[0.9375rem] cell-low:text-sm cell-narrow:text-xs">
              ว่าง{zone?.esi && zone.beds.length > 1 ? ` · โซน ESI ${zone.esi}` : ""}
            </span>
          )}
          <span className={`text-[0.9375rem] font-semibold text-live-accent cell-narrow:hidden ${slim ? "" : "mt-auto"}`}>
            + ลงผู้ป่วย
          </span>
        </button>
      </div>
    );
  }

  const [top] = tile.tasks;
  const next = tile.upcoming[0];
  const drop = openGcsDrop(tile) ? tile.gcsDrop : null;
  const action = drop ? `GCS ลด ${drop.from}→${drop.to}` : actionOf(tile);
  const chip = top ? (
    <Chip clock={top.clock} followed={top.ackedAt !== null} small={slim} />
  ) : next ? (
    <span className="shrink-0 font-semibold text-live-ink cell-narrow:hidden">{countdown(next.clock)} น.</span>
  ) : null;
  const more = tile.tasks.length > 1 && shape !== "tall" ? (
    <span className="shrink-0 text-[0.8125rem] font-semibold cell-narrow:hidden">+{tile.tasks.length - 1}</span>
  ) : null;

  if (slim) {
    return (
      <div className={SLOT}>
        <button {...common} className={`${CELL} justify-center !py-0 border-l-[0.3125rem] ${toneOf(tile)} ${open ? OPEN : ""} ${dimmed ? "*:opacity-30" : ""}`}>
          <span className="flex items-center gap-1.5">
            <BedNumber id={id} />
            <span className="cell-narrow:hidden"><EsiBadge esi={tile.esi} /></span>
            <span className="ml-auto text-sm font-semibold tabular-nums cell-narrow:hidden">{stay(tile.stayMinutes)}</span>
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-sm">
            <span className="min-w-0 flex-1 truncate font-semibold cell-narrow:hidden">{action}</span>
            {chip}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className={SLOT}>
      <button {...common} className={`${CELL} border-l-[0.3125rem] ${toneOf(tile)} ${open ? OPEN : ""} ${dimmed ? "*:opacity-30" : ""}`}>
        <span className="flex h-7 shrink-0 items-center gap-1.5 cell-narrow:h-auto cell-narrow:flex-wrap cell-narrow:gap-x-1 cell-narrow:gap-y-0">
          <BedNumber id={id} />
          <EsiBadge esi={tile.esi} />
          <span className={`flex min-w-0 gap-1 cell-narrow:hidden ${id.length > 6 ? "cell-tight:hidden" : ""}`}>
            {others.length > 0 ? (
              <Tag tone="border border-live-accent text-live-accent">ซ้ำเตียง +{others.length}</Tag>
            ) : tile.pathway ? (
              <Tag tone="bg-live-raised text-live-soft">{PATHWAY_LABELS[tile.pathway].tag}</Tag>
            ) : null}
          </span>
          <span className="ml-auto hidden text-sm font-semibold tabular-nums cell-low:inline cell-narrow:hidden">
            {stay(tile.stayMinutes)}
          </span>
        </span>
        <span className="flex shrink-0 gap-1.5 text-sm leading-normal text-live-soft cell-low:hidden cell-narrow:hidden">
          <span className="truncate">{tile.displayName}</span>
          <span className="ml-auto shrink-0 font-semibold text-live-ink tabular-nums">{stay(tile.stayMinutes)}</span>
        </span>
        <span className={`shrink-0 truncate text-sm leading-normal cell-short:hidden ${tile.plan ? "text-live-ink" : "text-live-soft"}`}>
          {tile.plan ? `→ ${tile.plan.text}` : tile.complaint}
        </span>
        <span
          className={`shrink-0 truncate text-base leading-normal font-semibold cell-narrow:line-clamp-2 cell-narrow:text-[0.8125rem] cell-narrow:leading-tight cell-narrow:whitespace-normal ${
            drop ? "self-start rounded bg-live-over px-1.5 text-white" : ""
          }`}
        >
          {action}
        </span>
        {shape === "tall" ? <MoreTasks tile={tile} /> : null}
        <span className="mt-auto flex min-h-7 cell-low:min-h-6 shrink-0 items-center gap-1.5 text-sm text-live-soft">
          <span className="min-w-0 flex-1 truncate cell-narrow:hidden">
            {drop && top ? actionOf(tile) : top ? top.owner : next ? `ถัดไป ${next.action}` : ""}
          </span>
          {chip}
          {more}
        </span>
        {tile.esi2 ? <StayBar elapsed={tile.esi2.elapsedMinutes} target={tile.esi2.targetMinutes} /> : null}
      </button>
    </div>
  );
}

/** What else is running on this patient, in the middle of a double-height cell. */
function MoreTasks({ tile }: { tile: Tile }) {
  const rows = [...tile.tasks.slice(1), ...tile.upcoming.slice(tile.tasks.length === 0 ? 1 : 0)].slice(0, 2);
  if (rows.length === 0) return null;
  return (
    <span className="mt-1.5 block border-t border-live-line pt-1 text-sm cell-narrow:hidden">
      {rows.map((task, index) => (
        <span key={task.key} className={`block py-0.5 leading-normal text-live-soft ${index > 0 ? "cell-half:hidden" : ""}`}>
          <span className="block truncate font-semibold text-live-ink">{task.action}</span>
          {task.owner} · {countdown(task.clock)} น.
        </span>
      ))}
    </span>
  );
}

function StayBar({ elapsed, target }: { elapsed: number; target: number }) {
  const share = Math.min(1, elapsed / target);
  const fill = elapsed > target ? "bg-live-over" : share >= 0.75 ? "bg-live-warn" : "bg-live-soft";
  return (
    <span className="absolute inset-x-0 bottom-0 block h-1 bg-live-raised">
      <span className={`block h-full ${fill}`} style={{ width: `${share * 100}%` }} />
    </span>
  );
}

interface TargetCellProps {
  id: string;
  occupants: Tile[];
  shape: Shape;
  choosing: Tile;
  asked: boolean;
  busy: boolean;
  onPress: () => void;
}

/** A bed while the nurse is choosing one. It looks different on purpose: a press here moves somebody. */
function TargetCell({ id, occupants, shape, choosing, asked, busy, onPress }: TargetCellProps) {
  const here = choosing.bed === id;
  const occupant = occupants.find((tile) => tile.id !== choosing.id);
  const zone = zoneOf(id);
  const suits = choosing.esi !== null && zone?.esi === choosing.esi;
  const tone = here
    ? `bg-live-raised ${OPEN}`
    : occupant
      ? `border-l-[0.3125rem] bg-live-card text-live-soft ${isLate(occupant) ? "border-l-live-over" : occupant.tasks.length ? "border-l-live-warn" : "border-l-live-line"}`
      : suits
        ? "bg-live-accent text-live-page"
        : "border-2 border-live-accent bg-live-raised";
  const answer = here ? "อยู่ที่นี่" : occupant ? (shape !== "slim" && choosing.bed ? "มีคนอยู่ · สลับ" : "มีคนอยู่") : choosing.bed ? "ย้ายมาที่นี่" : "ลงเตียงนี้";
  return (
    <div className={SLOT}>
      <button
        type="button"
        data-bed={id}
        disabled={busy || here}
        onClick={onPress}
        className={`${CELL} ${tone} ${asked ? "outline-3 outline-live-accent" : ""} ${shape === "slim" ? "!flex-row flex-wrap items-center justify-between" : ""}`}
      >
        <span className="flex h-7 shrink-0 items-center gap-1.5 cell-narrow:h-6">
          <BedNumber id={id} />
          {occupant && shape !== "slim" ? <span className="cell-narrow:hidden"><EsiBadge esi={occupant.esi} /></span> : null}
        </span>
        {shape === "slim" ? null : (
          <span className="truncate text-sm cell-low:hidden cell-narrow:hidden">
            {occupant ? occupant.displayName : here ? choosing.displayName : `ว่าง${zone?.esi && zone.beds.length > 1 ? ` · โซน ESI ${zone.esi}` : ""}`}
          </span>
        )}
        <span className={`text-[0.9375rem] cell-narrow:text-xs ${occupant ? "" : "font-bold"} ${shape === "slim" ? "" : "mt-auto"}`}>
          {answer}
        </span>
      </button>
    </div>
  );
}

function Waiting({ board, selected, highlighted, choosing, busy, onPatient, onChoose, onMore }: Props) {
  if (choosing) {
    const here = choosing.bed === null && !choosing.unplaced && !choosing.atOpd;
    return (
      <button
        type="button"
        disabled={busy || here}
        onClick={() => onChoose({ kind: "waiting" })}
        className="min-h-11 cursor-pointer rounded-lg border-2 border-live-accent px-3 text-left focus-visible:outline-3 focus-visible:outline-live-ink disabled:cursor-default disabled:border-live-line"
      >
        <b className="block text-lg">{here ? "นั่งรออยู่แล้ว" : "นั่งรอ ไม่ได้ใช้เตียง"}</b>
        <span className="text-sm text-live-soft">อยู่ใน ER แต่ไม่ได้อยู่บนเตียง</span>
      </button>
    );
  }
  const { unbedded } = board;
  const unplaced = unbedded.filter((tile) => tile.unplaced).length;
  const shown = unbedded.length > WAITING_CARDS ? unbedded.slice(0, WAITING_CARDS - 1) : unbedded;
  return (
    <div className="flex min-h-0 flex-col gap-1 rounded-lg border border-live-line px-2 pt-0.5 pb-1.5">
      <h2 className="shrink-0 truncate text-sm leading-normal text-live-soft">
        ไม่ได้อยู่บนเตียง <b className="text-live-ink">{unbedded.length}</b> · ยังไม่ระบุ{" "}
        <b className="text-live-ink">{unplaced}</b> · นั่งรอ <b className="text-live-ink">{unbedded.length - unplaced}</b>
      </h2>
      <div className="grid min-h-0 flex-1 grid-cols-3 gap-1.5 max-md:auto-rows-[2.75rem] max-md:grid-cols-1 md:grid-rows-[repeat(2,minmax(2.75rem,1fr))]">
        {shown.map((tile) => (
          <PersonCard
            key={tile.id}
            tile={tile}
            open={tile.id === selected.patient}
            dimmed={tile.id !== selected.patient && !(highlighted?.has(tile.id) ?? true)}
            onPress={() => onPatient(tile.id)}
          />
        ))}
        {shown.length < unbedded.length ? <MoreCard count={unbedded.length - shown.length} onPress={() => onMore("unbedded")} /> : null}
      </div>
    </div>
  );
}

function OpdRow({ board, selected, highlighted, onPatient, onMore }: Props) {
  const { opd } = board;
  const shown = opd.length > OPD_CARDS ? opd.slice(0, OPD_CARDS - 1) : opd;
  return (
    <div className="grid grid-cols-2 gap-1.5 max-md:auto-rows-[2.75rem] md:grid-cols-[5.25rem_repeat(5,minmax(0,1fr))]">
      <h2 className="self-center text-sm leading-snug text-live-soft">
        OPD หน้า ER <b className="block text-live-ink">{opd.length} ราย</b>
      </h2>
      {shown.map((tile) => (
        <PersonCard
          key={tile.id}
          tile={tile}
          hideEsi
          open={tile.id === selected.patient}
          dimmed={tile.id !== selected.patient && !(highlighted?.has(tile.id) ?? true)}
          onPress={() => onPatient(tile.id)}
        />
      ))}
      {shown.length < opd.length ? <MoreCard count={opd.length - shown.length} onPress={() => onMore("opd")} /> : null}
    </div>
  );
}

interface PersonCardProps {
  tile: Tile;
  /** Everyone in the OPD row is ESI 4-5; their name needs the room more. */
  hideEsi?: boolean;
  open: boolean;
  dimmed: boolean;
  onPress: () => void;
}

function PersonCard({ tile, hideEsi = false, open, dimmed, onPress }: PersonCardProps) {
  const [top] = tile.tasks;
  const drop = openGcsDrop(tile);
  return (
    <button
      type="button"
      data-patient={tile.id}
      aria-pressed={open}
      onClick={onPress}
      className={`flex min-h-11 min-w-0 cursor-pointer flex-col justify-center overflow-hidden rounded-md border-2 px-1.5 text-left text-sm leading-5 focus-visible:outline-3 focus-visible:outline-live-accent ${
        tile.unplaced ? "border-dashed border-live-accent" : "border-transparent bg-live-card"
      } ${open ? OPEN : ""} ${dimmed ? "opacity-40" : ""}`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {hideEsi ? null : <EsiBadge esi={tile.esi} />}
        <span className="truncate font-semibold">{tile.displayName}</span>
        <span className="ml-auto shrink-0 text-live-soft tabular-nums">{stay(tile.stayMinutes)}</span>
      </span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className={`min-w-0 flex-1 truncate ${tile.unplaced ? "font-bold text-live-accent" : "text-live-soft"}`}>
          {tile.unplaced ? "ระบุเตียง" : actionOf(tile)}
        </span>
        {drop ? (
          <Tag tone="bg-live-over text-white">GCS ลด</Tag>
        ) : top ? (
          <Chip clock={top.clock} followed={top.ackedAt !== null} small />
        ) : null}
      </span>
    </button>
  );
}

function MoreCard({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      className="min-h-11 cursor-pointer rounded-md bg-live-raised px-2 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-live-accent"
    >
      อีก {count} ราย
    </button>
  );
}

function ChoosingBar({ choosing, busy, onChoose, onCancelChoosing }: Props & { choosing: Tile }) {
  return (
    <div className="flex min-h-11 items-center gap-3 rounded-lg border-l-[0.3125rem] border-live-accent bg-live-raised px-3 py-1 font-semibold max-md:sticky max-md:bottom-0 max-md:z-10 max-md:flex-wrap">
      <span className="min-w-0 flex-1 truncate">
        <span className="text-live-accent">
          {choosing.bed ? "กำลังย้าย" : "ลงเตียงให้"} {choosing.displayName}
        </span>{" "}
        กดเตียงบนผัง
      </span>
      {choosing.esi && OPD_ESI.includes(choosing.esi) && !choosing.atOpd ? (
        <Button disabled={busy} onClick={() => onChoose({ kind: "none" })}>
          ไปตรวจที่ OPD หน้า ER
        </Button>
      ) : null}
      <Button className="md:hidden" onClick={onCancelChoosing}>
        ยกเลิก
      </Button>
    </div>
  );
}
