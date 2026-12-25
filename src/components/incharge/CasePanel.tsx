"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { EsiBadge } from "@/components/live/BedTile";
import { StepCell } from "@/components/live/PathwayPanel";
import { TimeChip } from "@/components/live/TimeChip";
import { PATHWAY_LABELS } from "@/config/er-live.config";
import { placeName } from "@/lib/live/beds";
import type { Tile } from "@/lib/live/board";
import { countdown, clockTime, stay } from "@/lib/live/format";
import { PATHWAY_COLUMNS } from "@/lib/live/pathways";
import type { BoardEncounter } from "@/types/er-live";
import type { CaseCommand, CaseDetail, CaseEvent, Placement } from "@/types/er-ops";
import { fetchDetail, sendCommand, type SendResult } from "./api";
import { BedPicker } from "./BedPicker";
import { Button } from "./Button";

interface Props {
  enc: BoardEncounter;
  tile: Tile;
  occupants: ReadonlyMap<string, Tile>;
  /** Other patients still without a bed, to work through in one go. */
  nextUnplaced: Tile | null;
  onOpen: (id: string) => void;
  onClose: () => void;
  onSignedOut: () => void;
}

const FAILURES: Record<Exclude<SendResult, { ok: true }>["reason"], string | null> = {
  occupied: null, // The bed picker asks what to do.
  gone: "ผู้ป่วยรายนี้ไม่อยู่ใน ER แล้ว",
  unknown_bed: "ไม่รู้จักเตียงนี้",
  failed: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง",
  signed_out: null,
};

