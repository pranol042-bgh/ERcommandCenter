// Turns raw encounters into what the TV shows at a given moment. Pure: same
// input and same `now` always give the same board.

import {
  BED_ZONES,
  IMMINENT_MINUTES,
  LATE_ENTRY_MINUTES,
  LONG_STAY_MINUTES,
  OPD_ESI,
  TARGETS,
} from "@/config/er-live.config";
import type { BoardEncounter, ClinicalEncounter, Esi, PathwayKind, SlaKey } from "@/types/er-live";
import type { CaseOps } from "@/types/er-ops";
import { BED_IDS } from "./beds";
import { MINUTE, needsAttention, runClock, type Clock } from "./clock";
import { evaluatePathway, gcsDrop, type Owner, type StepResult } from "./pathways";
import { slaClocks, type SlaClock } from "./sla";

/** 1 = time-critical care, 2 = the ESI 2 stay KPI, 3 = service levels. */
type Rank = 1 | 2 | 3;

export interface Task {
  /**
   * Includes the due time, so acknowledging one GCS round or one deadline never
   * silences the next.
   */
  key: string;
  action: string;
  owner: Owner;
  clock: Clock;
  rank: Rank;
  /** When somebody took it on. The clock keeps running regardless. */
  ackedAt: string | null;
}

export interface Tile {
  id: string;
  bed: string | null;
  /** Nobody has said yet whether this patient is on a bed. */
  unplaced: boolean;
  /**
   * Seen at the OPD in front of the ER. Follows from the ESI, so a patient
   * re-triaged upward stops being "at the OPD" and needs a bed at once.
   */
  atOpd: boolean;
  plan: CaseOps["plan"];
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
  /**
   * On the way out, so somebody has to confirm when they are gone.
   * - ordered: waiting for a ward, Obs or another hospital to take them.
   * - likely:  sent home (and to the cashier first), or already gone according to iMed.
   */
  leaving: "ordered" | "likely" | null;
  pathway: PathwayKind | null;
  steps: StepResult[];
  tasks: Task[];
  /** Not urgent yet: guideline care first, then nearest due. */
  upcoming: Task[];
  gcsDrop: { from: number; to: number; key: string; ackedAt: string | null } | null;
  /** Minutes between triage happening and being saved, when notably late. */
  lateEntryMinutes: number | null;
}

export interface SlaLive {
  open: number;
  overdue: number;
  longestMinutes: number | null;
}

