"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useLiveSnapshot } from "@/components/live/useLiveSnapshot";
import { FRESHNESS, SITE_LABEL } from "@/config/er-live.config";
import { freeBeds, positionsAfter, undoOf, type PlaceCommand } from "@/lib/incharge/placing";
import { inFixedOrder, isKpiView, tilesFor, type ViewKey } from "@/lib/incharge/views";
import { buildBoard, toTile } from "@/lib/live/board";
import { ago, clockTime, shiftName } from "@/lib/live/format";
import type { LiveSnapshot } from "@/types/er-live";
import type { CaseCommand, Placement } from "@/types/er-ops";
import { sendCommand, signOut, type SendResult } from "./api";
import { BedPlan } from "./BedPlan";
import { Box } from "./Box";
import { Button } from "./Button";
import { CasePanel, describePlacement, type Draft, type Question } from "./CasePanel";
import { EmptyBedBox } from "./EmptyBedBox";
import { ListBox } from "./ListBox";
import { StatusStrip } from "./StatusStrip";

/** A forgotten move must not turn the next press on the plan into a move. */
const MOVE_TIMEOUT_MS = 60_000;
/** After this long, a move is corrected by moving again. */
const UNDO_MS = 5 * 60_000;
/** The second half of a double press must not answer the question that has just appeared. */
const DOUBLE_PRESS_MS = 400;

const FAILURES: Partial<Record<Exclude<SendResult, { ok: true }>["reason"], string>> = {
  gone: "ผู้ป่วยรายนี้ไม่อยู่ใน ER แล้ว",
  unknown_bed: "ไม่รู้จักเตียงนี้",
  failed: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง",
};

type Patient = { id: string; displayName: string };

