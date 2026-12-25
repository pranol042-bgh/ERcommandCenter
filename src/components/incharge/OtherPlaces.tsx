import { OPD_ESI } from "@/config/er-live.config";
import type { Tile } from "@/lib/live/board";
import type { Placement } from "@/types/er-ops";
import { Button } from "./Button";

interface Props {
  tile: Tile;
  busy: boolean;
  onPlace: (placement: Placement) => void;
}

/** Where a patient can be in the ER without being on a bed. */
export function OtherPlaces({ tile, busy, onPlace }: Props) {
  const seated = tile.bed === null && !tile.unplaced && !tile.atOpd;
  return (
    <>
      {seated ? null : (
        <Button disabled={busy} onClick={() => onPlace({ kind: "waiting" })}>
          นั่งรอ ไม่ใช้เตียง
        </Button>
      )}
      {tile.esi && OPD_ESI.includes(tile.esi) && !tile.atOpd ? (
        <Button disabled={busy} onClick={() => onPlace({ kind: "none" })}>
          ไปตรวจที่ OPD หน้า ER
        </Button>
      ) : null}
    </>
  );
}
