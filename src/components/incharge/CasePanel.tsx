"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { EsiBadge } from "@/components/live/BedTile";
import { StepCell } from "@/components/live/PathwayPanel";
import { PATHWAY_LABELS } from "@/config/er-live.config";
import { placeName } from "@/lib/live/beds";
import { followUps, type FollowUp } from "@/lib/incharge/views";
import type { Tile } from "@/lib/live/board";
import type { Clock } from "@/lib/live/clock";
import { bedLabel, clockTime, countdown, stay } from "@/lib/live/format";
import { PATHWAY_COLUMNS } from "@/lib/live/pathways";
import type { BoardEncounter } from "@/types/er-live";
import type { CaseCommand, CaseDetail, CaseEvent, Placement } from "@/types/er-ops";
import { fetchDetail } from "./api";
import { Box, Section } from "./Box";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { Failure } from "./EmptyBedBox";
import { OtherPlaces } from "./OtherPlaces";

type Occupant = { id: string; displayName: string };

export type Question =
  | { about: "occupied"; bed: string; occupant: Occupant; justTaken: boolean }
  /** Stops the clock of somebody other than the patient in the box, so it is asked apart. */
  | { about: "occupantLeft"; bed: string; occupant: Occupant; justTaken: boolean }
  | { about: "left" };

export interface Draft {
  text: string;
  /** The saved plan the nurse started from. */
  from: string;
}

interface Props {
  enc: BoardEncounter;
  tile: Tile;
  busy: boolean;
  error: string | null;
  /** This patient has no bed yet; free ones can be pressed on the plan. */
  offering: boolean;
  /** The nurse asked to move this patient, and is picking a bed on the plan. */
  choosing: boolean;
  freeBeds: number;
  question: Question | null;
  /** The patient on the bed in question. */
  occupant: { enc: BoardEncounter; tile: Tile } | null;
  /** The last move of this patient, while everyone still stands where it left them. */
  moved: { text: string; onUndo: (() => void) | null } | null;
  /** Typed but not saved; kept while other patients are looked at. */
  draft: Draft | undefined;
  onDraft: (draft: Draft | undefined) => void;
  send: (command: CaseCommand) => Promise<boolean>;
  onMove: () => void;
  onCancelMove: () => void;
  onQuestion: (question: Question | null) => void;
  onTake: (then: "swap" | "none" | "left") => void;
  onPlace: (placement: Placement) => void;
  /** Another patient still without a bed, to work through in one go. */
  nextUnplaced: Tile | null;
  onOpen: (id: string) => void;
  onClose: () => void;
}

