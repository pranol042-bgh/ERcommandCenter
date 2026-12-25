import { BED_ZONES, EXTRA_CELL, FLOOR_PLAN, WAITING_CELL } from "@/config/er-live.config";
import { BedBadge } from "@/components/live/BedBadge";
import { toneOf } from "@/components/live/BedTile";
import { inFixedOrder, leadingTask } from "@/lib/incharge/views";
import { PLAN_CELLS, zoneOf } from "@/lib/live/beds";
import { isLate, openGcsDrop, type Board, type Tile } from "@/lib/live/board";
import type { Placement } from "@/types/er-ops";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { OtherPlaces } from "./OtherPlaces";

const EXTRA_BEDS = BED_ZONES.filter((zone) => zone.extra).flatMap((zone) => zone.beds);
const WAITING_CARDS = 6;
const OPD_CARDS = 6;

interface Props {
  board: Board;
  /** The bed or patient whose details are open on the right. */
  selected: { bed: string | null; patient: string | null };
  /** Patients behind the number pressed at the top; the others are dimmed. */
  highlighted: ReadonlySet<string> | null;
  highlightFree: boolean;
  /** The opened patient has no bed yet: a press on a free one is the answer. The rest works as usual. */
  offering: Tile | null;
  /** The nurse asked to move this patient: every bed is an answer. */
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
  const { board, selected, highlighted, highlightFree, offering, choosing, asked, busy, onBed } = props;
  const target = choosing ?? offering;
  const bed = (id: string, shape: Shape) => {
    const occupants = board.occupants.get(id) ?? [];
    if (target && occupants.length === 0) {
      return <TargetCell key={id} {...{ id, shape, target, busy }} onPress={() => onBed(id)} />;
    }
    if (choosing) {
      const here = choosing.bed === id;
      const answer = here ? "อยู่นี่" : choosing.bed ? "สลับ" : undefined;
      return (
        <BedCell key={id} {...{ id, occupants, shape, answer }} dimmed={false} open={here} asked={asked === id} disabled={busy || here} onPress={() => onBed(id)} />
      );
    }
    const open = selected.bed === id || occupants.some((tile) => tile.id === selected.patient);
    const outside = occupants.length > 0 ? !(highlighted?.has(occupants[0].id) ?? true) : highlighted !== null && !highlightFree;
    // Following somebody up can take them out of the group while they are still open.
    const dimmed = outside && !open && !offering;
    return <BedCell key={id} {...{ id, occupants, shape, dimmed, open }} onPress={() => onBed(id)} />;
  };
  return (
    <section
      aria-label={choosing ? `เลือกเตียงให้ ${choosing.displayName}` : "ทุกเตียง"}
      className="grid min-h-0 gap-1.5 lg:grid-rows-[minmax(0,41rem)_7.25rem] lg:content-start"
    >
      <div
        className="grid min-h-0 gap-1.5 max-md:grid-rows-[repeat(3,6rem)_minmax(7rem,auto)] md:grid-rows-[repeat(3,6rem)_7.75rem] lg:grid-rows-[repeat(3,minmax(4.625rem,1fr))_10.75rem]"
        style={{ gridTemplateColumns: `repeat(${FLOOR_PLAN[0].length}, minmax(0, 1fr))` }}
      >
        {PLAN_CELLS.map(({ name, area }) => (
          <div key={name} className="grid min-h-0 min-w-0 gap-1.5" style={{ gridArea: area }}>
            {name === WAITING_CELL ? (
              <Waiting {...props} />
            ) : name === EXTRA_CELL ? (
              EXTRA_BEDS.map((id) => bed(id, "slim"))
            ) : (
              bed(name, "normal")
            )}
          </div>
        ))}
      </div>
      {choosing ? <ChoosingBar {...props} choosing={choosing} /> : <OpdRow {...props} />}
    </section>
  );
}

type Shape = "normal" | "slim";

const CELL =
  "relative flex h-full w-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-lg px-1.5 pt-1 pb-1.5 text-left max-md:px-1 focus-visible:outline-3 focus-visible:outline-live-accent disabled:cursor-default";
