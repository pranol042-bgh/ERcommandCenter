import { LONG_STAY_MINUTES } from "@/config/er-live.config";
import type { Board, Task, Tile } from "@/lib/live/board";
import { slaClocks } from "@/lib/live/sla";
import type { BoardEncounter, PathwayKind, SlaKey } from "@/types/er-live";

/** Every number at the top of the console opens the patients behind it. */
export type ViewKey =
  | "late"
  | "near"
  | "unplaced"
  | "unbedded"
  | "free"
  | "all"
  | "opd"
  | "long_stay"
  | "esi2"
  | PathwayKind
  | `sla:${SlaKey}`;

const isSlaView = (view: ViewKey): view is `sla:${SlaKey}` => view.startsWith("sla:");

export function slaKeyOf(view: ViewKey): SlaKey | null {
  return isSlaView(view) ? (view.slice(4) as SlaKey) : null;
}

/** A fall in GCS that nobody has followed up. It has no deadline, so no clock shows it. */
export const openGcsDrop = ({ gcsDrop }: Pick<Tile, "gcsDrop">) => gcsDrop !== null && gcsDrop.ackedAt === null;

const overdue = (task: Task) => task.clock.status === "overdue";

export const isLate = (tile: Tile) => openGcsDrop(tile) || tile.tasks.some(overdue);
/** Something is close to its deadline and nothing is past it. */
export const isNear = (tile: Tile) => !isLate(tile) && tile.tasks.length > 0;

/** Nobody has taken on at least one of the things that make this patient late, or nearly late. */
export function isUnfollowed(tile: Tile): boolean {
  if (openGcsDrop(tile)) return true;
  const pressing = isLate(tile) ? tile.tasks.filter(overdue) : tile.tasks;
  return pressing.some((task) => task.ackedAt === null);
}

/** What to do next, across the whole ER. A falling GCS comes before any clock. */
export const actionQueue = (board: Board): Tile[] =>
  board.tiles
    .filter((tile) => isLate(tile) || isNear(tile))
    .sort((a, b) => Number(openGcsDrop(b)) - Number(openGcsDrop(a)));

type Pending = Pick<Task, "action" | "owner" | "clock"> & { ackedAt: string | null };

/** The clock that put this patient behind the number, which may not be their most urgent one. */
export function pendingIn(view: ViewKey | null, tile: Tile, enc: BoardEncounter, now: number): Pending | null {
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
  return tile.tasks[0] ?? null;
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
      return actionQueue(board).filter(isLate);
    case "near":
      return actionQueue(board).filter(isNear);
    case "unplaced":
      return board.tiles.filter((tile) => tile.unplaced);
    case "unbedded":
      return board.unbedded;
    case "free":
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
