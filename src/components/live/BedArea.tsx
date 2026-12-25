import { BED_ZONES, EXTRA_CELL, FLOOR_PLAN, WAITING_CELL } from "@/config/er-live.config";
import { PLAN_CELLS, zoneOf } from "@/lib/live/beds";
import type { Board } from "@/lib/live/board";
import { BedTile, SlimBedTile } from "./BedTile";
import { Unbedded } from "./Unbedded";

const EXTRA_BEDS = BED_ZONES.filter((zone) => zone.extra).flatMap((zone) => zone.beds);

/** The room as it is, seen from above. */
export function BedArea({ board }: { board: Board }) {
  const cell = (name: string, rows: number) => {
    if (name === WAITING_CELL) return <Unbedded tiles={board.unbedded} opd={board.opd} />;
    if (name === EXTRA_CELL) {
      return (
        <div className="grid min-h-0 auto-rows-fr gap-2">
          {EXTRA_BEDS.map((id) => (
            <SlimBedTile key={id} id={id} occupants={board.occupants.get(id) ?? []} />
          ))}
        </div>
      );
    }
    const zone = zoneOf(name);
    return (
      <BedTile
        id={name}
        occupants={board.occupants.get(name) ?? []}
        zone={zone && zone.beds.length > 1 ? `โซน ${zone.label}` : undefined}
        tall={rows > 1}
      />
    );
  };
  return (
    <div
      className="grid min-h-0 gap-2"
      style={{
        gridTemplateColumns: `repeat(${FLOOR_PLAN[0].length}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${FLOOR_PLAN.length}, minmax(0, 1fr))`,
      }}
    >
      {PLAN_CELLS.map(({ name, area, rows }) => (
        <div key={name} className="grid min-h-0 min-w-0" style={{ gridArea: area }}>
          {cell(name, rows)}
        </div>
      ))}
    </div>
  );
}