/** Each cell adapts to its own height and width. */
const SLOT = "grid min-h-0 min-w-0 [container-type:size]";
/** Number above, state below; side by side where there is no height for two lines. */
const SLIM = "justify-center gap-0.5 !py-0 cell-flat:flex-row cell-flat:items-center cell-flat:justify-start cell-flat:gap-1 cell-flat:!px-1";
const OPEN = "outline-3 outline-live-ink";

/**
 * Its size follows the height of the cell, so the number is the largest thing
 * in it on every screen. Names of beds are longer and take a smaller size.
 */
function BedNumber({ id, slim = false, tone }: { id: string; slim?: boolean; tone?: "quiet" | "sunk" }) {
  const size = slim
    ? "px-1 text-sm leading-5 cell-flat:h-7 cell-flat:w-9 cell-flat:px-0 cell-flat:text-xs cell-flat:leading-[0.8125rem]"
    : id.length > 3
      ? "h-[clamp(1.625rem,30cqh,2.25rem)] px-1 text-[clamp(0.9375rem,17cqw,1.25rem)] leading-none whitespace-nowrap"
      : id.length > 1
        ? "h-[clamp(1.625rem,30cqh,2.25rem)] px-1.5 text-2xl leading-none"
        : "h-[clamp(1.625rem,30cqh,2.5rem)] w-[clamp(1.875rem,min(32cqh,34cqw),2.625rem)] text-[clamp(1.5rem,28cqh,2.25rem)] leading-none";
  return <BedBadge label={id} tone={tone} className={size} />;
}

/** Plain text: the only digit in the cell that stands out is the bed. */
function Esi({ esi }: { esi: Tile["esi"] }) {
  return (
    <span className={`text-[0.8125rem] leading-4 whitespace-nowrap ${esi !== null && esi <= 2 ? "font-bold" : "text-live-soft"}`}>
      ESI {esi ?? "?"}
    </span>
  );
}

const Tag = ({ tone, children }: { tone: string; children: React.ReactNode }) => (
  <span className={`shrink-0 rounded px-1.5 text-[0.8125rem] leading-5 font-bold whitespace-nowrap ${tone}`}>{children}</span>
);
const ASK = "border border-live-accent leading-[1.125rem] text-live-accent";

/** Why this patient needs the nurse, most pressing first. Where there is room for one, the rest is hidden. */
function Alerts({ tile }: { tile: Tile }) {
  const top = leadingTask(tile);
  return (
    <>
      {openGcsDrop(tile) ? <Tag tone="bg-live-over text-white">GCS ลด</Tag> : null}
      {tile.leaving === "likely" ? <Tag tone={ASK}>ยืนยันออก</Tag> : null}
      {top ? <Chip clock={top.clock} followed={top.ackedAt !== null} small /> : null}
    </>
  );
}