export function CasePanel(props: Props) {
  const { enc, tile, busy, error, offering, choosing, question, moved, send, nextUnplaced, onOpen, onClose, onPlace } = props;
  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const left = enc.ops.placement.kind === "left";

  useEffect(() => panel.current?.focus({ preventScroll: true }), []);

  // Reload when anybody records something, so the history stays current.
  const recorded = JSON.stringify(enc.ops);
  useEffect(() => {
    const abort = new AbortController();
    fetchDetail(enc.id, abort.signal)
      .then((next) => next && setDetail(next))
      .catch(() => {}); // The masked name stays; the header already shows a lost connection.
    return () => abort.abort();
  }, [enc.id, recorded]);

  const name = detail?.name ?? tile.displayName;
  // Where somebody marked as gone by mistake was lying.
  const lastBed = detail?.history.findLast(({ op }) => op.type === "place" && op.placement.kind === "bed")?.op;
  const who = [
    enc.sex === "M" ? "ชาย" : enc.sex === "F" ? "หญิง" : null,
    enc.age === null ? null : `${enc.age} ปี`,
    detail?.hn ? `HN ${detail.hn}` : enc.temporary ? "ยังไม่มี HN" : null,
    `อยู่ ER ${stay(tile.stayMinutes)}`,
  ];

  return (
    <div ref={panel} tabIndex={-1} className="h-full min-h-0 outline-none">
      <Box
        place={left ? { label: "ออกแล้ว" } : { label: tile.unplaced ? "ยังไม่ระบุ" : bedLabel(tile), empty: tile.unplaced }}
        title={name}
        subtitle={
          <>
            <p className="flex flex-wrap gap-x-2 text-sm text-live-soft *:whitespace-nowrap">
              {who.filter(Boolean).map((part) => (
                <span key={part}>{part}</span>
              ))}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <EsiBadge esi={tile.esi} />
              {tile.previousEsi ? <span className="text-sm text-live-soft">เดิม ESI {tile.previousEsi}</span> : null}
              <span>{enc.complaint}</span>
            </p>
          </>
        }
        onClose={onClose}
        footer={left || question ? undefined : <Actions {...props} />}
      >
        {error ? <Failure text={error} /> : null}
        {question ? (
          <Ask {...props} question={question} name={name} />
        ) : (
          <>
            {left ? (
              <Section title="ออกจาก ER แล้ว" note="รอ iMed ปิด visit">
                {lastBed?.type === "place" && lastBed.placement.kind === "bed" ? (
                  <Button tone="primary" disabled={busy} onClick={() => onPlace(lastBed.placement)}>
                    กดผิด กลับ{placeName(lastBed.placement.bed)}
                  </Button>
                ) : null}
                <Button disabled={busy} onClick={() => onPlace({ kind: "none" })}>
                  กดผิด ยังอยู่ใน ER ที่อื่น
                </Button>
              </Section>
            ) : null}
            {choosing ? (
              <Section title={tile.unplaced ? "ผู้ป่วยอยู่เตียงไหน" : "ย้ายไปไหน"} urgent>
                <p>กดเตียงบนผัง เตียงว่างลงให้ทันที เตียงที่มีคนอยู่จะถามก่อน</p>
              </Section>
            ) : offering ? (
              <AskBed {...props} />
            ) : moved ? (
              <Section title={moved.text}>
                <div className="flex flex-wrap gap-2 empty:hidden">
                  {moved.onUndo ? (
                    <Button disabled={busy} onClick={moved.onUndo}>
                      เลิกทำ
                    </Button>
                  ) : null}
                  {nextUnplaced ? (
                    <Button className="flex-1" onClick={() => onOpen(nextUnplaced.id)}>
                      รายถัดไปที่ยังไม่ระบุเตียง: {nextUnplaced.displayName}
                    </Button>
                  ) : null}
                </div>
              </Section>
            ) : null}
            <div className="gap-2 md:max-lg:columns-2">
              {left ? null : (
                <>
                  <Tasks tile={tile} busy={busy} send={send} />
                  <PlanForm saved={tile.plan?.text ?? ""} {...props} />
                </>
              )}
              <Facts enc={enc} tile={tile} detail={detail} />
            </div>
          </>
        )}
      </Box>
    </div>
  );
}

/** iMed cannot say which bed, so opening a patient without one asks. */
function AskBed({ tile, busy, freeBeds, onMove, onPlace }: Props) {
  return (
    <Section title="ผู้ป่วยอยู่เตียงไหน" note="iMed ไม่มีข้อมูลเตียง" urgent>
      <p>{freeBeds > 0 ? "กดเตียงสีฟ้าบนผัง ลงให้ทันที" : "ไม่มีเตียงว่าง"}</p>
      <div className="flex flex-wrap gap-2 *:flex-1 *:whitespace-nowrap">
        <Button onClick={onMove}>
          <span className="max-md:hidden">ใช้เตียงที่มีคนอยู่</span>
          <span className="md:hidden">เลือกเตียงบนผัง</span>
        </Button>
        <OtherPlaces tile={tile} busy={busy} onPlace={onPlace} />
      </div>
    </Section>
  );
}

function Actions({ tile, busy, choosing, onMove, onCancelMove, onQuestion, onClose }: Props) {
  return (
    <>
      {tile.unplaced && !choosing ? (
        <Button onClick={onClose}>ระบุทีหลัง</Button>
      ) : (
        <Button disabled={busy || choosing} onClick={onMove}>
          {choosing ? "กำลังเลือกเตียง" : tile.bed ? "ย้ายเตียง" : "ลงเตียง"}
        </Button>
      )}
      {choosing ? (
        <Button onClick={onCancelMove}>ยกเลิก ไม่ย้ายแล้ว</Button>
      ) : (
        <Button disabled={busy} onClick={() => onQuestion({ about: "left" })}>
          ออกจาก ER แล้ว
        </Button>
      )}
    </>
  );
}

