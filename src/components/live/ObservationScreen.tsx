"use client";

import { SITE_LABEL } from "@/config/er-live.config";
import type { Task } from "@/lib/live/board";
import { clockTime, stay } from "@/lib/live/format";
import {
  buildObservation,
  type GcsReading,
  type IncomingPatient,
  type ObservationBoard,
  type ObservedPatient,
} from "@/lib/live/observation";
import type { LiveSnapshot } from "@/types/er-live";
import { EsiBadge, GcsDropBadge, PathwayTag, PatientLine } from "./BedTile";
import { LiveFrame } from "./LiveFrame";
import { TimeChip } from "./TimeChip";

const PATIENT_ROWS = 10;
const INCOMING_ROWS = 2;
const COLUMNS = "grid grid-cols-[5rem_31rem_8rem_30rem_24rem_1fr] items-center gap-x-4 border-l-[0.375rem] px-3";

export function ObservationScreen({ initial }: { initial: LiveSnapshot }) {
  return (
    <LiveFrame initial={initial} title={`${SITE_LABEL} Obs`} footer={<Footer />}>
      {(snapshot, now) => (
        <Content board={buildObservation(snapshot.observation, snapshot.encounters, now)} />
      )}
    </LiveFrame>
  );
}

function Content({ board }: { board: ObservationBoard }) {
  const { patients, incoming, census } = board;
  return (
    <>
      <section className="grid grid-cols-4 rounded-lg bg-live-card py-2.5">
        <Count label="ผู้ป่วยใน Obs" value={census.total} />
        <Count label="GCS ลดลง" value={census.gcsDrops} alert />
        <Count label="มีงานเกินเวลา" value={census.overdue} alert />
        <Count label="กำลังย้ายมาจาก ER" value={census.incoming} />
      </section>

      <section className="flex min-h-0 flex-1 flex-col rounded-lg bg-live-card py-2">
        <div className={`${COLUMNS} border-l-transparent pb-1.5 text-base text-live-soft`}>
          <span>เตียง</span>
          <span>ผู้ป่วย</span>
          <span>อยู่ Obs</span>
          <span>ต้องทำตอนนี้</span>
          <span>ถัดไป</span>
          <span>GCS ล่าสุด</span>
        </div>
        {patients.slice(0, PATIENT_ROWS).map((patient) => (
          <PatientRow key={patient.tile.id} patient={patient} />
        ))}
        {patients.length === 0 ? (
          <p className="border-t border-live-line px-3 py-4 text-xl text-live-soft">ไม่มีผู้ป่วยใน Obs</p>
        ) : null}
        <More count={patients.length - PATIENT_ROWS} />
      </section>

      <section className="rounded-lg bg-live-card py-2">
        <h2 className="px-3 pb-1 text-lg font-bold leading-normal">กำลังย้ายมาจาก ER</h2>
        {incoming.slice(0, INCOMING_ROWS).map((patient) => (
          <IncomingRow key={patient.tile.id} patient={patient} />
        ))}
        {incoming.length === 0 ? (
          <p className="border-t border-live-line px-3 pt-2 text-lg text-live-soft">ไม่มี</p>
        ) : null}
        <More count={incoming.length - INCOMING_ROWS} />
      </section>
    </>
  );
}

function Count({ label, value, alert = false }: { label: string; value: number; alert?: boolean }) {
  return (
    <div className="flex items-center justify-between border-l border-live-line px-4 first:border-l-0">
      <span className="text-xl text-live-soft">{label}</span>
      <span
        className={`rounded px-3 text-5xl font-bold leading-tight ${alert && value > 0 ? "bg-live-over text-white" : ""}`}
      >
        {value}
      </span>
    </div>
  );
}

