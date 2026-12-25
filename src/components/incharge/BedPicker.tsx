"use client";

import { useState } from "react";
import {
  BED_ZONES,
  EXTRA_CELL,
  FLOOR_PLAN,
  OPD_ESI,
  WAITING_CELL,
} from "@/config/er-live.config";
import { PLAN_CELLS, placeName, zoneOf } from "@/lib/live/beds";
import type { Tile } from "@/lib/live/board";
import type { CaseCommand } from "@/types/er-ops";
import type { SendResult } from "./api";
import { Button } from "./Button";

const EXTRA_BEDS = BED_ZONES.filter((zone) => zone.extra).flatMap((zone) => zone.beds);

type PlaceCommand = Extract<CaseCommand, { type: "place" }>;

interface Props {
  /** The patient's own bed, if any. */
  bed: string | null;
  esi: Tile["esi"];
  occupants: ReadonlyMap<string, Tile>;
  /** iMed already has an order to admit, observe, refer or discharge. */
  hasDisposition: boolean;
  busy: boolean;
  send: (command: PlaceCommand) => Promise<SendResult>;
  onDone: () => void;
  /** Missing when the patient has no place yet: then it has to be answered. */
  onCancel?: () => void;
}

type Asking =
  | { about: "occupied"; bed: string; occupant: { id: string; displayName: string }; justTaken: boolean }
  | { about: "left" }
  | null;

export function BedPicker({ bed: ownBed, esi, occupants, hasDisposition, busy, send, onDone, onCancel }: Props) {
  const [asking, setAsking] = useState<Asking>(null);

  async function place(command: Omit<PlaceCommand, "type">) {
    const result = await send({ type: "place", ...command });
    if (result.ok) {
      setAsking(null);
      onDone();
    } else if (result.reason === "occupied" && command.placement.kind === "bed") {
      setAsking({ about: "occupied", bed: command.placement.bed, occupant: result.occupant, justTaken: true });
    }
  }

  function choose(bed: string) {
    const occupant = occupants.get(bed);
    if (occupant) setAsking({ about: "occupied", bed, occupant, justTaken: false });
    else void place({ placement: { kind: "bed", bed } });
  }

  if (asking?.about === "occupied") {
    const { bed, occupant } = asking;
    const take = (then: "swap" | "none" | "left") =>
      place({ placement: { kind: "bed", bed }, occupant: { id: occupant.id, then } });
    return (
      <Question
        title={`${placeName(bed)} มี ${occupant.displayName} อยู่${asking.justTaken ? " (เพิ่งลงเมื่อสักครู่)" : ""}`}
        note="ถ้าให้ผู้ป่วยรายนี้ใช้แทน คนเดิมไปไหน"
        onCancel={() => setAsking(null)}
      >
        {ownBed ? (
          <Button tone="primary" disabled={busy} onClick={() => take("swap")}>
            สลับกัน คนเดิมไป{placeName(ownBed)}
          </Button>
        ) : null}
        <Button disabled={busy} onClick={() => take("none")}>
          ย้ายไปที่อื่นใน ER ระบุเตียงทีหลัง
        </Button>
        <Button disabled={busy} onClick={() => take("left")}>
          ออกจาก ER แล้ว
        </Button>
      </Question>
    );
  }

  if (asking?.about === "left") {
    return (
      <Question
        title="ผู้ป่วยออกจาก ER แล้วจริงหรือไม่"
        note={`${
          hasDisposition ? "" : "iMed ยังไม่มีคำสั่งจำหน่ายหรือย้าย "
        }เวลาใน ER จะหยุดนับตอนนี้ จนกว่า iMed จะลงเวลาออกจริง`}
        onCancel={() => setAsking(null)}
      >
        <Button tone="primary" disabled={busy} onClick={() => place({ placement: { kind: "left" } })}>
          ออกแล้ว
        </Button>
      </Question>
    );
  }

  const bedButton = (bed: string) => {
    const occupant = occupants.get(bed);
    const own = bed === ownBed;
    const zone = zoneOf(bed);
    const tone = own
      ? "bg-live-ink text-live-page"
      : occupant
        ? "border border-live-line text-live-faint"
        : zone?.esi === esi && esi !== null
          ? "bg-live-accent text-live-page"
          : "border-2 border-live-accent bg-live-raised";
    return (
      <button
        key={bed}
        type="button"
        disabled={busy || own}
        onClick={() => choose(bed)}
        className={`min-h-14 min-w-0 cursor-pointer rounded-md px-1 py-1 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink disabled:cursor-default ${tone}`}
      >
        <span className="block text-lg leading-tight font-bold">{bed}</span>
        <span className="block truncate text-sm leading-tight">
          {own ? "อยู่ที่นี่" : occupant ? occupantLine(occupant) : zone?.esi ? `ว่าง · ESI ${zone.esi}` : "ว่าง"}
        </span>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm text-live-soft">
        ผังตามห้องจริง{esi && BED_ZONES.some((zone) => zone.esi === esi) ? ` · ช่องสีฟ้า = ว่างและตรงกับ ESI ${esi}` : ""}
      </p>
      <div
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${FLOOR_PLAN[0].length}, minmax(0, 1fr))` }}
      >
        {PLAN_CELLS.map(({ name, area }) => (
          <div key={name} className="grid gap-1.5" style={{ gridArea: area }}>
            {name === WAITING_CELL ? (
              <Button disabled={busy} onClick={() => place({ placement: { kind: "waiting" } })}>
                นั่งรอ ไม่ได้ใช้เตียง
              </Button>
            ) : (
              (name === EXTRA_CELL ? EXTRA_BEDS : [name]).map(bedButton)
            )}
          </div>
        ))}
      </div>
      <div className="grid auto-cols-fr grid-flow-col gap-1.5">
        {esi && OPD_ESI.includes(esi) ? (
          <Button disabled={busy} onClick={() => place({ placement: { kind: "none" } })}>
            ไปตรวจที่ OPD หน้า ER
          </Button>
        ) : null}
        <Button disabled={busy} onClick={() => setAsking({ about: "left" })}>
          ออกจาก ER แล้ว
        </Button>
      </div>
      {onCancel ? <Button onClick={onCancel}>ไม่ย้ายแล้ว</Button> : null}
    </div>
  );
}

const occupantLine = ({ displayName, esi }: Tile) => `${esi ? `ESI ${esi} ` : ""}${displayName}`;

interface QuestionProps {
  title: string;
  note: string;
  onCancel: () => void;
  children: React.ReactNode;
}

function Question({ title, note, onCancel, children }: QuestionProps) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-2">
      <p className="text-lg font-bold">{title}</p>
      <p className="text-live-soft">{note}</p>
      {children}
      <Button onClick={onCancel}>ยกเลิก</Button>
    </div>
  );
}