export function CasePanel({ enc, tile, occupants, nextUnplaced, onOpen, onClose, onSignedOut }: Props) {
  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const [moving, setMoving] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const { placement } = enc.ops;
  const left = placement.kind === "left";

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

  async function send(command: CaseCommand): Promise<SendResult> {
    setBusy(true);
    setError(null);
    const result = await sendCommand(enc.id, command);
    setBusy(false);
    if (!result.ok) {
      if (result.reason === "signed_out") onSignedOut();
      else setError(FAILURES[result.reason]);
    }
    return result;
  }

  const follow = (task: string, label: string, ackedAt: string | null) =>
    send({ type: ackedAt ? "unack" : "ack", task, label });

  return (
    <div ref={panel} tabIndex={-1} className="flex flex-col gap-3 outline-none">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl leading-snug font-bold">{detail?.name ?? tile.displayName}</h2>
          <p className="text-live-soft">
            {[
              detail?.hn ? `HN ${detail.hn}` : enc.temporary ? "ยังไม่มี HN" : null,
              `VN ${enc.id}`,
              enc.sex === "M" ? "ชาย" : enc.sex === "F" ? "หญิง" : null,
              enc.age === null ? null : `${enc.age} ปี`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2">
            <EsiBadge esi={tile.esi} />
            <span>{enc.complaint}</span>
            <span className="text-live-soft">อยู่ ER {stay(tile.stayMinutes)} ชม.</span>
          </p>
        </div>
        <Button onClick={onClose} aria-label="ปิด">
          ✕
        </Button>
      </header>

      {error ? (
        <p role="alert" className="rounded-md bg-live-over px-3 py-2 font-bold text-white">
          {error}
        </p>
      ) : null}

      {left ? (
        <Section title="ออกจาก ER แล้ว" note="รอ iMed ปิด visit">
          <Button disabled={busy} onClick={() => send({ type: "place", placement: { kind: "none" } })}>
            ยังอยู่ใน ER กดผิด
          </Button>
        </Section>
      ) : tile.unplaced || moving ? (
        <Section title={tile.unplaced ? "ผู้ป่วยอยู่เตียงไหน" : "ย้ายไปไหน"} note="iMed ไม่มีข้อมูลเตียง" urgent>
          <BedPicker
            bed={tile.bed}
            esi={tile.esi}
            occupants={occupants}
            hasDisposition={enc.dispositionAt !== null}
            busy={busy}
            send={send}
            onDone={() => {
              setMoving(false);
              setPlaced(true);
            }}
            onCancel={tile.unplaced ? undefined : () => setMoving(false)}
          />
        </Section>
      ) : (
        <Section title="ตำแหน่ง" note={tile.atOpd ? `ตามผลคัดกรอง ESI ${tile.esi}` : undefined}>
          <div className="flex items-center gap-3">
            <span className="flex-1 text-2xl font-bold">
              {tile.bed ? placeName(tile.bed) : tile.atOpd ? "ตรวจที่ OPD หน้า ER" : "นั่งรอ ไม่ได้ใช้เตียง"}
            </span>
            <Button onClick={() => setMoving(true)}>{tile.bed ? "ย้ายเตียง" : "ลงเตียง"}</Button>
          </div>
          {placed && nextUnplaced ? (
            <Button onClick={() => onOpen(nextUnplaced.id)}>
              ระบุเตียงรายถัดไป: {nextUnplaced.displayName} →
            </Button>
          ) : null}
        </Section>
      )}

      {left ? null : (
        <>
          <Section title="ต้องทำตอนนี้" note={'"ตามแล้ว" ขึ้นจอทีวี แต่เวลายังเดินต่อ'}>
            {tile.gcsDrop ? (
              <TaskRow
                action={`GCS ลด ${tile.gcsDrop.from}→${tile.gcsDrop.to} แจ้งแพทย์`}
                owner="แพทย์"
                ackedAt={tile.gcsDrop.ackedAt}
                busy={busy}
                onFollow={() => {
                  const { key, from, to, ackedAt } = tile.gcsDrop!;
                  void follow(key, `GCS ลด ${from}→${to}`, ackedAt);
                }}
              />
            ) : null}
            {tile.tasks.map((task) => (
              <TaskRow
                key={task.key}
                action={task.action}
                owner={task.owner}
                ackedAt={task.ackedAt}
                busy={busy}
                chip={<TimeChip clock={task.clock} />}
                onFollow={() => follow(task.key, task.action.slice(0, 80), task.ackedAt)}
              />
            ))}
            {tile.tasks.length === 0 && !tile.gcsDrop ? (
              <p className="text-live-soft">ไม่มีงานที่ใกล้ครบหรือเกินเวลา ({tile.phase})</p>
            ) : null}
            {tile.upcoming[0] ? (
              <p className="text-live-soft">
                ถัดไป {tile.upcoming[0].action} · {countdown(tile.upcoming[0].clock)} น.
              </p>
            ) : null}
          </Section>

          <PlanForm key={tile.plan?.at ?? "empty"} text={tile.plan?.text ?? ""} busy={busy} send={send} />
        </>
      )}

      {tile.pathway ? (
        <Section title={`Guideline ${PATHWAY_LABELS[tile.pathway].title}`} note="จาก iMed">
          <table className="w-full">
            <tbody>
              {tile.steps.map((step) => {
                const column = PATHWAY_COLUMNS[enc.pathway!.kind].find(({ key }) => key === step.key);
                return (
                  <tr key={step.key} className="border-t border-live-line first:border-t-0">
                    <th className="py-1 text-left font-semibold">{column?.label}</th>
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

      <Section title="ลำดับเวลา" note="จาก iMed แก้ที่นี่ไม่ได้">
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
    </div>
  );
}

interface SectionProps {
  title: string;
  note?: string;
  urgent?: boolean;
  children: React.ReactNode;
}

function Section({ title, note, urgent = false, children }: SectionProps) {
  return (
    <section
      aria-label={title}
      className={`flex flex-col gap-2 rounded-lg p-3 ${
        urgent ? "bg-live-page ring-2 ring-live-accent" : "bg-live-page"
      }`}
    >
      <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 text-lg font-bold">
        {title}
        {note ? <span className="text-sm font-normal text-live-soft">{note}</span> : null}
      </h3>
      {children}
    </section>
  );
}

interface TaskRowProps {
  action: string;
  owner: string;
  ackedAt: string | null;
  busy: boolean;
  chip?: React.ReactNode;
  onFollow: () => void;
}

function TaskRow({ action, owner, ackedAt, busy, chip, onFollow }: TaskRowProps) {
  return (
    <div className="flex items-center gap-3 border-t border-live-line pt-2">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{action}</p>
        <p className="text-sm text-live-soft">
          {owner}
          {ackedAt ? ` · ✓ ตามแล้ว ${clockTime(Date.parse(ackedAt))}` : ""}
        </p>
      </div>
      {chip}
      <Button disabled={busy} onClick={onFollow} aria-label={`${ackedAt ? "ยกเลิกตามแล้ว" : "ตามแล้ว"} ${action}`}>
        {ackedAt ? "ยกเลิก" : "ตามแล้ว"}
      </Button>
    </div>
  );
}

interface PlanFormProps {
  text: string;
  busy: boolean;
  send: (command: CaseCommand) => Promise<SendResult>;
}

function PlanForm({ text, busy, send }: PlanFormProps) {
  const [draft, setDraft] = useState(text);
  const unchanged = draft.trim() === text;

  function submit(event: FormEvent) {
    event.preventDefault();
    void send({ type: "plan", text: draft });
  }

  return (
    <Section title="แผนขั้นต่อไป" note="ขึ้นจอทีวี อย่าพิมพ์ชื่อผู้ป่วย">
      <form onSubmit={submit} className="flex gap-2">
        <input
          aria-label="แผนขั้นต่อไป"
          value={draft}
          maxLength={60}
          placeholder="เช่น รอญาติเซ็นยินยอม"
          onChange={(event) => setDraft(event.target.value)}
          className="h-11 min-w-0 flex-1 rounded-md border border-live-line bg-live-card px-3 placeholder:text-live-faint focus-visible:outline-2 focus-visible:outline-live-accent"
        />
        <Button type="submit" tone={unchanged ? "plain" : "primary"} disabled={busy || unchanged}>
          {draft.trim() || unchanged ? "บันทึก" : "ลบแผน"}
        </Button>
      </form>
    </Section>
  );
}

interface TimelineRow {
  at: string;
  text: string;
}

function Timeline({ rows }: { rows: TimelineRow[] }) {
  return (
    <ol>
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

function describePlacement(placement: Placement): string {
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