interface Move {
  patient: Patient;
  occupant: Patient | null;
  before: Placement;
  command: PlaceCommand;
  at: number;
}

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
  const [moved, setMoved] = useState<Move | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft | undefined>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { source } = snapshot;
  const observedAt = source.observedAt === null ? null : Date.parse(source.observedAt);
  const ageSeconds = observedAt === null ? 0 : Math.max(0, (now - observedAt) / 1_000);
  const linked = connected && source.status === "ok";
  const stale = observedAt === null || ageSeconds > FRESHNESS.staleAfterSeconds;

  const board = buildBoard(snapshot.encounters, now);
  const known = [...snapshot.encounters, ...snapshot.confirmedLeft];
  const enc = open?.kind === "case" ? known.find(({ id }) => id === open.id) : undefined;
  const tile = enc ? toTile(enc, now) : null;
  const here = tile && enc?.ops.placement.kind !== "left" ? tile : null;
  const choosing = moving ? here : null;
  const offering = !moving && here?.unplaced ? here : null;

  /** Everything half done belongs to the box that was open. */
  function show(next: Open) {
    setOpen(next);
    setMoving(false);
    setQuestion(null);
    setError(null);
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

  async function place(patient: Patient, command: PlaceCommand, occupant: Patient | null = null) {
    const before = known.find(({ id }) => id === patient.id)?.ops.placement ?? { kind: "none" };
    const result = await send(patient.id, command);
    const { placement } = command;
    if (result.ok) {
      if (open?.kind !== "case" || open.id !== patient.id) openCase(patient.id);
      setMoving(false);
      setQuestion(null);
      setMoved({ patient, occupant, before, command, at: now });
    } else if (result.reason === "occupied" && placement.kind === "bed") {
      // Somebody else has just put a patient there.
      setOpen({ kind: "case", id: patient.id, name: patient.displayName });
      setQuestion({ about: "occupied", bed: placement.bed, occupant: result.occupant, justTaken: true });
    }
  }

  /** Offered only while everyone still stands where the move left them. */
  function lastMoveOf(id: string) {
    if (moved?.patient.id !== id || now - moved.at > UNDO_MS || moved.command.placement.kind === "left") return null;
    const { patient, occupant, before, command } = moved;
    const after = positionsAfter(id, before, command);
    const undisturbed = after.every(([who, placement]) => {
      const current = known.find((e) => e.id === who)?.ops.placement;
      return JSON.stringify(current) === JSON.stringify(placement);
    });
    if (!undisturbed) return null;
    const theirs = occupant && after[1] ? ` · ${occupant.displayName} ${describePlacement(after[1][1])}` : "";
    const steps = undoOf(id, before, command);
    return {
      text: `บันทึกแล้ว ${patient.displayName} ${describePlacement(command.placement)}${theirs}`,
      onUndo:
        steps &&
        (async () => {
          setMoved(null);
          for (const [index, step] of steps.entries()) {
            const result = await send(step.id, step.command);
            if (result.ok) continue;
            if (index > 0) setError(`เลิกทำได้ครึ่งเดียว ตรวจเตียงของ ${occupant?.displayName} อีกครั้ง`);
            else if (result.reason === "occupied") setError(`เลิกทำไม่ได้ เตียงเดิมมี ${result.occupant.displayName} อยู่แล้ว`);
            return;
          }
        }),
    };
  }

  function pressBed(bed: string) {
    const occupant = board.occupants.get(bed)?.find(({ id }) => id !== choosing?.id);
    const target = choosing ?? offering;
    if (target && !occupant) {
      void place(target, { type: "place", placement: { kind: "bed", bed } });
      return;
    }
    if (choosing && occupant) {
      setQuestion({ about: "occupied", bed, occupant, justTaken: false });
      return;
    }
    if (!occupant) {
      show({ kind: "bed", bed });
      return;
    }
    // The second half of a double press on a bed that has just been filled.
    if (open?.kind === "case" && open.id === occupant.id) return;
    // A bed outside the group on show means the nurse is done with that group.
    if (highlighted && !highlighted.has(occupant.id)) setView(null);
    openCase(occupant.id);
  }

  function pressView(next: ViewKey) {
    show(null);
    setView(view === next && open === null ? null : next);
  }

  async function leave() {
    await signOut();
    router.refresh();
  }

  const free = freeBeds(board);
  const highlighted = view && view !== "kpi" ? new Set(tilesFor(view, board, snapshot.encounters, now).map(({ id }) => id)) : null;
  const occupied = open?.kind === "bed" ? board.occupants.get(open.bed)?.[0] : undefined;
  const nextUnplaced = inFixedOrder(board.unbedded).find(({ id, unplaced }) => unplaced && id !== tile?.id) ?? null;
  const alert =
    observedAt === null
      ? "ยังไม่ได้รับข้อมูลผู้ป่วยจาก iMed ให้ดูจาก iMed โดยตรง"
      : stale
        ? `ข้อมูลหยุดที่ ${clockTime(observedAt)} น. ให้ดูจาก iMed โดยตรง`
        : null;

  // What the box shows; when a press has just changed it, the next one is not an answer to it.
  const showing = JSON.stringify([open, view, moving, question?.about ?? null]);
  const lastPress = useRef({ showing, at: -Infinity });
  function dropDoublePress(event: MouseEvent) {
    const { showing: before, at } = lastPress.current;
    if (before !== showing && event.timeStamp - at < DOUBLE_PRESS_MS) {
      event.stopPropagation();
      event.preventDefault();
      return;
    }
    lastPress.current = { showing, at: event.timeStamp };
  }

  const asked = question && question.about !== "left" ? question : null;
  const askedEnc = asked && known.find(({ id }) => id === asked.occupant.id);

  const box = () => {
    if (open?.kind === "case") {
      if (!enc || !tile) {
        return (
          <Box title={open.name} onClose={() => show(null)}>
            <p className="px-2 py-6 text-center text-live-soft">ออกจาก ER แล้ว ไม่มีอะไรต้องทำต่อ</p>
          </Box>
        );
      }
      return (
        <CasePanel
          key={open.id}
          enc={enc}
          tile={tile}
          now={now}
          busy={busy}
          error={error}
          offering={offering !== null}
          choosing={choosing !== null}
          freeBeds={free.regular.length + free.extra.length}
          question={question}
          occupant={askedEnc ? { enc: askedEnc, tile: toTile(askedEnc, now) } : null}
          moved={lastMoveOf(tile.id)}
          draft={drafts[tile.id]}
          onDraft={(draft) => setDrafts({ ...drafts, [tile.id]: draft })}
          send={async (command) => (await send(tile.id, command)).ok}
          onMove={() => setMoving(true)}
          onCancelMove={() => setMoving(false)}
          onQuestion={setQuestion}
          onTake={(then) => {
            if (!asked) return;
            const { bed, occupant } = asked;
            const command: PlaceCommand = { type: "place", placement: { kind: "bed", bed }, occupant: { id: occupant.id, then } };
            void place(tile, command, occupant);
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
        key={isKpiView(view) ? "kpi" : (view ?? "queue")}
        view={view}
        board={board}
        snapshot={snapshot}
        now={now}
        onView={setView}
        onPatient={openCase}
        onBed={(bed) => show({ kind: "bed", bed })}
        onClose={() => setView(null)}
      />
    );
  };

  return (
    <main
      lang="th"
      className="flex min-h-dvh flex-col gap-1.5 bg-live-page px-3 py-1.5 font-live text-live-ink md:h-dvh md:min-h-0"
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

      <StatusStrip board={board} view={view} onView={pressView} alert={alert} />

      <div
        className={`grid gap-2.5 md:min-h-0 md:flex-1 md:grid-rows-[auto_minmax(16rem,1fr)] md:overflow-y-auto lg:grid-cols-[24rem_minmax(0,1fr)] lg:grid-rows-1 lg:overflow-visible min-[70rem]:grid-cols-[26rem_minmax(0,1fr)] xl:grid-cols-[29rem_minmax(0,1fr)] min-[100rem]:grid-cols-[34rem_minmax(0,1fr)] ${
          stale ? "*:opacity-50 *:grayscale" : ""
        }`}
      >
        <BedPlan
          board={board}
          selected={{ bed: open?.kind === "bed" ? open.bed : null, patient: open?.kind === "case" ? open.id : null }}
          highlighted={highlighted}
          highlightFree={view === "free"}
          offering={offering}
          choosing={choosing}
          asked={asked?.bed ?? null}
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
          onClickCapture={dropDoublePress}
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
