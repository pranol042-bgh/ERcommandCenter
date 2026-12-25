import type { Board } from "@/lib/live/board";
import { BedTile } from "./BedTile";

const AREA_COLUMNS = 3;

/**
 * Single rooms down the left, shared areas in rows of three beside them. The
 * first room (CPR) takes any spare height: its patient has the most going on.
 */
export function BedArea({ zones }: { zones: Board["zones"] }) {
  const rooms = zones.filter((zone) => zone.beds.length === 1);
  const areas = zones.filter((zone) => zone.beds.length > 1);
  const heights = areas.map((area) => Math.ceil(area.beds.length / AREA_COLUMNS));
  const rows = Math.max(rooms.length, heights.reduce((sum, height) => sum + height, 0));
  const spare = rows - rooms.length;

  return (
    <div
      className="grid min-h-0 flex-1 grid-cols-4 gap-2"
      style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
    >
      {rooms.map((room, index) => (
        <Cell
          key={room.label}
          column={1}
          row={index === 0 ? 1 : 1 + spare + index}
          span={index === 0 ? 1 + spare : 1}
        >
          <BedTile {...room.beds[0]} tall={index === 0 && spare > 0} />
        </Cell>
      ))}
      {areas.flatMap((area, areaIndex) => {
        const top = 1 + heights.slice(0, areaIndex).reduce((sum, height) => sum + height, 0);
        return area.beds.map((bed, index) => (
          <Cell
            key={bed.id}
            column={2 + (index % AREA_COLUMNS)}
            row={top + Math.floor(index / AREA_COLUMNS)}
          >
            <BedTile {...bed} zone={`โซน ${area.label}`} />
          </Cell>
        ));
      })}
    </div>
  );
}

interface CellProps {
  column: number;
  row: number;
  span?: number;
  children: React.ReactNode;
}

function Cell({ column, row, span = 1, children }: CellProps) {
  return (
    <div className="grid min-h-0 min-w-0" style={{ gridColumn: column, gridRow: `${row} / span ${span}` }}>
      {children}
    </div>
  );
}
