// Everything the hospital is expected to tune for the live board lives here:
// bed layout, time targets and data-freshness limits. No component hardcodes
// a clinical number.

import type { Esi, PathwayKind } from "@/types/er-live";

export const SITE_LABEL = "BPK ER";

export interface BedZone {
  label: string;
  /** Acuity the zone is meant for. null = any. A guide, not a rule: see the bed picker. */
  esi: Esi | null;
  beds: readonly string[];
}

/**
 * Physical bed layout, as given by the hospital in Dec 2026. iMed has no ER
 * beds: the charge nurse places patients on these. The names A1-A6 and B1-B3
 * are ours until the names on the real beds are known.
 */
export const BED_ZONES: readonly BedZone[] = [
  { label: "ห้อง CPR", esi: 1, beds: ["CPR"] },
  { label: "ห้องหัตถการ", esi: null, beds: ["หัตถการ"] },
  { label: "ESI 2", esi: 2, beds: ["A1", "A2", "A3", "A4", "A5", "A6"] },
  { label: "ESI 3", esi: 3, beds: ["B1", "B2", "B3"] },
];

/**
 * Where a target comes from.
 * - guideline: published clinical guideline
 * - moph:      Thai Ministry of Public Health ER standard
 * - hospital:  set by this hospital
 * - local:     placeholder default, NOT from a guideline. The hospital has to
 *              confirm it. Marked with * on screen.
 */
export type TargetOrigin = "guideline" | "moph" | "hospital" | "local";

export interface Target {
  minutes: number;
  origin: TargetOrigin;
  reference: string;
}

const target = (minutes: number, origin: TargetOrigin, reference: string): Target => ({
  minutes,
  origin,
  reference,
});

const LOCAL = "ค่าเริ่มต้น รอโรงพยาบาลยืนยัน";
const ACC_AHA = "ACC/AHA ACS 2025";
const HOUR_1 = "SSC Hour-1 Bundle";
const SSC = "SSC 2026";
const NICE = "NICE NG232 (2023)";

export const TARGETS = {
  esi2Stay: target(120, "hospital", "KPI ของโรงพยาบาล"),
  triage: target(4, "moph", "ER คุณภาพ สธ. 2570"),

  acsEcg: target(10, "guideline", ACC_AHA),
  acsAspirin: target(30, "local", LOCAL),
  acsTroponin: target(60, "local", LOCAL),
  acsTroponinRepeat: target(120, "guideline", ACC_AHA),
  acsCathCall: target(20, "local", LOCAL),
  acsPpci: target(90, "guideline", ACC_AHA),
  acsTransferPci: target(120, "guideline", ACC_AHA),
  acsFibrinolysis: target(30, "guideline", "ACCF/AHA STEMI 2013"),

  sepsisLactate: target(60, "guideline", HOUR_1),
  sepsisCulture: target(60, "guideline", HOUR_1),
  sepsisAntibioticUrgent: target(60, "guideline", SSC),
  sepsisAntibioticPossible: target(180, "guideline", SSC),
  sepsisFluid: target(180, "guideline", SSC),
  sepsisLactateRepeat: target(120, "local", LOCAL),

  headFirstGcs: target(10, "local", LOCAL),
  headCtUrgent: target(60, "guideline", NICE),
  headCtRoutine: target(480, "guideline", NICE),
  headCtReport: target(60, "guideline", NICE),
  headNeurosurgery: target(30, "local", LOCAL),

  lab: target(60, "local", LOCAL),
  xray: target(45, "local", LOCAL),
  ct: target(90, "local", LOCAL),
  consult: target(30, "local", LOCAL),
  boarding: target(60, "local", LOCAL),
} as const satisfies Record<string, Target>;

/** Triage to physician, by ESI. ESI 1 is "immediate"; 1 minute allows for charting. */
export const DOCTOR_TARGETS: Record<Esi, Target> = {
  1: target(1, "moph", "MOPH ED Triage"),
  2: target(10, "moph", "MOPH ED Triage"),
  3: target(30, "moph", "MOPH ED Triage"),
  4: target(60, "moph", "MOPH ED Triage"),
  5: target(120, "moph", "MOPH ED Triage"),
};

/** Share of ESI 2 visits that must leave the ER within TARGETS.esi2Stay. */
export const ESI2_GOAL_PCT = 80;

/** A running clock turns amber once this share of its allowance is used. */
export const WARN_RATIO = 0.75;

/** Time-critical care due within this many minutes jumps ahead of the ESI 2 KPI. */
export const IMMINENT_MINUTES = 10;

export const LONG_STAY_MINUTES = 240;

/** Triage charted this long after it happened is flagged as a late entry. */
export const LATE_ENTRY_MINUTES = 10;

/** NICE NG232 observation schedule. The Thai TBI CPG 2562 matches it at GCS 15. */
export const NEURO_OBS = {
  belowFifteenEvery: 30,
  atFifteen: [
    { untilMinutes: 120, every: 30 },
    { untilMinutes: 360, every: 60 },
    { untilMinutes: Infinity, every: 120 },
  ],
  /** Charting tolerance, local default. */
  graceMinutes: 5,
} as const;

export const FRESHNESS = {
  slowAfterSeconds: 45,
  staleAfterSeconds: 120,
} as const;

export const PATHWAY_LABELS: Record<PathwayKind, { tag: string; title: string }> = {
  acs: { tag: "ACS", title: "หัวใจขาดเลือด (ACS)" },
  sepsis: { tag: "SEPSIS", title: "Sepsis" },
  head_injury: { tag: "HEAD", title: "บาดเจ็บศีรษะ" },
};
