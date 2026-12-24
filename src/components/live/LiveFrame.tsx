"use client";

import { FRESHNESS } from "@/config/er-live.config";
import { clockTime } from "@/lib/live/format";
import type { LiveSnapshot } from "@/types/er-live";
import { BoardHeader } from "./BoardHeader";
import { useLiveSnapshot } from "./useLiveSnapshot";

interface LiveFrameProps {
  initial: LiveSnapshot;
  title: string;
  footer: React.ReactNode;
  children: (snapshot: LiveSnapshot, now: number) => React.ReactNode;
}

/** What every wall screen shares: live data, its age, and a hard stop when it is stale. */
export function LiveFrame({ initial, title, footer, children }: LiveFrameProps) {
  const { snapshot, now, connected } = useLiveSnapshot(initial);
  const { source } = snapshot;

  if (source.observedAt === null) return <NoData />;

  const observedAt = Date.parse(source.observedAt);
  const ageSeconds = Math.max(0, (now - observedAt) / 1_000);
  const stale = ageSeconds > FRESHNESS.staleAfterSeconds;

  return (
    <Screen>
      <BoardHeader
        title={title}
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
        {children(snapshot, now)}
      </div>
      <footer className="flex justify-between text-sm leading-tight text-live-soft">{footer}</footer>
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
