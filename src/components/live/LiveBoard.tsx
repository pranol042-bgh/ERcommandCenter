"use client";

import { SITE_LABEL } from "@/config/er-live.config";
import { buildBoard } from "@/lib/live/board";
import type { LiveSnapshot } from "@/types/er-live";
import { ActionQueue } from "./ActionQueue";
import { BedTile } from "./BedTile";
import { CensusCard } from "./CensusCard";
import { Esi2Card } from "./Esi2Card";
import { LiveFrame } from "./LiveFrame";
import { PathwayPanel } from "./PathwayPanel";
import { SlaPanel } from "./SlaPanel";

export function LiveBoard({ initial }: { initial: LiveSnapshot }) {
  return (
    <LiveFrame initial={initial} title={`${SITE_LABEL} Command Center`} footer={<Footer />}>
      {(snapshot, now) => <Overview snapshot={snapshot} now={now} />}
    </LiveFrame>
  );
}

function Overview({ snapshot, now }: { snapshot: LiveSnapshot; now: number }) {
  const { stats } = snapshot;
  const board = buildBoard(snapshot.encounters, now);
  return (
    <>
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
    </>
  );
}

function Footer() {
  return (
    <>
      <span>
        <span className="text-live-ok">✓</span> ทันเวลา (นาทีที่ใช้) ·{" "}
        <span className="text-live-missed">✕</span> ไม่ผ่าน · ตัวเลขในกรอบ = นาทีที่เหลือ · + = นาทีที่เกิน · – = ไม่ต้องทำ
      </span>
      <span>
        เป้าเวลา: ACC/AHA 2025 · SSC 2026 · NICE NG232 · ER คุณภาพ สธ. · * ค่าเริ่มต้น รอโรงพยาบาลยืนยัน
      </span>
    </>
  );
}
