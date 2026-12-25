import { EsiBadge } from "@/components/live/BedTile";
import { candidatesFor } from "@/lib/incharge/placing";
import { placeName, zoneOf } from "@/lib/live/beds";
import type { Board, Tile } from "@/lib/live/board";
import { bedLabel, stay } from "@/lib/live/format";
import { Box, Section } from "./Box";
import { PossiblyTaken } from "./ListBox";

interface Props {
  bed: string;
  board: Board;
  busy: boolean;
  error: string | null;
  onPlace: (tile: Tile) => void;
  onClose: () => void;
}

/** An empty bed was pressed: who is on it? */
export function EmptyBedBox({ bed, board, busy, error, onPlace, onClose }: Props) {
  const { unplaced, onExtra, seated, opd } = candidatesFor(bed, board);
  const zone = zoneOf(bed);
  const groups = [
    { title: "ยังไม่ระบุเตียง", tiles: unplaced, urgent: true },
    { title: "อยู่เตียงเสริม", tiles: onExtra },
    { title: "นั่งรอ", tiles: seated },
    { title: "OPD หน้า ER", tiles: opd },
  ].filter(({ tiles }) => tiles.length > 0);
  return (
    <Box
      place={{ label: bed, empty: true }}
      title={`${placeName(bed)} ว่าง`}
      subtitle={
        <p className="text-sm text-live-soft">
          {zone?.esi ? `สำหรับ ESI ${zone.esi} · ` : ""}กดชื่อเพื่อลงเตียงนี้
        </p>
      }
      onClose={onClose}
    >
      {error ? <Failure text={error} /> : null}
      <div className="mb-2 empty:hidden">
        <PossiblyTaken board={board} />
      </div>
      {groups.length === 0 ? <p className="py-6 text-center text-live-soft">ไม่มีผู้ป่วยที่รอเตียง</p> : null}
      {groups.map(({ title, tiles, urgent }) => (
        <Section key={title} title={title} urgent={urgent}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-1.5">
            {tiles.map((tile) => (
              <button
                key={tile.id}
                type="button"
                disabled={busy}
                onClick={() => onPlace(tile)}
                className="flex min-h-12 w-full cursor-pointer items-center gap-2 rounded-md bg-live-raised px-2 py-1 text-left focus-visible:outline-3 focus-visible:outline-live-accent disabled:opacity-50"
              >
                <EsiBadge esi={tile.esi} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {tile.displayName} <span className="font-normal text-live-soft">{stay(tile.stayMinutes)} ชม.</span>
                  </span>
                  <span className="block truncate text-[0.8125rem] text-live-soft">{tile.complaint}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-live-accent">
                  {tile.bed ? `ย้ายจาก${bedLabel(tile)}` : "ลงเตียงนี้"}
                </span>
              </button>
            ))}
          </div>
        </Section>
      ))}
    </Box>
  );
}

export function Failure({ text }: { text: string }) {
  return (
    <p role="alert" className="mb-2 rounded-md bg-live-over px-3 py-2 font-bold text-white">
      {text}
    </p>
  );
}