const NO_DISPOSITION = "iMed ยังไม่มีคำสั่งจำหน่ายหรือย้าย ";

function Ask({ question, name, enc, tile, occupant, busy, onTake, onPlace, onQuestion }: Props & { question: Question; name: string }) {
  if (question.about === "left") {
    return (
      <Section title={`${name} ออกจาก ER แล้วใช่ไหม`} urgent>
        <p className="text-live-soft">
          {enc.dispositionAt ? "" : NO_DISPOSITION}
          เวลาใน ER จะหยุดนับตอนนี้ จนกว่า iMed จะลงเวลาออกจริง
        </p>
        <Button tone="primary" disabled={busy} onClick={() => onPlace({ kind: "left" })}>
          ออกแล้ว
        </Button>
        <Button onClick={() => onQuestion(null)}>ยกเลิก</Button>
      </Section>
    );
  }
  const { bed, justTaken } = question;
  const other = question.occupant.displayName;
  if (question.about === "occupantLeft") {
    return (
      <Section title={`${other} (${placeName(bed)}) ออกจาก ER แล้วใช่ไหม`} urgent>
        <p className="text-live-soft">
          {occupant && !occupant.enc.dispositionAt ? NO_DISPOSITION : ""}
          เวลาใน ER ของ {other} จะหยุดนับตอนนี้ แล้ว {tile.displayName} ลง{placeName(bed)} แทน
        </p>
        <Button tone="primary" disabled={busy} onClick={() => onTake("left")}>
          {other} ออกแล้ว
        </Button>
        <Button onClick={() => onQuestion({ ...question, about: "occupied" })}>ย้อนกลับ</Button>
      </Section>
    );
  }
  return (
    <Section title={`${placeName(bed)} มี ${other} อยู่${justTaken ? " (เพิ่งลงเมื่อสักครู่)" : ""}`} urgent>
      {occupant ? (
        <p className="text-live-soft">
          ESI {occupant.tile.esi ?? "?"} · {occupant.tile.complaint} · {occupant.tile.phase} · อยู่ {stay(occupant.tile.stayMinutes)}
        </p>
      ) : null}
      <p>
        ถ้าให้ {tile.displayName} ใช้{placeName(bed)} แล้ว {other} ไปไหน
      </p>
      {tile.bed ? (
        <Button tone="primary" disabled={busy} onClick={() => onTake("swap")}>
          สลับกัน {other} ไป{placeName(tile.bed)}
        </Button>
      ) : null}
      <Button disabled={busy} onClick={() => onTake("none")}>
        {other} อยู่ที่อื่นใน ER ระบุเตียงทีหลัง
      </Button>
      <Button disabled={busy} onClick={() => onQuestion({ ...question, about: "occupantLeft" })}>
        {other} ออกจาก ER แล้ว
      </Button>
      <Button onClick={() => onQuestion(null)}>ยกเลิก</Button>
    </Section>
  );
}

function Tasks({ tile, busy, send }: Pick<Props, "tile" | "busy" | "send">) {
  const rows = followUps(tile);
  const drop = tile.gcsDrop;
  const followDrop = () => {
    if (drop) void send({ type: drop.ackedAt ? "unack" : "ack", task: drop.key, label: `GCS ลด ${drop.from}→${drop.to}` });
  };
  async function follow({ tasks, ackedAt }: FollowUp) {
    const type = ackedAt ? "unack" : "ack";
    for (const task of tasks) {
      if (type === "ack" && task.ackedAt) continue;
      if (!(await send({ type, task: task.key, label: task.action.slice(0, 80) }))) return;
    }
  }
  return (
    <Section title="ต้องทำตอนนี้" note={'"ตามแล้ว" ขึ้นจอทีวี เวลายังเดินต่อ'}>
      {drop ? (
        <TaskRow
          action={`GCS ลด ${drop.from}→${drop.to} แจ้งแพทย์`}
          owner="แพทย์"
          clock={null}
          stay={null}
          ackedAt={drop.ackedAt}
          busy={busy}
          onFollow={followDrop}
        />
      ) : null}
      {rows.map((row) => (
        <TaskRow key={row.tasks[0].key} {...row} busy={busy} onFollow={() => void follow(row)} />
      ))}
      {rows.length === 0 && !drop ? (
        <p className="text-live-soft">ไม่มีงานที่ใกล้ครบหรือเกินเวลา ({tile.phase})</p>
      ) : null}
      {tile.upcoming[0] ? (
        <p className="text-sm text-live-soft">
          ถัดไป {tile.upcoming[0].action} · {countdown(tile.upcoming[0].clock)} น.
        </p>
      ) : null}
    </Section>
  );
}

