import { BED_ZONES } from "@/config/er-live.config";
import { zoneOf } from "@/lib/live/beds";
import type { Board, Tile } from "@/lib/live/board";
import type { CaseCommand, Placement } from "@/types/er-ops";

export type PlaceCommand = Extract<CaseCommand, { type: "place" }>;

/**
 * The command that takes a move back, or null when there is no safe one: once
 * the previous occupant was sent elsewhere, only a person knows where they are.
 */
export function undoOf(before: Placement, { placement, occupant }: PlaceCommand): PlaceCommand | null {
  // "Left" stops a clock, so going there always asks first, never through an undo.
  if (placement.kind === "left" || before.kind === "left") return null;
  if (occupant) {
    return occupant.then === "swap" && before.kind === "bed"
      ? { type: "place", placement: before, occupant: { id: occupant.id, then: "swap" } }
      : null;
  }
  return { type: "place", placement: before };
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
  const order = (tiles: Tile[]) => [...tiles].sort((a, b) => suits(b) - suits(a));
  return {
    unplaced: order(board.unbedded.filter((tile) => tile.unplaced)),
    onExtra: zone?.extra ? [] : order(board.tiles.filter((tile) => tile.bed !== null && zoneOf(tile.bed)?.extra)),
    seated: order(board.unbedded.filter((tile) => !tile.unplaced)),
    opd: board.opd,
  };
}