export interface Board {
  /** Everyone, including those at the OPD, most urgent first. */
  tiles: Tile[];
  /** Who is on each bed. */
  occupants: ReadonlyMap<string, Tile[]>;
  /** Normal capacity; beds put up for an overflow are counted apart. */
  bedCount: number;
  occupiedBeds: number;
  occupiedExtraBeds: number;
  /** Everyone in the ER without a recognised bed, so nobody can drop off the screen. */
  unbedded: Tile[];
  /** At the OPD in front of the ER: the ER team's patients, but not in the room. */
  opd: Tile[];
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
  if (enc.dispositionAt) {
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

/** Within a tier, work nobody has taken on comes first. */
export function compareTasks(a: Task, b: Task): number {
  return (
    tier(a) - tier(b) ||
    Number(a.ackedAt !== null) - Number(b.ackedAt !== null) ||
    a.clock.dueAt - b.clock.dueAt
  );
}

export function toTile(enc: BoardEncounter, now: number): Tile {
  const phase = enc.reportedLeft ? { label: "รอยืนยันออก", owner: "พยาบาล" as const } : phaseOf(enc);
  const steps = evaluatePathway(enc, now);
  const esi2 =
    enc.esi === 2 ? runClock(enc.arrivedAt, enc.departedAt, TARGETS.esi2Stay.minutes, now) : null;

  const { placement, plan, acks } = enc.ops;
  const atOpd = placement.kind === "none" && enc.esi !== null && OPD_ESI.includes(enc.esi);
  const running: Task[] = [];
  const run = (id: string, task: Pick<Task, "action" | "owner" | "clock" | "rank">) => {
    const key = `${id}@${task.clock.dueAt}`;
    running.push({ ...task, key, ackedAt: acks[key] ?? null });
  };
  for (const { key, action, owner, clock } of steps) {
    if (clock) run(key, { action, owner, clock, rank: 1 });
  }
  if (esi2) {
    run("esi2", { action: `ESI 2: ${phase.label}`, owner: phase.owner, clock: esi2, rank: 2 });
  }
  for (const sla of slaClocks(enc, now)) {
    if (sla.coveredByPathway) continue;
    run(sla.id, {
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

  const drop = gcsDrop(enc);
  const dropKey = drop ? `gcs_drop:${drop.from}-${drop.to}` : "";

  const entryDelay =
    enc.triagedAt && enc.triageRecordedAt
      ? (Date.parse(enc.triageRecordedAt) - Date.parse(enc.triagedAt)) / MINUTE
      : 0;

  return {
    id: enc.id,
    bed: placement.kind === "bed" ? placement.bed : null,
    unplaced: placement.kind === "none" && !atOpd,
    atOpd,
    plan,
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
    leaving:
      enc.reportedLeft || (enc.dispositionAt && enc.disposition === "discharge")
        ? "likely"
        : enc.dispositionAt
          ? "ordered"
          : null,
    pathway: enc.pathway?.kind ?? null,
    steps,
    tasks,
    upcoming,
    gcsDrop: drop ? { ...drop, key: dropKey, ackedAt: acks[dropKey] ?? null } : null,
    lateEntryMinutes: entryDelay >= LATE_ENTRY_MINUTES ? Math.round(entryDelay) : null,
  };
}

/** A fall in GCS that nobody has followed up. It has no deadline, so no clock shows it. */
export const openGcsDrop = ({ gcsDrop }: Pick<Tile, "gcsDrop">) => gcsDrop !== null && gcsDrop.ackedAt === null;

/** Something is past its deadline, or the GCS has fallen. */
export const isLate = (tile: Tile) => openGcsDrop(tile) || tile.tasks.some(({ clock }) => clock.status === "overdue");
/** Something is close to its deadline and nothing is past it. */
export const isNear = (tile: Tile) => !isLate(tile) && tile.tasks.length > 0;

/** An open fall in GCS comes before any clock: sickest first, then the lowest score. */
function compareTiles(a: Tile, b: Tile): number {
  const fallen = openGcsDrop(a);
  if (fallen !== openGcsDrop(b)) return fallen ? -1 : 1;
  if (fallen) return (a.esi ?? 0) - (b.esi ?? 0) || a.gcsDrop!.to - b.gcsDrop!.to;
  if (a.tasks.length && b.tasks.length) return compareTasks(a.tasks[0], b.tasks[0]);
  if (a.tasks.length !== b.tasks.length) return b.tasks.length - a.tasks.length;
  return (a.esi ?? 0) - (b.esi ?? 0) || b.stayMinutes - a.stayMinutes;
}

export function buildBoard(encounters: readonly BoardEncounter[], now: number): Board {
  const tiles = encounters.map((enc) => toTile(enc, now)).sort(compareTiles);

  const inEr = tiles.filter((t) => !t.atOpd);
  const occupants = new Map(BED_IDS.map((id) => [id, tiles.filter((t) => t.bed === id)]));
  const bedsOf = (extra: boolean) =>
    BED_ZONES.filter((zone) => (zone.extra ?? false) === extra).flatMap((zone) => zone.beds);
  const occupied = (beds: string[]) => beds.filter((id) => occupants.get(id)?.length).length;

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
    tiles,
    occupants,
    bedCount: bedsOf(false).length,
    occupiedBeds: occupied(bedsOf(false)),
    occupiedExtraBeds: occupied(bedsOf(true)),
    // Not yet asked about first: those are the charge nurse's to sort out.
    unbedded: inEr
      .filter((t) => t.bed === null || !BED_IDS.includes(t.bed))
      .sort((a, b) => Number(b.unplaced) - Number(a.unplaced)),
    opd: tiles.filter((t) => t.atOpd),
    queue: tiles.filter((t) => isLate(t) || isNear(t)),
    esi2: tiles.filter((t) => t.esi2 !== null).sort((a, b) => b.stayMinutes - a.stayMinutes),
    pathways: {
      acs: byPathway("acs"),
      sepsis: byPathway("sepsis"),
      head_injury: byPathway("head_injury"),
    },
    sla,
    census: {
      total: inEr.length,
      awaitingTriage: encounters.filter((e) => !e.triagedAt).length,
      boarding: encounters.filter((e) => e.disposition === "admit" && e.dispositionAt).length,
      // The ER team looks after the OPD patients too, so one forgotten there counts.
      longStay: tiles.filter((t) => t.stayMinutes > LONG_STAY_MINUTES).length,
    },
  };
}
