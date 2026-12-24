// Turns raw encounters into what the TV shows at a given moment. Pure: same
// input and same `now` always give the same board.

import {
  BED_ROWS,
  IMMINENT_MINUTES,
  LATE_ENTRY_MINUTES,
  LONG_STAY_MINUTES,
  TARGETS,
} from "@/config/er-live.config";
import type { BoardEncounter, Esi, PathwayKind, SlaKey } from "@/types/er-live";
import { MINUTE, needsAttention, runClock, type Clock } from "./clock";
import { evaluatePathway, gcsDrop, type ClinicalEncounter, type Owner, type StepResult } from "./pathways";
import { slaClocks, type SlaClock } from "./sla";

/** 1 = time-critical care, 2 = the ESI 2 stay KPI, 3 = service levels. */
type Rank = 1 | 2 | 3;

export interface Task {
  action: string;
  owner: Owner;
  clock: Clock;
  rank: Rank;
}

export interface Tile {
  id: string;
  bed: string | null;
  temporary: boolean;
  displayName: string;
  hnTail: string | null;
  sex: "M" | "F" | null;
  age: number | null;
  complaint: string;
  esi: Esi | null;
  previousEsi: Esi | null;
  stayMinutes: number;
  /** Only for ESI 2: the 120-minute KPI clock. */
  esi2: Clock | null;
  phase: string;
  pathway: PathwayKind | null;
  steps: StepResult[];
  tasks: Task[];
  /** Work not yet pressing: guideline care first, then nearest due. */
  upcoming: Task[];
  /** The first of `upcoming`, shown when nothing is urgent. */
  next: Task | null;
  gcsDrop: { from: number; to: number } | null;
  /** Minutes between triage happening and being saved, when notably late. */
  lateEntryMinutes: number | null;
}

export interface SlaLive {
  open: number;
  overdue: number;
  longestMinutes: number | null;
}

export interface Board {
  beds: { id: string; occupants: Tile[] }[][];
  bedCount: number;
  occupiedBeds: number;
  /** Everyone without a recognised bed, so nobody can drop off the screen. */
  unbedded: Tile[];
  /** Patients with something to act on, most urgent first. */
  queue: Tile[];
  esi2: Tile[];
  pathways: Record<PathwayKind, Tile[]>;
  sla: Record<SlaKey, SlaLive>;
  census: { total: number; awaitingTriage: number; boarding: number; longStay: number };
}

function phaseOf(enc: ClinicalEncounter): { label: string; owner: Owner } {
  if (!enc.triagedAt) return { label: "รอคัดกรอง", owner: "พยาบาล" };
  if (!enc.doctorSeenAt) return { label: "รอแพทย์ตรวจ", owner: "แพทย์" };
  const inObservation = enc.disposition === "observe" && enc.departedAt !== null;
  if (enc.dispositionAt && !inObservation) {
    if (enc.disposition === "admit") {
      return { label: `รอขึ้น ${enc.destination ?? "หอผู้ป่วย"}`, owner: "หอผู้ป่วย" };
    }
    if (enc.disposition === "observe") return { label: "รอย้ายไป Obs", owner: "พยาบาล" };
    if (enc.disposition === "refer") return { label: "รอส่งต่อ", owner: "พยาบาล" };
    return { label: "รอกลับบ้าน", owner: "พยาบาล" };
  }
  const open = enc.orders.filter((o) => !o.completedAt);
  if (open.length > 0) {
    const owner: Owner = open.some((o) => o.type === "lab")
      ? "Lab"
      : open.some((o) => o.type === "xray" || o.type === "ct")
        ? "รังสี"
        : "ที่ปรึกษา";
    const names = open.slice(0, 2).map((o) => o.label).join(", ");
    return { label: `รอ ${names}${open.length > 2 ? ` +${open.length - 2}` : ""}`, owner };
  }
  if (inObservation) return { label: "สังเกตอาการ", owner: "พยาบาล" };
  return { label: "รอแพทย์ตัดสินใจ", owner: "แพทย์" };
}

function rankOfSla(sla: SlaClock, esi: Esi | null): Rank {
  // An untriaged patient could be anyone, and ESI 1-2 waiting for a doctor is
  // time-critical in itself.
  if (sla.key === "triage") return 1;
  if (sla.key === "doctor" && (esi === 1 || esi === 2)) return 1;
  return 3;
}

/**
 * Lower is more urgent. Care that is late or about to be late comes before the
 * stay KPI, and the KPI before service levels, so a late lab result can never
 * outrank antibiotics for septic shock.
 */
function tier({ rank, clock }: Task): number {
  const overdue = clock.status === "overdue";
  if (rank === 1 && overdue) return 0;
  if (rank === 1 && clock.remainingMinutes <= IMMINENT_MINUTES) return 1;
  if (rank === 2 && overdue) return 2;
  if (rank !== 3) return 3;
  return overdue ? 4 : 5;
}