interface TaskRowProps {
  action: string;
  owner: string;
  clock: Clock | null;
  stay: Clock | null;
  ackedAt: string | null;
  busy: boolean;
  onFollow: () => void;
}

function TaskRow({ action, owner, clock, stay: total, ackedAt, busy, onFollow }: TaskRowProps) {
  const followed = ackedAt !== null;
  return (
    <div className="flex items-center gap-2 border-t border-live-line pt-1.5">
      <div className="min-w-0 flex-1">
        <p className="text-[0.9375rem] font-semibold">{action}</p>
        {followed ? (
          // On the other side of the row: a double press on "ตามแล้ว" must not undo it.
          <button
            type="button"
            disabled={busy}
            onClick={onFollow}
            aria-label={`ยกเลิกตามแล้ว ${action}`}
            className="min-h-11 cursor-pointer pr-4 text-sm text-live-soft underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-live-accent"
          >
            ยกเลิกตามแล้ว
          </button>
        ) : (
          <p className="text-[0.8125rem] text-live-soft">{owner}</p>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {clock ? <Chip clock={clock} followed={followed} /> : null}
        {total ? (
          <span className="flex items-center gap-1 text-[0.8125rem] text-live-soft">
            ESI 2 <Chip clock={total} followed={followed} small />
          </span>
        ) : null}
      </div>
      {ackedAt ? (
        <span className="w-20 shrink-0 text-center text-sm leading-tight font-semibold text-live-ok">
          ✓ ตามแล้ว
          <span className="block font-normal text-live-soft">{clockTime(Date.parse(ackedAt))}</span>
        </span>
      ) : (
        <Button
          disabled={busy}
          onClick={onFollow}
          aria-label={`ตามแล้ว ${action}`}
          className="w-20 shrink-0 !border-2 !border-live-accent !px-1 text-live-accent"
        >
          ตามแล้ว
        </Button>
      )}
    </div>
  );
}

function PlanForm({ saved, draft, busy, onDraft, send }: Pick<Props, "draft" | "busy" | "onDraft" | "send"> & { saved: string }) {
  const text = draft?.text ?? saved;
  const unchanged = text.trim() === saved;
  const overtaken = draft !== undefined && !unchanged && draft.from !== saved;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await send({ type: "plan", text })) onDraft(undefined);
  }

  return (
    <Section title="แผนขั้นต่อไป" note="ขึ้นจอทีวี อย่าพิมพ์ชื่อผู้ป่วย">
      <form onSubmit={submit} className="flex gap-2">
        <input
          aria-label="แผนขั้นต่อไป"
          value={text}
          maxLength={60}
          placeholder="เช่น รอญาติเซ็นยินยอม"
          onChange={(event) => onDraft({ text: event.target.value, from: draft?.from ?? saved })}
          className="h-11 min-w-0 flex-1 rounded-md border border-live-line bg-live-card px-3 placeholder:text-live-faint focus-visible:outline-2 focus-visible:outline-live-accent"
        />
        <Button type="submit" tone={unchanged ? "plain" : "primary"} disabled={busy || unchanged}>
          {text.trim() || unchanged ? "บันทึก" : "ลบแผน"}
        </Button>
      </form>
      {overtaken ? (
        <p role="alert" className="text-sm font-semibold text-live-warn">
          มีคนเปลี่ยนแผนเป็น “{saved || "ไม่มีแผน"}” ระหว่างที่พิมพ์ ถ้าบันทึกจะทับ
        </p>
      ) : draft !== undefined && !unchanged ? (
        <p className="text-sm text-live-accent">ยังไม่ได้บันทึก</p>
      ) : null}
    </Section>
  );
}