interface BedCellProps {
  id: string;
  occupants: Tile[];
  shape: Shape;
  dimmed: boolean;
  open: boolean;
  /** While the nurse is moving somebody: what a press here means. */
  answer?: string;
  asked?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

/** Just enough to find the bed: the details are in the box, the overview is on the wall. */
function BedCell({ id, occupants, shape, dimmed, open, answer, asked = false, disabled = false, onPress }: BedCellProps) {
  // Most urgent first, so a double-assigned bed shows the sicker patient.
  const [tile, ...others] = occupants;
  const slim = shape === "slim";
  const common = { type: "button" as const, "data-bed": id, "aria-pressed": open, disabled, onClick: onPress };

  if (!tile) {
    return (
      <div className={SLOT}>
        <button
          {...common}
          className={`${CELL} text-live-soft ${open ? OPEN : "outline-2 -outline-offset-2 outline-live-line outline-dashed"} ${dimmed ? "[&>*+*]:opacity-30" : ""} ${slim ? `items-start ${SLIM}` : "items-start gap-1"}`}
        >
          <BedNumber id={id} slim={slim} tone="quiet" />
          <span className={`text-sm ${slim ? "leading-4" : ""}`}>ว่าง</span>
        </button>
      </div>
    );
  }

  return (
    <div className={SLOT}>
      <button
        {...common}
        className={`${CELL} border-l-[0.3125rem] ${toneOf(tile)} ${slim ? SLIM : ""} ${
          asked ? "outline-3 outline-live-accent" : open ? OPEN : ""
        } ${dimmed ? "[&>*+*]:opacity-30" : ""}`}
      >
        <span className="flex min-w-0 shrink-0 flex-wrap items-center gap-x-1.5 gap-y-1 max-md:gap-x-1">
          <BedNumber id={id} slim={slim} tone={dimmed ? "quiet" : undefined} />
          {slim ? (
            <span className="hidden min-w-0 flex-1 truncate text-sm leading-4 cell-wide:block">{tile.displayName}</span>
          ) : (
            <Esi esi={tile.esi} />
          )}
        </span>
        {slim ? null : (
          <>
            <span className="shrink-0 truncate text-sm leading-normal">{tile.displayName}</span>
            <span className="hidden text-sm leading-snug text-live-soft cell-high:line-clamp-2">{tile.phase}</span>
          </>
        )}
        <span className={`flex shrink-0 flex-wrap gap-1 cell-low:[&>*+*]:hidden ${slim ? "*:!leading-4" : "mt-auto"}`}>
          {answer ? (
            <Tag tone={ASK}>{answer}</Tag>
          ) : (
            <>
              {others.length > 0 ? <Tag tone={ASK}>ซ้ำเตียง +{others.length}</Tag> : null}
              <Alerts tile={tile} />
            </>
          )}
        </span>
        {tile.esi2 ? <StayBar elapsed={tile.esi2.elapsedMinutes} target={tile.esi2.targetMinutes} /> : null}
      </button>
    </div>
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
  shape: Shape;
  target: Tile;
  busy: boolean;
  onPress: () => void;
}

/** A free bed while a patient needs one. Filled when it is meant for their ESI. */
function TargetCell({ id, shape, target, busy, onPress }: TargetCellProps) {
  const suits = target.esi !== null && zoneOf(id)?.esi === target.esi;
  return (
    <div className={SLOT}>
      <button
        type="button"
        data-bed={id}
        disabled={busy}
        onClick={onPress}
        className={`${CELL} ${suits ? "bg-live-accent text-live-page" : "bg-live-raised ring-2 ring-live-accent ring-inset"} ${shape === "slim" ? `items-start ${SLIM}` : "items-start gap-1"}`}
      >
        <BedNumber id={id} slim={shape === "slim"} tone="sunk" />
        <span className={`text-[0.8125rem] font-bold ${shape === "slim" ? "leading-4" : ""}`}>{target.bed ? "ย้ายมาที่นี่" : "ลงเตียงนี้"}</span>
      </button>
    </div>
  );
}

function Waiting({ board, selected, highlighted, choosing, onPatient, onMore }: Props) {
  const unbedded = inFixedOrder(board.unbedded);
  const unplaced = unbedded.filter((tile) => tile.unplaced).length;
  const shown = unbedded.length > WAITING_CARDS ? unbedded.slice(0, WAITING_CARDS - 1) : unbedded;
  return (
    <div inert={choosing !== null} className={`flex min-h-0 flex-col gap-1 rounded-lg border border-live-line px-1.5 pt-0.5 pb-1.5 ${choosing ? "opacity-40" : ""}`}>
      <h2 className="shrink-0 truncate text-[0.8125rem] leading-normal text-live-soft">
        ยังไม่ระบุเตียง <b className="text-live-ink">{unplaced}</b> · นั่งรอ <b className="text-live-ink">{unbedded.length - unplaced}</b>
      </h2>
      <div className="grid min-h-0 flex-1 gap-1.5 max-md:auto-rows-[2.75rem] md:grid-cols-3 md:grid-rows-[repeat(2,minmax(2.75rem,1fr))] lg:grid-cols-2 lg:grid-rows-[repeat(3,minmax(2.75rem,1fr))]">
        {shown.map((tile) => (
          <PersonCard
            key={tile.id}
            tile={tile}
            open={tile.id === selected.patient}
            dimmed={tile.id !== selected.patient && !(highlighted?.has(tile.id) ?? true)}
            onPress={() => onPatient(tile.id)}
          />
        ))}
        {shown.length < unbedded.length ? <MoreCard hidden={unbedded.slice(shown.length)} onPress={() => onMore("unbedded")} /> : null}
      </div>
    </div>
  );
}

function OpdRow({ board, selected, highlighted, onPatient, onMore }: Props) {
  const opd = inFixedOrder(board.opd);
  const shown = opd.length > OPD_CARDS ? opd.slice(0, OPD_CARDS - 1) : opd;
  return (
    <div className="grid grid-cols-2 content-start gap-x-1.5 gap-y-1 max-md:auto-rows-[2.75rem] max-md:grid-rows-[auto] md:grid-cols-6 lg:grid-cols-3 lg:grid-rows-[auto_2.75rem_2.75rem]">
      <h2 className="col-span-full text-[0.8125rem] leading-normal text-live-soft">
        OPD หน้า ER <b className="text-live-ink">{opd.length}</b>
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
      {shown.length < opd.length ? <MoreCard hidden={opd.slice(shown.length)} onPress={() => onMore("opd")} /> : null}
    </div>
  );
}

interface PersonCardProps {
  tile: Tile;
  /** Everyone at the OPD is ESI 4-5; their name needs the room more. */
  hideEsi?: boolean;
  open: boolean;
  dimmed: boolean;
  onPress: () => void;
}

function PersonCard({ tile, hideEsi = false, open, dimmed, onPress }: PersonCardProps) {
  return (
    <button
      type="button"
      data-patient={tile.id}
      aria-pressed={open}
      onClick={onPress}
      className={`flex min-h-11 min-w-0 cursor-pointer flex-col justify-center overflow-hidden rounded-md border-2 px-1 text-left text-[0.8125rem] leading-5 focus-visible:outline-3 focus-visible:outline-live-accent ${
        tile.unplaced ? "border-dashed border-live-accent" : "border-transparent bg-live-card"
      } ${open ? OPEN : ""} ${dimmed ? "opacity-40" : ""}`}
    >
      <span className="flex min-w-0 items-center gap-1">
        {hideEsi ? null : <Esi esi={tile.esi} />}
        <span className="truncate font-semibold">{tile.displayName}</span>
      </span>
      <span className="flex h-5 min-w-0 items-center gap-1 overflow-hidden">
        {isLate(tile) || tile.tasks.length > 0 || tile.leaving === "likely" ? (
          <Alerts tile={tile} />
        ) : (
          <span className={`truncate ${tile.unplaced ? "font-bold text-live-accent" : "text-live-soft"}`}>
            {tile.unplaced ? "ระบุเตียง" : tile.phase}
          </span>
        )}
      </span>
    </button>
  );
}

function MoreCard({ hidden, onPress }: { hidden: Tile[]; onPress: () => void }) {
  const late = hidden.filter(isLate).length;
  return (
    <button
      type="button"
      onClick={onPress}
      className="min-h-11 cursor-pointer rounded-md bg-live-raised px-2 text-sm leading-tight font-semibold focus-visible:outline-3 focus-visible:outline-live-accent"
    >
      อีก {hidden.length} ราย
      {late > 0 ? <span className="block text-live-missed">เกินเวลา {late}</span> : null}
    </button>
  );
}

function ChoosingBar({ choosing, busy, onChoose, onCancelChoosing }: Props & { choosing: Tile }) {
  return (
    <div className="flex min-h-11 flex-wrap content-center items-center gap-2 rounded-lg border-l-[0.3125rem] border-live-accent bg-live-raised px-3 py-1 font-semibold max-md:sticky max-md:bottom-0 max-md:z-10">
      <span className="min-w-0 flex-1 truncate lg:basis-full">
        <span className="text-live-accent">
          {choosing.bed ? "กำลังย้าย" : "ลงเตียงให้"} {choosing.displayName}
        </span>{" "}
        กดเตียงบนผัง
      </span>
      <OtherPlaces tile={choosing} busy={busy} onPlace={onChoose} />
      <Button className="md:hidden" onClick={onCancelChoosing}>
        ยกเลิก
      </Button>
    </div>
  );
}
