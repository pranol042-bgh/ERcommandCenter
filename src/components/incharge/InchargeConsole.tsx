"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useLiveSnapshot } from "@/components/live/useLiveSnapshot";
import { FRESHNESS, SITE_LABEL } from "@/config/er-live.config";
import { undoOf, type PlaceCommand } from "@/lib/incharge/placing";
import { tilesFor, type ViewKey } from "@/lib/incharge/views";
import { buildBoard, toTile, type Tile } from "@/lib/live/board";
import { ago, clockTime, shiftName } from "@/lib/live/format";
import type { LiveSnapshot } from "@/types/er-live";
import type { CaseCommand, Placement } from "@/types/er-ops";
import { sendCommand, signOut, type SendResult } from "./api";
import { BedPlan } from "./BedPlan";
import { Box } from "./Box";
import { Button } from "./Button";
import { CasePanel, describePlacement, type Question } from "./CasePanel";
import { EmptyBedBox } from "./EmptyBedBox";
import { ListBox } from "./ListBox";
import { StatusStrip } from "./StatusStrip";

/** A forgotten move must not turn the next press on the plan into a move. */
const MOVE_TIMEOUT_MS = 60_000;

const FAILURES: Partial<Record<Exclude<SendResult, { ok: true }>["reason"], string>> = {
  gone: "ผู้ป่วยรายนี้ไม่อยู่ใน ER แล้ว",
  unknown_bed: "ไม่รู้จักเตียงนี้",
  failed: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง",
};

/**
 * What the box on the right is about. It changes only when the nurse presses
 * something: a patient who leaves or moves is never replaced by another.
 */
type Open = { kind: "case"; id: string; name: string } | { kind: "bed"; bed: string } | null;