export function compareTasks(a: Task, b: Task): number {
  return tier(a) - tier(b) || a.clock.dueAt - b.clock.dueAt;
}

export function toTile(enc: BoardEncounter, now: number): Tile {
  const phase = phaseOf(enc);
  const steps = evaluatePathway(enc, now);
  const esi2 =
    enc.esi === 2 ? runClock(enc.arrivedAt, enc.departedAt, TARGETS.esi2Stay.minutes, now) : null;

  const running: Task[] = [];
  for (const { action, owner, clock } of steps) {
    if (clock) running.push({ action, owner, clock, rank: 1 });
  }
  if (esi2) {
    running.push({ action: `ESI 2: ${phase.label}`, owner: phase.owner, clock: esi2, rank: 2 });
  }
  for (const sla of slaClocks(enc, now)) {
    if (sla.coveredByPathway) continue;
    running.push({
      action: sla.action,
      owner: sla.owner,
      clock: sla.clock,
      rank: rankOfSla(sla, enc.esi),
    });
  }
  const tasks = running.filter((t) => needsAttention(t.clock.status)).sort(compareTasks);
  const upcoming = running
    .filter((t) => t.clock.status === "pending" && t.rank !== 2)
    .sort((a, b) => a.rank - b.rank || a.clock.dueAt - b.clock.dueAt);

  const entryDelay =
    enc.triagedAt && enc.triageRecordedAt
      ? (Date.parse(enc.triageRecordedAt) - Date.parse(enc.triagedAt)) / MINUTE
      : 0;

  return {
    id: enc.id,
    bed: enc.bed,
    temporary: enc.temporary,
    displayName: enc.displayName,
    hnTail: enc.hnTail,
    sex: enc.sex,
    age: enc.age,
    complaint: enc.complaint,
    esi: enc.esi,
    previousEsi: enc.previousEsi,
    stayMinutes: Math.max(0, (now - Date.parse(enc.arrivedAt)) / MINUTE),
    esi2,
    phase: phase.label,
    pathway: enc.pathway?.kind ?? null,
    steps,
    tasks,
    upcoming,
    next: upcoming[0] ?? null,
    gcsDrop: gcsDrop(enc),
    lateEntryMinutes: entryDelay >= LATE_ENTRY_MINUTES ? Math.round(entryDelay) : null,
  };
}

export function compareTiles(a: Tile, b: Tile): number {
  if (a.tasks.length && b.tasks.length) return compareTasks(a.tasks[0], b.tasks[0]);
  if (a.tasks.length !== b.tasks.length) return b.tasks.length - a.tasks.length;
  return (a.esi ?? 0) - (b.esi ?? 0) || b.stayMinutes - a.stayMinutes;
}

export function buildBoard(encounters: readonly BoardEncounter[], now: number): Board {
  const tiles = encounters.map((enc) => toTile(enc, now)).sort(compareTiles);
  const bedIds = new Set(BED_ROWS.flat());

  const beds = BED_ROWS.map((row) =>
    row.map((id) => ({ id, occupants: tiles.filter((t) => t.bed === id) }))
  );

  const sla = Object.fromEntries(
    (["triage", "doctor", "ecg", "lab", "xray", "ct", "consult", "boarding"] as const).map((key) => [
      key,
      { open: 0, overdue: 0, longestMinutes: null } as SlaLive,
    ])
  ) as Record<SlaKey, SlaLive>;
  for (const enc of encounters) {
    for (const { key, clock } of slaClocks(enc, now)) {
      if (clock.status === "met" || clock.status === "late") continue;
      const row = sla[key];
      row.open += 1;
      if (clock.status === "overdue") row.overdue += 1;
      row.longestMinutes = Math.max(row.longestMinutes ?? 0, clock.elapsedMinutes);
    }
  }

  const byPathway = (kind: PathwayKind) => tiles.filter((t) => t.pathway === kind);

  return {
    beds,
    bedCount: bedIds.size,
    occupiedBeds: beds.flat().filter((b) => b.occupants.length > 0).length,
    unbedded: tiles.filter((t) => t.bed === null || !bedIds.has(t.bed)),
    queue: tiles.filter((t) => t.tasks.length > 0),
    esi2: tiles.filter((t) => t.esi2 !== null).sort((a, b) => b.stayMinutes - a.stayMinutes),
    pathways: {
      acs: byPathway("acs"),
      sepsis: byPathway("sepsis"),
      head_injury: byPathway("head_injury"),
    },
    sla,
    census: {
      total: tiles.length,
      awaitingTriage: encounters.filter((e) => !e.triagedAt).length,
      boarding: encounters.filter((e) => e.disposition === "admit" && e.dispositionAt).length,
      longStay: tiles.filter((t) => t.stayMinutes > LONG_STAY_MINUTES).length,
    },
  };
}