/** Read only: what iMed says, and what was recorded here. */
function Facts({ enc, tile, detail }: { enc: BoardEncounter; tile: Tile; detail: CaseDetail | null }) {
  return (
    <>
      {tile.pathway ? (
        <Section title={`Guideline ${PATHWAY_LABELS[tile.pathway].title}`} note="จาก iMed · ✓ ✕ = นาทีที่ใช้">
          <table className="w-full text-[0.9375rem]">
            <tbody>
              {tile.steps.map((step) => {
                const column = PATHWAY_COLUMNS[enc.pathway!.kind].find(({ key }) => key === step.key);
                return (
                  <tr key={step.key} className="border-t border-live-line first:border-t-0">
                    <th className="py-0.5 text-left font-semibold">{column?.label}</th>
                    <td className="text-sm text-live-soft">
                      {step.clock ? `เป้า ${step.clock.targetMinutes} น.` : "ไม่ต้องทำ"}
                      {step.clock && column?.target.origin === "local" ? "*" : ""}
                    </td>
                    <td className="text-sm text-live-soft">
                      {step.clock ? `ครบ ${clockTime(step.clock.dueAt)}` : ""}
                    </td>
                    <td className="text-right">
                      <StepCell step={step} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Section>
      ) : null}
      <Section title="ลำดับเวลา" note={`VN ${enc.id} · จาก iMed`}>
        <Timeline rows={timeline(enc)} />
      </Section>
      {detail && detail.history.length > 0 ? (
        <Section title="บันทึกของ incharge">
          <Timeline
            rows={[...detail.history]
              .reverse()
              .map(({ at, by, op }) => ({ at, text: `${describe(op)} · ${by}` }))}
          />
        </Section>
      ) : null}
    </>
  );
}

interface TimelineRow {
  at: string;
  text: string;
}

function Timeline({ rows }: { rows: TimelineRow[] }) {
  return (
    <ol className="text-[0.9375rem]">
      {rows.map(({ at, text }, index) => (
        <li key={index} className="flex gap-3 border-t border-live-line py-1 first:border-t-0">
          <time dateTime={at} className="shrink-0 text-live-soft tabular-nums">
            {clockTime(Date.parse(at))}
          </time>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  );
}

const DISPOSITIONS = { admit: "สั่ง admit", observe: "สั่งย้ายไป Obs", discharge: "สั่งกลับบ้าน", refer: "สั่งส่งต่อ" };

function timeline(enc: BoardEncounter): TimelineRow[] {
  const rows: { at: string | null; text: string }[] = [
    { at: enc.arrivedAt, text: "มาถึง ER" },
    { at: enc.triagedAt, text: `คัดกรอง${enc.esi ? ` ESI ${enc.previousEsi ?? enc.esi}` : ""}` },
    { at: enc.doctorSeenAt, text: "พบแพทย์" },
    ...enc.orders.flatMap((order) => [
      { at: order.orderedAt, text: `สั่ง ${order.label}` },
      { at: order.completedAt, text: `เสร็จ ${order.label}` },
    ]),
    {
      at: enc.dispositionAt,
      text: `${enc.disposition ? DISPOSITIONS[enc.disposition] : "ตัดสินใจแล้ว"} ${enc.destination ?? ""}`.trim(),
    },
  ];
  return rows
    .filter((row): row is TimelineRow => row.at !== null)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

function describe(op: CaseEvent["op"]): string {
  switch (op.type) {
    case "place":
      return describePlacement(op.placement);
    case "ack":
      return `ตามแล้ว: ${op.label}`;
    case "unack":
      return `ยกเลิกตามแล้ว: ${op.label}`;
    case "plan":
      return op.text ? `แผน: ${op.text}` : "ลบแผน";
  }
}

export function describePlacement(placement: Placement): string {
  switch (placement.kind) {
    case "bed":
      return `อยู่${placeName(placement.bed)}`;
    case "waiting":
      return "นั่งรอ ไม่ได้ใช้เตียง";
    case "left":
      return "ออกจาก ER แล้ว";
    case "none":
      return "ยังไม่ระบุเตียง";
  }
}
