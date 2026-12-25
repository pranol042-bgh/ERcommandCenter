import { LONG_STAY_MINUTES } from "@/config/er-live.config";
import { BED_IDS } from "@/lib/live/beds";
import type { Board, Tile } from "@/lib/live/board";
import { slaClocks } from "@/lib/live/sla";
import type { BoardEncounter, PathwayKind, SlaKey } from "@/types/er-live";

/** Every number in the overview opens the patients behind it. */
export type ViewKey = "all" | "unplaced" | "opd" | "act" | "esi2" | "long_stay" | PathwayKind | `sla:${SlaKey}`;

const isSlaView = (view: ViewKey): view is `sla:${SlaKey}` => view.startsWith("sla:");

export function slaKeyOf(view: ViewKey): SlaKey | null {
  return isSlaView(view) ? (view.slice(4) as SlaKey) : null;
}

const openGcsDrop = ({ gcsDrop }: Tile) => gcsDrop !== null && gcsDrop.ackedAt === null;

/** Something is due, or a falling GCS has not been followed up yet. */
export const needsAction = (tile: Tile) => tile.tasks.length > 0 || openGcsDrop(tile);

/** The patients behind one number, most urgent first. */
export function tilesFor(
  view: ViewKey,
  board: Board,
  encounters: readonly BoardEncounter[],
  now: number
): Tile[] {
  const slaKey = slaKeyOf(view);
  if (slaKey) {
    const waiting = new Set(
      encounters
        .filter((enc) =>
          slaClocks(enc, now).some(
            ({ key, clock }) => key === slaKey && clock.status !== "met" && clock.status !== "late"
          )
        )
        .map((enc) => enc.id)
    );
    return board.tiles.filter((tile) => waiting.has(tile.id));
  }
  const inEr = board.tiles.filter((tile) => !tile.atOpd);
  switch (view) {
    case "unplaced":
      return board.tiles.filter((tile) => tile.unplaced);
    case "opd":
      return board.opd;
    case "act":
      return board.tiles
        .filter(needsAction)
        .sort((a, b) => Number(openGcsDrop(b)) - Number(openGcsDrop(a)));
    case "esi2":
      return board.esi2;
    case "long_stay":
      return board.tiles.filter((tile) => tile.stayMinutes > LONG_STAY_MINUTES);
    case "acs":
    case "sepsis":
    case "head_injury":
      return board.pathways[view];
    default:
      return inEr;
  }
}

/** Bed order, with patients who have no bed yet at the top. */
export function byBed(tiles: readonly Tile[]): Tile[] {
  const position = (tile: Tile) => (tile.bed === null ? -1 : BED_IDS.indexOf(tile.bed));
  return [...tiles].sort((a, b) => position(a) - position(b));
}