export function InchargeConsole({ initial, incharge }: { initial: LiveSnapshot; incharge: string }) {
  const router = useRouter();
  const { snapshot, now, connected } = useLiveSnapshot(initial);
  const [view, setView] = useState<ViewKey | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [moving, setMoving] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const [moved, setMoved] = useState<{ id: string; to: Placement; undo: PlaceCommand | null } | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { source } = snapshot;
  const observedAt = source.observedAt === null ? null : Date.parse(source.observedAt);
  const ageSeconds = observedAt === null ? 0 : Math.max(0, (now - observedAt) / 1_000);
  const linked = connected && source.status === "ok";
  const stale = observedAt === null || ageSeconds > FRESHNESS.staleAfterSeconds;

  const board = buildBoard(snapshot.encounters, now);
  const known = [...snapshot.encounters, ...snapshot.awaitingClosure];
  const enc = open?.kind === "case" ? known.find(({ id }) => id === open.id) : undefined;
  const tile = enc ? toTile(enc, now) : null;
  const choosing = tile && enc?.ops.placement.kind !== "left" && (moving || tile.unplaced) ? tile : null;

  /** Everything half done belongs to the box that was open. */
  function show(next: Open) {
    setOpen(next);
    setMoving(false);
    setQuestion(null);
    setError(null);
    setMoved(null);
  }
  const openCase = (id: string) =>
    show({ kind: "case", id, name: known.find((e) => e.id === id)?.displayName ?? "" });

  useEffect(() => {
    if (!moving) return;
    const timer = setTimeout(() => {
      setMoving(false);
      setQuestion(null);
    }, MOVE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [moving, question]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // One step back at a time: the question, then the move, then the box.
      if (question) setQuestion(null);
      else if (moving) setMoving(false);
      else if (open) setOpen(null);
      else setView(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [question, moving, open]);

  async function send(caseId: string, command: CaseCommand): Promise<SendResult> {
    setBusy(true);
    setError(null);
    const result = await sendCommand(caseId, command);
    setBusy(false);
    if (!result.ok) {
      if (result.reason === "signed_out") router.refresh();
      else setError(FAILURES[result.reason] ?? null);
    }
    return result;
  }

  async function place(patient: Tile, command: PlaceCommand, undoing = false) {
    const before = known.find(({ id }) => id === patient.id)?.ops.placement ?? { kind: "none" };
    const result = await send(patient.id, command);
    const { placement } = command;
    if (result.ok) {
      if (open?.kind !== "case" || open.id !== patient.id) openCase(patient.id);
      setMoving(false);
      setQuestion(null);
      setMoved(
        undoing || placement.kind === "left"
          ? null
          : { id: patient.id, to: placement, undo: undoOf(before, command) }
      );
    } else if (result.reason === "occupied" && placement.kind === "bed") {
      // Somebody else has just put a patient there.
      setOpen({ kind: "case", id: patient.id, name: patient.displayName });
      setQuestion({ about: "occupied", bed: placement.bed, occupant: result.occupant, justTaken: true });
    }
  }

  function pressBed(bed: string) {
    const occupant = board.occupants.get(bed)?.find(({ id }) => id !== choosing?.id);
    if (choosing) {
      if (occupant) setQuestion({ about: "occupied", bed, occupant, justTaken: false });
      else void place(choosing, { type: "place", placement: { kind: "bed", bed } });
      return;
    }
    // A bed outside the group on show means the nurse is done with that group.
    if (occupant && highlighted && !highlighted.has(occupant.id)) setView(null);
    if (occupant) openCase(occupant.id);
    else show({ kind: "bed", bed });
  }

  function pressView(next: ViewKey) {
    show(null);
    setView(view === next && open === null ? null : next);
  }

  async function leave() {
    await signOut();
    router.refresh();
  }

  const highlighted = view ? new Set(tilesFor(view, board, snapshot.encounters, now).map(({ id }) => id)) : null;
  const occupied = open?.kind === "bed" ? board.occupants.get(open.bed)?.[0] : undefined;
  const nextUnplaced = board.unbedded.find(({ id, unplaced }) => unplaced && id !== tile?.id) ?? null;
  const alert =
    observedAt === null
      ? "ยังไม่ได้รับข้อมูลผู้ป่วยจาก iMed ให้ดูจาก iMed โดยตรง"
      : stale
        ? `ข้อมูลหยุดที่ ${clockTime(observedAt)} น. ให้ดูจาก iMed โดยตรง`
        : null;

  const box = () => {
    if (open?.kind === "case") {
      if (!enc || !tile) {
        return (
          <Box title={open.name} onClose={() => show(null)}>
            <p className="px-2 py-6 text-center text-live-soft">ออกจาก ER แล้ว iMed ปิด visit แล้ว ไม่มีอะไรต้องทำต่อ</p>
          </Box>
        );
      }
      return (
        <CasePanel
          key={open.id}
          enc={enc}
          tile={tile}
          busy={busy}
          error={error}
          choosing={choosing !== null}
          question={question}
          moved={
            // Once somebody else has moved the patient again, there is nothing here to take back.
            moved?.id === tile.id && JSON.stringify(moved.to) === JSON.stringify(enc.ops.placement)
              ? {
                  text: `บันทึกแล้ว ${describePlacement(moved.to)}`,
                  onUndo: moved.undo && (() => void place(tile, moved.undo!, true)),
                }
              : null
          }
          draft={drafts[tile.id]}
          onDraft={(text) => setDrafts({ ...drafts, [tile.id]: text })}
          send={async (command) => (await send(tile.id, command)).ok}
          onMove={() => {
            setMoved(null);
            setMoving(true);
          }}
          onCancelMove={() => setMoving(false)}
          onAskLeft={() => setQuestion({ about: "left" })}
          onCancelQuestion={() => setQuestion(null)}
          onTake={(then) => {
            if (question?.about !== "occupied") return;
            const { bed, occupant } = question;
            void place(tile, { type: "place", placement: { kind: "bed", bed }, occupant: { id: occupant.id, then } });
          }}
          onPlace={(placement: Placement) => void place(tile, { type: "place", placement })}
          nextUnplaced={nextUnplaced}
          onOpen={openCase}
          onClose={() => show(null)}
        />
      );
    }
    if (open?.kind === "bed" && !occupied) {
      return (
        <EmptyBedBox
          bed={open.bed}
          board={board}
          busy={busy}
          error={error}
          onPlace={(patient) => void place(patient, { type: "place", placement: { kind: "bed", bed: open.bed } })}
          onClose={() => show(null)}
        />
      );
    }
    if (open?.kind === "bed" && occupied) {
      return (
        <Box place={{ label: open.bed }} title="มีคนลงเตียงนี้แล้ว" onClose={() => show(null)}>
          <Button className="w-full" onClick={() => openCase(occupied.id)}>
            เปิด {occupied.displayName}
          </Button>
        </Box>
      );
    }
    return (
      <ListBox
        key={view ?? "queue"}
        view={view}
        board={board}
        snapshot={snapshot}
        now={now}
        onPatient={openCase}
        onBed={(bed) => show({ kind: "bed", bed })}
        onClose={() => setView(null)}
      />
    );
  };

  return (
    <main
      lang="th"
      className="flex min-h-dvh flex-col gap-2 bg-live-page px-3 py-2 low-screen:gap-1.5 low-screen:py-1 font-live text-live-ink md:h-dvh md:min-h-0"
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-lg font-bold whitespace-nowrap">{SITE_LABEL} Incharge</h1>
        {source.simulated ? (
          <span className="rounded border-2 border-live-accent px-2 text-sm font-bold whitespace-nowrap text-live-accent">
            ข้อมูลจำลอง ห้ามใช้ดูแลผู้ป่วยจริง
          </span>
        ) : null}
        {snapshot.rejected > 0 ? (
          <span className="rounded bg-live-warn px-2 text-sm font-bold text-live-page">
            มีผู้ป่วย {snapshot.rejected} รายที่ข้อมูลผิดรูปแบบ ไม่ได้แสดง
          </span>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-x-3 md:max-lg:flex-col-reverse md:max-lg:items-end">
          <span
            className={`rounded px-2 text-sm whitespace-nowrap ${
              linked && ageSeconds <= FRESHNESS.slowAfterSeconds ? "text-live-soft" : "bg-live-warn font-bold text-live-page"
            }`}
          >
            {linked ? "ข้อมูล iMed เมื่อ " : "การเชื่อมต่อหลุด ข้อมูลเมื่อ "}
            {observedAt === null ? "–" : ago(ageSeconds)}
          </span>
          <span className="font-semibold whitespace-nowrap">
            {incharge} · {shiftName(now)}
          </span>
        </div>
        <span className="text-2xl leading-none font-bold tabular-nums">{clockTime(now)}</span>
        <a
          href="/er/live"
          target="_blank"
          className="inline-flex min-h-11 items-center rounded-md border border-live-line bg-live-raised px-3 font-semibold"
        >
          จอทีวี
        </a>
        <Button onClick={leave}>ออกเวร</Button>
      </header>

      <StatusStrip board={board} stats={snapshot.stats} view={view} onView={pressView} alert={alert} />

      <div
        className={`grid gap-2.5 md:min-h-0 md:flex-1 md:grid-rows-[auto_minmax(16rem,1fr)] md:overflow-y-auto lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-1 lg:overflow-visible min-[70rem]:grid-cols-[minmax(0,1fr)_24.75rem] xl:grid-cols-[minmax(0,1fr)_27.5rem] min-[100rem]:grid-cols-[minmax(0,1fr)_34rem] ${
          stale ? "*:opacity-50 *:grayscale" : ""
        }`}
      >
        <BedPlan
          board={board}
          selected={{ bed: open?.kind === "bed" ? open.bed : null, patient: open?.kind === "case" ? open.id : null }}
          highlighted={highlighted}
          highlightFree={view === "free"}
          choosing={choosing}
          asked={question?.about === "occupied" ? question.bed : null}
          busy={busy}
          onBed={pressBed}
          onPatient={openCase}
          onChoose={(placement) => choosing && void place(choosing, { type: "place", placement })}
          onCancelChoosing={() => setMoving(false)}
          onMore={(next) => {
            show(null);
            setView(next);
          }}
        />
        <aside
          aria-label="รายละเอียด"
          className={`min-h-0 min-w-0 ${
            // On a phone the box covers the plan, except while the plan is where to answer.
            open || view ? (moving && !question ? "max-md:hidden" : "max-md:fixed max-md:inset-0 max-md:z-10 max-md:bg-live-page") : ""
          }`}
        >
          {box()}
        </aside>
      </div>
    </main>
  );
}
