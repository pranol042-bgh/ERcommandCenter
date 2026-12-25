"use client";

import { useState } from "react";
import { BED_ZONES } from "@/config/er-live.config";
import { placeName } from "@/lib/live/beds";
import type { Tile } from "@/lib/live/board";
import type { CaseCommand } from "@/types/er-ops";
import type { SendResult } from "./api";
import { Button } from "./Button";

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

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-6 gap-1.5">
        {BED_ZONES.map((zone) => {
          const room = zone.beds.length === 1;
          const matches = esi !== null && zone.esi === esi;
          return (
            <fieldset key={zone.label} className={`min-w-0 ${room ? "col-span-3" : "col-span-6"}`}>
              <legend className={`text-sm ${matches ? "font-bold text-live-accent" : "text-live-soft"}`}>
                {zone.label}
                {matches ? " · ตรงกับผู้ป่วย" : ""}
              </legend>
              <div className={`grid gap-1.5 ${room ? "" : "grid-cols-3"}`}>
                {zone.beds.map((bed) => {
                  const occupant = occupants.get(bed);
                  const own = bed === ownBed;
                  return (
                    <button
                      key={bed}
                      type="button"
                      disabled={busy || own}
                      onClick={() => choose(bed)}
                      className={`min-h-14 min-w-0 cursor-pointer rounded-md px-1 py-1 text-center focus-visible:outline-2 focus-visible:outline-live-accent disabled:cursor-default ${
                        own
                          ? "bg-live-ink text-live-page"
                          : occupant
                            ? "border border-live-line text-live-faint"
                            : "border-2 border-live-accent bg-live-raised"
                      }`}
                    >
                      <span className="block text-lg leading-tight font-bold">{bed}</span>
                      <span className="block truncate text-sm leading-tight">
                        {own ? "อยู่ที่นี่" : occupant ? occupantLine(occupant) : "ว่าง"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Button disabled={busy} onClick={() => place({ placement: { kind: "waiting" } })}>
          นั่งรอ ไม่ได้ใช้เตียง
        </Button>
        <Button disabled={busy} onClick={() => setAsking({ about: "left" })}>
          ออกจาก ER แล้ว
        </Button>
      </div>
      {onCancel ? <Button onClick={onCancel}>ไม่ย้ายแล้ว</Button> : null}
    </div>
  );
}

const occupantLine = ({ displayName, esi }: Tile) => `${esi ? `ESI ${esi} · ` : ""}${displayName}`;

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
