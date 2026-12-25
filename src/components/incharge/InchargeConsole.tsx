"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useLiveSnapshot } from "@/components/live/useLiveSnapshot";
import { FRESHNESS, SITE_LABEL } from "@/config/er-live.config";
import { byBed, tilesFor, type ViewKey } from "@/lib/incharge/views";
import { buildBoard, toTile, type Tile } from "@/lib/live/board";
import { ago, clockTime, shiftName } from "@/lib/live/format";
import type { LiveSnapshot } from "@/types/er-live";
import { signOut } from "./api";
import { Button } from "./Button";
import { CasePanel } from "./CasePanel";
import { Overview } from "./Overview";
import { PatientList } from "./PatientList";
import { ViewDetail, viewTitle } from "./ViewDetail";

export function InchargeConsole({ initial, incharge }: { initial: LiveSnapshot; incharge: string }) {
  const router = useRouter();
  const { snapshot, now, connected } = useLiveSnapshot(initial);
  const [view, setView] = useState<ViewKey>("all");
  const [bedOrder, setBedOrder] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { source } = snapshot;
  const observedAt = source.observedAt === null ? null : Date.parse(source.observedAt);
  const ageSeconds = observedAt === null ? 0 : Math.max(0, (now - observedAt) / 1_000);
  const linked = connected && source.status === "ok";

  const board = buildBoard(snapshot.encounters, now);
  const occupants = new Map(
    board.zones
      .flatMap((zone) => zone.beds)
      .flatMap(({ id, occupants: [first] }): [string, Tile][] => (first ? [[id, first]] : []))
  );
  const unplaced = board.tiles.filter((tile) => tile.unplaced);
  const shown = tilesFor(view, board, snapshot.encounters, now);
  const tiles = bedOrder ? byBed(shown) : shown;
  const selected = [...snapshot.encounters, ...snapshot.awaitingClosure].find((enc) => enc.id === selectedId);

  async function leave() {
    await signOut();
    router.refresh();
  }

  return (
    <main lang="th" className="flex h-dvh flex-col gap-3 bg-live-page p-3 font-live text-live-ink">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-xl font-bold">{SITE_LABEL} Incharge</h1>
        {source.simulated ? (
          <span className="rounded border-2 border-live-accent px-2 font-bold text-live-accent">
            ข้อมูลจำลอง ห้ามใช้ดูแลผู้ป่วยจริง
          </span>
        ) : null}
        {snapshot.rejected > 0 ? (
          <span className="rounded bg-live-warn px-2 font-bold text-live-page">
            มีผู้ป่วย {snapshot.rejected} รายที่ข้อมูลผิดรูปแบบ ไม่ได้แสดง
          </span>
        ) : null}
        <span
          className={`ml-auto rounded px-2 text-sm ${
            linked && ageSeconds <= FRESHNESS.slowAfterSeconds
              ? "text-live-soft"
              : "bg-live-warn font-bold text-live-page"
          }`}
        >
          {linked ? "ข้อมูล iMed เมื่อ " : "การเชื่อมต่อหลุด ข้อมูลเมื่อ "}
          {observedAt === null ? "–" : ago(ageSeconds)}
        </span>
        <span className="font-semibold">
          {incharge} · {shiftName(now)} · {clockTime(now)}
        </span>
        <a
          href="/er/live"
          target="_blank"
          className="inline-flex min-h-11 items-center rounded-md border border-live-line bg-live-raised px-3 font-semibold"
        >
          จอทีวี
        </a>
        <Button onClick={leave}>ออกเวร</Button>
      </header>

      {observedAt === null || ageSeconds > FRESHNESS.staleAfterSeconds ? (
        <p role="alert" className="rounded-lg bg-live-over px-4 py-2 text-center text-lg font-bold text-white">
          {observedAt === null
            ? "ยังไม่ได้รับข้อมูลผู้ป่วยจาก iMed ให้ดูจาก iMed โดยตรง"
            : `ข้อมูลหยุดที่ ${clockTime(observedAt)} น. ให้ดูจาก iMed โดยตรง`}
        </p>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto md:grid md:grid-cols-[17rem_1fr] md:overflow-visible xl:grid-cols-[17rem_1fr_30rem]">
        <div className="md:min-h-0 md:overflow-y-auto">
          <Overview board={board} stats={snapshot.stats} view={view} onView={setView} />
        </div>

        <section aria-label={viewTitle(view)} className="flex min-w-0 flex-col gap-3 md:min-h-0 md:overflow-y-auto md:p-0.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="flex-1 text-xl font-bold">
              {viewTitle(view)} <span className="text-live-soft">{tiles.length} ราย</span>
            </h2>
            <Button onClick={() => setBedOrder(!bedOrder)}>
              {bedOrder ? "เรียงตามความด่วน" : "เรียงตามเตียง"}
            </Button>
          </div>
          {unplaced.length > 0 && view !== "unplaced" ? (
            <button
              type="button"
              onClick={() => setSelectedId(unplaced[0].id)}
              className="min-h-11 cursor-pointer rounded-lg border-2 border-dashed border-live-accent px-4 py-2 text-left font-bold text-live-accent"
            >
              ยังไม่ระบุเตียง {unplaced.length} ราย กดเพื่อระบุทีละราย →
            </button>
          ) : null}
          <ViewDetail view={view} board={board} snapshot={snapshot} now={now} />
          <PatientList tiles={tiles} selectedId={selectedId} onSelect={setSelectedId} />
          {view === "all" && snapshot.awaitingClosure.length > 0 ? (
            <>
              <h3 className="font-bold text-live-soft">
                ออกจาก ER แล้ว รอ iMed ปิด visit {snapshot.awaitingClosure.length} ราย
              </h3>
              <ul className="flex flex-wrap gap-2">
                {snapshot.awaitingClosure.map((enc) => (
                  <li key={enc.id}>
                    <Button onClick={() => setSelectedId(enc.id)}>{enc.displayName}</Button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>

        {/* Keyed, so each case opens scrolled to the top. */}
        <aside
          key={selectedId}
          aria-label="รายละเอียดผู้ป่วย"
          className={`overflow-y-auto bg-live-card p-3 xl:static xl:block xl:min-h-0 xl:w-auto xl:rounded-lg xl:shadow-none ${
            selectedId ? "fixed inset-y-0 right-0 z-10 w-full max-w-lg shadow-2xl shadow-black" : "hidden"
          }`}
        >
          {selected ? (
            <CasePanel
              enc={selected}
              tile={toTile(selected, now)}
              occupants={occupants}
              nextUnplaced={unplaced.find((tile) => tile.id !== selected.id) ?? null}
              onOpen={setSelectedId}
              onClose={() => setSelectedId(null)}
              onSignedOut={() => router.refresh()}
            />
          ) : selectedId ? (
            <div className="flex items-center justify-between gap-3">
              <p>ผู้ป่วยรายนี้ไม่อยู่ใน ER แล้ว</p>
              <Button onClick={() => setSelectedId(null)}>ปิด</Button>
            </div>
          ) : (
            <p className="py-10 text-center text-live-soft">เลือกผู้ป่วยเพื่อดูรายละเอียดและจัดการ</p>
          )}
        </aside>
      </div>
    </main>
  );
}
