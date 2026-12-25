import { BED_ZONES } from "@/config/er-live.config";

/** Every bed, in the order it is laid out. */
export const BED_IDS: readonly string[] = BED_ZONES.flatMap((zone) => zone.beds);

/** "ห้อง CPR" for a room of its own, "เตียง A1" for a bed in a shared area. */
export function placeName(bed: string): string {
  const room = BED_ZONES.find((zone) => zone.beds.length === 1 && zone.beds[0] === bed);
  return room ? room.label : `เตียง ${bed}`;
}
