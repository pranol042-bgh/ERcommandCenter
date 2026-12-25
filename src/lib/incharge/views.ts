import { LONG_STAY_MINUTES } from "@/config/er-live.config";
import { isLate, isNear, openGcsDrop, type Board, type Task, type Tile } from "@/lib/live/board";
import type { Clock } from "@/lib/live/clock";
import { slaClocks } from "@/lib/live/sla";
import type { BoardEncounter, PathwayKind, SlaKey } from "@/types/er-live";

/** Every number at the top of the console opens the patients behind it. */
export type ViewKey =
  | "late"
  | "near"
  | "unplaced"
  | "leaving"
  | "unbedded"
  | "free"
  | "all"
  | "opd"
  | "long_stay"
  /** Every KPI and SLA figure; the ones below are what each of them opens. */
  | "kpi"
  | "esi2"
  | PathwayKind
  | `sla:${SlaKey}`;

const isSlaView = (view: ViewKey): view is `sla:${SlaKey}` => view.startsWith("sla:");

export function slaKeyOf(view: ViewKey): SlaKey | null {
  return isSlaView(view) ? (view.slice(4) as SlaKey) : null;
}

export const isKpiView = (view: ViewKey | null): boolean =>
  view !== null && (["kpi", "esi2", "acs", "sepsis", "head_injury"].includes(view) || isSlaView(view));

const overdue = (task: Task) => task.clock.status === "overdue";

/** Nobody has taken on at least one of the things that make this patient late, or nearly late. */
export function isUnfollowed(tile: Tile): boolean {
  if (openGcsDrop(tile)) return true;
  const pressing = isLate(tile) ? tile.tasks.filter(overdue) : tile.tasks;
  return pressing.some((task) => task.ackedAt === null);
}

/**
 * What to do next, across the whole ER. An ESI 1 patient nobody has put on a
 * bed leads: until then the team's screen cannot say where the sickest one is.
 */
export function nextUp({ tiles, queue }: Board): Tile[] {
  const lost = (tile: Tile) => tile.unplaced && tile.esi === 1;
  return [...tiles.filter(lost), ...queue.filter((tile) => !lost(tile))];
}

/** Unchanged from one snapshot to the next, so that nobody moves under the finger. */
export const inFixedOrder = (tiles: readonly Tile[]): Tile[] =>
  [...tiles].sort(
    (a, b) =>
      Number(b.unplaced) - Number(a.unplaced) || (a.esi ?? 0) - (b.esi ?? 0) || b.stayMinutes - a.stayMinutes
  );

/**
 * The task to show where there is room for one. The ESI 2 clock runs over the
 * whole stay, so until it has run out it must not hide one that is due sooner.
 */
export function leadingTask({ tasks }: Pick<Tile, "tasks">): Task | null {
  const [top] = tasks;
  if (!top || top.rank !== 2 || overdue(top)) return top ?? null;
  return tasks.reduce((first, task) => (task.clock.dueAt < first.clock.dueAt ? task : first));
}

export interface FollowUp {
  action: string;
  owner: string;
  clock: Clock;
  /** The ESI 2 clock, when following up this task is also what moves the whole stay along. */
  stay: Clock | null;
  tasks: Task[];
  /** When the last of them was taken on; null while any is not. */
  ackedAt: string | null;
}

/** One row for each call the nurse has to make. The order stays put when a row is followed up. */
export function followUps(tile: Pick<Tile, "tasks">): FollowUp[] {
  const tasks = [...tile.tasks].sort((a, b) => a.rank - b.rank || a.clock.dueAt - b.clock.dueAt);
  const total = tasks.find(({ rank }) => rank === 2);
  // Ringing the ward or the lab is one call, however many clocks wait for it.
  // Work inside the ER is not: a repeat GCS and a move to Obs are two things.
  const elsewhere = total && total.owner !== "พยาบาล" && total.owner !== "แพทย์";
  const same = elsewhere && tasks.find((task) => task !== total && task.owner === total.owner);
  return tasks
    .filter((task) => !same || task !== total)
    .map((task) => {
      const covered = same && task === same ? [task, total] : [task];
      const acks = covered.map(({ ackedAt }) => ackedAt);
      return {
        action: task.action,
        owner: task.owner,
        clock: task.clock,
        stay: covered.length > 1 ? total!.clock : null,
        tasks: covered,
        ackedAt: acks.includes(null) ? null : (acks as string[]).sort().at(-1)!,
      };
    });
}

type Pending = Pick<Task, "action" | "owner" | "clock"> & { ackedAt: string | null };

/** The clock that put this patient behind the number, which may not be their most urgent one. */
export function pendingIn(view: ViewKey | null, tile: Tile, enc: BoardEncounter, now: number): Pending | null {
  // There the question is whether they have gone, not what is due.
  if (view === "leaving") return null;
  const slaKey = view && slaKeyOf(view);
  if (slaKey) {
    const [first] = slaClocks(enc, now)
      .filter(({ key, clock }) => key === slaKey && clock.status !== "met" && clock.status !== "late")
      .sort((a, b) => a.clock.dueAt - b.clock.dueAt);
    if (!first) return null;
    const followed = tile.tasks.find((task) => task.action === first.action && task.clock.dueAt === first.clock.dueAt);
    return { action: first.action, owner: first.owner, clock: first.clock, ackedAt: followed?.ackedAt ?? null };
  }
  if (view === "esi2" && tile.esi2) {
    const task = tile.tasks.find(({ rank }) => rank === 2);
    return { action: tile.phase, owner: task?.owner ?? "แพทย์", clock: tile.esi2, ackedAt: task?.ackedAt ?? null };
  }
  return leadingTask(tile);
}

/** The patients behind one number, most urgent first. */
export function tilesFor(
  view: ViewKey,
  board: Board,
  encounters: readonly BoardEncounter[],
  now: number
): Tile[] {
  const slaKey = slaKeyOf(view);
  if (slaKey) {
    const waiting = new Map(
      encounters.flatMap((enc): [string, number][] => {
        const due = slaClocks(enc, now)
          .filter(({ key, clock }) => key === slaKey && clock.status !== "met" && clock.status !== "late")
          .map(({ clock }) => clock.dueAt);
        return due.length > 0 ? [[enc.id, Math.min(...due)]] : [];
      })
    );
    return board.tiles
      .filter((tile) => waiting.has(tile.id))
      .sort((a, b) => waiting.get(a.id)! - waiting.get(b.id)!);
  }
  switch (view) {
    case "late":
      return board.queue.filter(isLate);
    case "near":
      return board.queue.filter(isNear);
    case "unplaced":
      return board.tiles.filter((tile) => tile.unplaced);
    case "leaving": {
      const ordered = new Map(encounters.map((enc) => [enc.id, Date.parse(enc.dispositionAt ?? enc.arrivedAt)]));
      return board.tiles
        .filter((tile) => tile.leaving)
        .sort(
          (a, b) =>
            Number(b.leaving === "likely") - Number(a.leaving === "likely") ||
            ordered.get(a.id)! - ordered.get(b.id)!
        );
    }
    case "unbedded":
      return board.unbedded;
    case "free":
    case "kpi":
      return [];
    case "opd":
      return board.opd;
    case "esi2":
      return board.esi2;
    case "long_stay":
      return board.tiles.filter((tile) => tile.stayMinutes > LONG_STAY_MINUTES);
    case "acs":
    case "sepsis":
    case "head_injury":
      return board.pathways[view];
    case "all":
    default:
      return board.tiles.filter((tile) => !tile.atOpd);
  }
}
