import { placeName, zoneOf } from "@/lib/live/beds";
import { freeBeds } from "@/lib/incharge/placing";
import { nextUp, pendingIn, tilesFor, type ViewKey } from "@/lib/incharge/views";
import type { Board, Tile } from "@/lib/live/board";
import type { BoardEncounter, LiveSnapshot } from "@/types/er-live";
import { Box, Section } from "./Box";
import { Button } from "./Button";
import { PatientRow } from "./PatientRow";
import { hasTables, ViewFacts, ViewTables, viewTitle } from "./ViewDetail";

interface Props {
  /** null = nothing pressed at the top: what to do next. */
  view: ViewKey | null;
  board: Board;
  snapshot: LiveSnapshot;
  now: number;
  onPatient: (id: string) => void;
  onBed: (bed: string) => void;
  onClose: () => void;
}

export function ListBox({ view, board, snapshot, now, onPatient, onBed, onClose }: Props) {
  const encounters = new Map(snapshot.encounters.map((enc) => [enc.id, enc]));
  const tiles = view ? tilesFor(view, board, snapshot.encounters, now) : nextUp(board);
  const { awaitingClosure } = snapshot;

  if (view === "free") return <FreeBeds board={board} onBed={onBed} onClose={onClose} />;

  return (
    <Box
      title={
        <>
          {view ? viewTitle(view) : "ต้องทำตอนนี้"} <span className="text-live-soft">{tiles.length} ราย</span>
        </>
      }
      subtitle={
        <p className="text-sm text-live-soft">
          {!view ? "เรียงตาม GCS ลด, guideline, ESI 2 แล้ว SLA" : tiles.length > 0 ? "เตียงของคนกลุ่มนี้สว่างอยู่บนผัง" : "กดตัวเลขเดิมอีกครั้งเพื่อปิด"}
        </p>
      }
      onClose={view ? onClose : undefined}
    >
      <div className="flex flex-col gap-2">
        {view ? <ViewFacts view={view} board={board} stats={snapshot.stats} /> : null}
        <Rows tiles={tiles} {...{ encounters, view, now, onPatient }} />
        {view === null || view === "all" ? <Closing encounters={awaitingClosure} onPatient={onPatient} /> : null}
        {view && hasTables(view) ? <ViewTables view={view} snapshot={snapshot} now={now} /> : null}
      </div>
    </Box>
  );
}

interface RowsProps {
  tiles: Tile[];
  encounters: ReadonlyMap<string, BoardEncounter>;
  view: ViewKey | null;
  now: number;
  onPatient: (id: string) => void;
}

function Rows({ tiles, encounters, view, now, onPatient }: RowsProps) {
  if (tiles.length === 0) {
    return (
      <p className="rounded-lg bg-live-page px-4 py-6 text-center text-live-soft">
        {view ? "ไม่มีผู้ป่วยในกลุ่มนี้" : "ไม่มีงานที่ใกล้ครบหรือเกินเวลา"}
      </p>
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-1 md:max-lg:grid-cols-2">
      {tiles.map((tile) => (
        <PatientRow
          key={tile.id}
          tile={tile}
          pending={pendingIn(view, tile, encounters.get(tile.id)!, now)}
          onPress={() => onPatient(tile.id)}
        />
      ))}
    </ul>
  );
}

/** The only way back after "left the ER" was pressed for the wrong patient. */
function Closing({ encounters, onPatient }: { encounters: BoardEncounter[]; onPatient: (id: string) => void }) {
  if (encounters.length === 0) return null;
  return (
    <Section title={`ออกแล้ว รอ iMed ปิด visit ${encounters.length} ราย`} note="กดเพื่อแก้ถ้ากดผิด">
      <div className="flex flex-wrap gap-1.5">
        {encounters.map((enc) => (
          <Button key={enc.id} onClick={() => onPatient(enc.id)}>
            {enc.displayName} <span className="font-normal text-live-soft">{enc.complaint}</span>
          </Button>
        ))}
      </div>
    </Section>
  );
}

function FreeBeds({ board, onBed, onClose }: Pick<Props, "board" | "onBed" | "onClose">) {
  const { regular, extra } = freeBeds(board);
  const beds = [...regular, ...extra];
  return (
    <Box
      title={`เตียงว่าง ${regular.length} เตียง`}
      subtitle={<p className="text-sm text-live-soft">เตียงเสริมว่างอีก {extra.length} เตียง</p>}
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        <PossiblyTaken board={board} />
        {beds.length === 0 ? <p className="py-6 text-center text-live-soft">เต็มทุกเตียง</p> : null}
        {beds.map((bed) => {
          const zone = zoneOf(bed);
          return (
            <Button key={bed} onClick={() => onBed(bed)} className="flex items-center justify-between">
              <span className="text-lg font-bold">{placeName(bed)}</span>
              <span className="text-live-soft">{zone?.esi ? `สำหรับ ESI ${zone.esi}` : ""}</span>
            </Button>
          );
        })}
      </div>
    </Box>
  );
}

/** The system only knows a bed is free because nobody was put on it here. */
export function PossiblyTaken({ board }: { board: Board }) {
  const unplaced = board.unbedded.filter((tile) => tile.unplaced).length;
  if (unplaced === 0) return null;
  return (
    <p className="rounded-lg border border-live-accent px-3 py-2 text-live-accent">
      ยังไม่ระบุเตียง {unplaced} ราย เตียงที่ขึ้นว่าว่างอาจมีคนอยู่จริง
    </p>
  );
}
