import { BED_ZONES, FLOOR_PLAN, type BedZone } from "@/config/er-live.config";

/** Every bed, in the order of BED_ZONES. */
export const BED_IDS: readonly string[] = BED_ZONES.flatMap((zone) => zone.beds);

const ZONES = new Map<string, BedZone>(
  BED_ZONES.flatMap((zone) => zone.beds.map((bed): [string, BedZone] => [bed, zone]))
);

export const zoneOf = (bed: string): BedZone | undefined => ZONES.get(bed);

/** "ห้อง CPR" for a room of its own, "เตียง 3" or "เตียงเสริม 1" for a bed. */
export function placeName(bed: string): string {
  const zone = zoneOf(bed);
  if (zone?.beds.length === 1) return zone.label;
  return zone?.extra ? `เตียง${bed}` : `เตียง ${bed}`;
}

export interface PlanCell {
  name: string;
  /** CSS grid-area: row start / column start / row end / column end. */
  area: string;
  rows: number;
}

/** The floor plan as grid cells, for anything that draws the room. */
export const PLAN_CELLS: readonly PlanCell[] = [...new Set(FLOOR_PLAN.flat())].map((name) => {
  const rows = FLOOR_PLAN.flatMap((row, index) => (row.includes(name) ? [index + 1] : []));
  const columns = FLOOR_PLAN.flatMap((row) => row.flatMap((cell, index) => (cell === name ? [index + 1] : [])));
  const [top, bottom] = [Math.min(...rows), Math.max(...rows) + 1];
  return {
    name,
    area: `${top} / ${Math.min(...columns)} / ${bottom} / ${Math.max(...columns) + 1}`,
    rows: bottom - top,
  };
});