function PatientRow({ patient }: { patient: ObservedPatient }) {
  const { tile, observedMinutes, gcs } = patient;
  const top = tile.tasks[0];
  const tone =
    tile.gcsDrop || (top?.clock.status === "overdue" && top.rank === 1)
      ? "border-l-live-over bg-live-over-wash"
      : top
        ? "border-l-live-warn bg-live-card"
        : "border-l-transparent bg-live-card";
  return (
    <div className={`${COLUMNS} max-h-20 min-h-0 flex-1 border-t border-t-live-line ${tone}`}>
      <span className="text-3xl font-bold">{tile.bed ?? "–"}</span>
      <span className="min-w-0">
        <span className="flex items-center gap-2">
          <EsiBadge esi={tile.esi} />
          <PathwayTag pathway={tile.pathway} />
          <GcsDropBadge drop={tile.gcsDrop} />
        </span>
        <span className="mt-0.5 flex text-lg leading-normal">
          <PatientLine tile={tile} />
        </span>
      </span>
      <span className="text-2xl font-bold tabular-nums">{stay(observedMinutes)}</span>
      {tile.gcsDrop ? (
        <ActionText action="แจ้งแพทย์ GCS ลดลง" owner="พยาบาล" />
      ) : top ? (
        <Urgent task={top} more={tile.tasks.length - 1} />
      ) : (
        <span className="text-xl text-live-soft">{tile.phase}</span>
      )}
      {tile.gcsDrop && top ? (
        <Urgent task={top} more={tile.tasks.length - 1} />
      ) : tile.next ? (
        <Upcoming task={tile.next} more={tile.upcoming.length - 1} />
      ) : (
        <Dash />
      )}
      {gcs.length > 0 ? <GcsTrend readings={gcs} /> : <Dash />}
    </div>
  );
}

function Urgent({ task, more }: { task: Task; more: number }) {
  return (
    <span className="flex min-w-0 items-center justify-between gap-3">
      <ActionText action={task.action} owner={task.owner} />
      <TimeChip clock={task.clock} extra={more} />
    </span>
  );
}

function ActionText({ action, owner }: { action: string; owner: string }) {
  return (
    <span className="min-w-0">
      <span className="block truncate text-xl font-semibold leading-snug">{action}</span>
      <span className="block text-base leading-snug text-live-soft">{owner}</span>
    </span>
  );
}

function Upcoming({ task, more }: { task: Task; more: number }) {
  return (
    <span className="min-w-0">
      <span className="block truncate text-lg leading-snug">{task.action}</span>
      <span className="block text-base leading-snug text-live-soft">
        ก่อน {clockTime(task.clock.dueAt)} น.{more > 0 ? ` · อีก ${more} งาน` : ""}
      </span>
    </span>
  );
}

function GcsTrend({ readings }: { readings: GcsReading[] }) {
  return (
    <span className="flex gap-5">
      {readings.map((reading, i) => (
        <span key={reading.at} className={i === readings.length - 1 ? "" : "text-live-soft"}>
          <span className="block text-2xl font-bold leading-tight tabular-nums">{reading.score}</span>
          <span className="block text-sm text-live-soft tabular-nums">{clockTime(reading.at)}</span>
        </span>
      ))}
    </span>
  );
}

function IncomingRow({ patient }: { patient: IncomingPatient }) {
  const { tile, handover } = patient;
  return (
    <div className="flex h-11 items-center gap-3 border-t border-live-line px-3 text-lg">
      <span className="w-14 shrink-0 text-xl font-bold">{tile.bed ?? "–"}</span>
      <EsiBadge esi={tile.esi} />
      <PathwayTag pathway={tile.pathway} />
      <GcsDropBadge drop={tile.gcsDrop} />
      <span className="flex w-[32rem] shrink-0">
        <PatientLine tile={tile} />
      </span>
      <span className="min-w-0 truncate text-live-soft">
        งานที่ต้องรับต่อ:{" "}
        <b className="font-semibold text-live-ink">
          {handover.length > 0 ? handover.map((task) => task.action).join(" · ") : "ไม่มีงานค้างในระบบ"}
        </b>
      </span>
    </div>
  );
}

function Dash() {
  return <span className="text-lg text-live-faint">–</span>;
}

function More({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <p className="border-t border-live-line px-3 pt-1 text-lg font-semibold text-live-soft">
      อีก {count} ราย เร่งด่วนน้อยกว่าที่แสดง
    </p>
  );
}

function Footer() {
  return (
    <>
      <span>เรียงตามความเร่งด่วน · GCS ลด = ต่ำกว่าค่าสูงสุดที่เคยวัดได้</span>
      <span>
        เวลา Lactate ซ้ำ, Lab, X-ray, CT และ consult เป็นค่าเริ่มต้น รอโรงพยาบาลยืนยัน
      </span>
    </>
  );
}
