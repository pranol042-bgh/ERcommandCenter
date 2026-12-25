"use client";

import { FRESHNESS } from "@/config/er-live.config";
import { buildBoard } from "@/lib/live/board";
import { clockTime } from "@/lib/live/format";
import type { LiveSnapshot } from "@/types/er-live";
import { ActionQueue } from "./ActionQueue";
import { BedTile } from "./BedTile";
import { BoardHeader } from "./BoardHeader";
import { CensusCard } from "./CensusCard";
import { Esi2Card } from "./Esi2Card";
import { PathwayPanel } from "./PathwayPanel";
import { SlaPanel } from "./SlaPanel";
import { useLiveSnapshot } from "./useLiveSnapshot";

export function LiveBoard({ initial }: { initial: LiveSnapshot }) {
  const { snapshot, now, connected } = useLiveSnapshot(initial);
  const { source, stats } = snapshot;

  if (source.observedAt === null) return <NoData />;

  const observedAt = Date.parse(source.observedAt);
  const ageSeconds = Math.max(0, (now - observedAt) / 1_000);
  const stale = ageSeconds > FRESHNESS.staleAfterSeconds;
  const board = buildBoard(snapshot.encounters, now);

  return (
    <Screen>
      <BoardHeader
        now={now}
        ageSeconds={ageSeconds}
        connected={connected && source.status === "ok"}
        simulated={source.simulated}
        rejected={snapshot.rejected}
      />
      {stale ? (
        <div role="alert" className="rounded-lg bg-live-over px-4 py-2 text-center text-2xl font-bold text-white">
          ข้อมูลหยุดที่ {clockTime(observedAt)} น. อย่าใช้จอนี้ตัดสินใจ ให้ดูจาก iMed โดยตรง
        </div>
      ) : null}
      <div className={`flex min-h-0 flex-1 flex-col gap-2.5 ${stale ? "opacity-40 grayscale" : ""}`}>
        <div className="grid grid-cols-[1fr_47rem] gap-2.5">
          <Esi2Card tiles={board.esi2} tally={stats.esi2} toObservation={stats.esi2ToObservation} />
          <CensusCard board={board} />
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-[1fr_27rem] gap-2.5">
          <div className="grid min-h-0 grid-cols-5 grid-rows-4 gap-2">
            {board.beds.flat().map((bed) => (
              <BedTile key={bed.id} id={bed.id} occupants={bed.occupants} />
            ))}
          </div>
          <ActionQueue queue={board.queue} unbedded={board.unbedded} />
        </div>

        <div className="grid grid-cols-[1fr_27rem] gap-2.5">
          <div className="grid grid-cols-3 gap-2">
            <PathwayPanel kind="acs" tiles={board.pathways.acs} stats={stats.pathways.acs} />
            <PathwayPanel kind="sepsis" tiles={board.pathways.sepsis} stats={stats.pathways.sepsis} />
            <PathwayPanel
              kind="head_injury"
              tiles={board.pathways.head_injury}
              stats={stats.pathways.head_injury}
            />
          </div>
          <SlaPanel live={board.sla} stats={stats.sla} />
        </div>
      </div>
      <footer className="flex justify-between text-sm leading-tight text-live-soft">
        <span>
          <span className="text-live-ok">✓</span> ทันเวลา (นาทีที่ใช้) ·{" "}
          <span className="text-live-missed">✕</span> ไม่ผ่าน · ตัวเลขในกรอบ = นาทีที่เหลือ · + = นาทีที่เกิน · – = ไม่ต้องทำ · ? = ยังไม่ระบุเตียง · → = แผนจาก incharge
        </span>
        <span>
          เป้าเวลา: ACC/AHA 2025 · SSC 2026 · NICE NG232 · ER คุณภาพ สธ. · * ค่าเริ่มต้น รอโรงพยาบาลยืนยัน
        </span>
      </footer>
    </Screen>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <main
      data-live-board
      lang="th"
      className="mx-auto flex h-[67.5rem] w-[120rem] flex-col gap-2.5 overflow-hidden bg-live-page px-4 py-3 font-live text-live-ink"
    >
      {children}
    </main>
  );
}

/** An empty board would read as "no patients", so say plainly that nothing is known. */
function NoData() {
  return (
    <Screen>
      <div role="alert" className="m-auto text-center">
        <p className="text-6xl font-bold leading-normal">ยังไม่ได้รับข้อมูลผู้ป่วย</p>
        <p className="mt-4 text-3xl text-live-soft">
          เชื่อมต่อ iMed ไม่ได้ ให้ดูจาก iMed โดยตรง ระบบกำลังลองใหม่อัตโนมัติ
        </p>
      </div>
    </Screen>
  );
}
