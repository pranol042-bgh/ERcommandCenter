import { BED_ZONES } from "@/config/er-live.config";
import { inFixedOrder } from "@/lib/incharge/views";
import { zoneOf } from "@/lib/live/beds";
import type { Board, Tile } from "@/lib/live/board";
import type { CaseCommand, Placement } from "@/types/er-ops";

export type PlaceCommand = Extract<CaseCommand, { type: "place" }>;

/** Where everyone stands right after a move: the patient, and whoever was on that bed. */
export function positionsAfter(id: string, before: Placement, { placement, occupant }: PlaceCommand): [string, Placement][] {
  if (!occupant) return [[id, placement]];
  const theirs: Placement =
    occupant.then === "swap" && before.kind === "bed" ? before : { kind: occupant.then === "left" ? "left" : "none" };
  return [[id, placement], [occupant.id, theirs]];
}

/**
 * The commands that put everyone back, in order. Only right while everyone
 * still stands where the move left them (`positionsAfter`).
 */
export function undoOf(id: string, before: Placement, command: PlaceCommand): { id: string; command: PlaceCommand }[] | null {
  const { placement, occupant } = command;
  // "Left" stops a clock, so going there always asks first, never through an undo.
  if (placement.kind === "left" || before.kind === "left") return null;
  if (occupant?.then === "swap" && before.kind === "bed") {
    return [{ id, command: { type: "place", placement: before, occupant: { id: occupant.id, then: "swap" } } }];
  }
  const back = { id, command: { type: "place" as const, placement: before } };
  return occupant ? [back, { id: occupant.id, command: { type: "place", placement } }] : [back];
}

export function freeBeds(board: Board): { regular: string[]; extra: string[] } {
  const free = (extra: boolean) =>
    BED_ZONES.filter((zone) => (zone.extra ?? false) === extra)
      .flatMap((zone) => zone.beds)
      .filter((bed) => !board.occupants.get(bed)?.length);
  return { regular: free(false), extra: free(true) };
}

/** Who could go on an empty bed: those nobody has placed yet first, and those it is meant for on top. */
export function candidatesFor(bed: string, board: Board): { unplaced: Tile[]; onExtra: Tile[]; seated: Tile[]; opd: Tile[] } {
  const zone = zoneOf(bed);
  const suits = (tile: Tile) => Number(zone?.esi != null && tile.esi === zone.esi);
  const order = (tiles: Tile[]) => inFixedOrder(tiles).sort((a, b) => suits(b) - suits(a));
  return {
    unplaced: order(board.unbedded.filter((tile) => tile.unplaced)),
    onExtra: zone?.extra ? [] : order(board.tiles.filter((tile) => tile.bed !== null && zoneOf(tile.bed)?.extra)),
    seated: order(board.unbedded.filter((tile) => !tile.unplaced)),
    opd: order(board.opd),
  };
}
