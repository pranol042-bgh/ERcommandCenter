import { placeName, zoneOf } from "@/lib/live/beds";
import { freeBeds } from "@/lib/incharge/placing";
import { isKpiView, nextUp, pendingIn, tilesFor, type ViewKey } from "@/lib/incharge/views";
import type { Board, Tile } from "@/lib/live/board";
import type { BoardEncounter, LiveSnapshot } from "@/types/er-live";
import { Box, Section } from "./Box";
import { Button } from "./Button";
import { KpiTabs } from "./KpiTabs";
import { PatientRow } from "./PatientRow";
import { hasTables, ViewFacts, ViewTables, viewTitle } from "./ViewDetail";

interface Props {
  /** null = nothing pressed at the top: what to do next. */
  view: ViewKey | null;
  board: Board;
  snapshot: LiveSnapshot;
  now: number;
  onView: (view: ViewKey) => void;
  onPatient: (id: string) => void;
  onBed: (bed: string) => void;
  onClose: () => void;
}

export function ListBox({ view, board, snapshot, now, onView, onPatient, onBed, onClose }: Props) {
  const encounters = new Map(snapshot.encounters.map((enc) => [enc.id, enc]));
  const tiles = view ? tilesFor(view, board, snapshot.encounters, now) : nextUp(board);

  if (view === "free") return <FreeBeds board={board} onBed={onBed} onClose={onClose} />;

  return (
    <Box
      title={
        <>
          {view ? viewTitle(view) : "ต้องทำตอนนี้"}{" "}
          {view === "kpi" ? null : <span className="text-live-soft">{tiles.length} ราย</span>}
        </>
      }
      subtitle={
        <p className="text-sm text-live-soft">
          {subtitleOf(view, tiles.length)}
        </p>
      }
      onClose={view ? onClose : undefined}
    >
      <div className="flex flex-col gap-2">
        {view && isKpiView(view) ? <KpiTabs {...{ board, view, onView }} stats={snapshot.stats} /> : null}
        {view ? <ViewFacts view={view} board={board} stats={snapshot.stats} /> : null}
        {view === "kpi" ? null : <Rows tiles={tiles} {...{ encounters, view, now, onPatient }} />}
        {view === "leaving" ? <Confirmed encounters={snapshot.confirmedLeft} onPatient={onPatient} /> : null}
        {view && hasTables(view) ? <ViewTables view={view} snapshot={snapshot} now={now} /> : null}
      </div>
    </Box>
  );
}

function subtitleOf(view: ViewKey | null, count: number): string {
  if (view === null) return "เรียงตาม GCS ลด, guideline, ESI 2 แล้ว SLA · กดชื่อหรือเตียงเพื่อเปิดเคส";
  if (view === "kpi") return "กดตัวเลขเพื่อดูว่าเป็นใคร";
  if (view === "leaving") return "มีคำสั่งกลับบ้าน, admit, ส่งต่อ หรือ iMed ปิด visit แล้ว · เปิดเคสเพื่อยืนยัน";
  return count > 0 ? "เตียงของคนกลุ่มนี้สว่างอยู่บนผัง" : "กดตัวเลขเดิมอีกครั้งเพื่อปิด";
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
    // The queue is a ranking, so it stays one column: first is most urgent.
    <ul className={`grid gap-1.5 ${view ? "grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))]" : "max-w-4xl"}`}>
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

/** Off every other screen and count. Kept here because it is the only way back after a wrong press. */
function Confirmed({ encounters, onPatient }: { encounters: BoardEncounter[]; onPatient: (id: string) => void }) {
  if (encounters.length === 0) return null;
  return (
    <Section title={`ยืนยันออกแล้ว ${encounters.length} ราย`} note="กดเพื่อแก้ถ้ากดผิดคน">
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
      <div className="flex max-w-2xl flex-col gap-2">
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
