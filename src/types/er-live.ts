// Contract between a live data source (iMed view, or the simulator) and the
// live board. The source supplies raw timestamps only; every status, countdown
// and percentage is derived in src/lib/live so that there is a single set of rules.

import { z } from "zod";
import type { CaseOps } from "./er-ops";

const instant = z.iso.datetime({ offset: true });
const event = instant.nullable().default(null);

export const esiSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);

export const orderSchema = z.object({
  id: z.string(),
  type: z.enum(["ecg", "lab", "xray", "ct", "consult"]),
  label: z.string(),
  orderedAt: instant,
  /** Result released, film reported, or consultant arrived. */
  completedAt: event,
});

export const acsSchema = z.object({
  kind: z.literal("acs"),
  /** null until the first ECG has been read. */
  variant: z.enum(["stemi", "nste"]).nullable().default(null),
  reperfusion: z.enum(["ppci", "transfer_pci", "fibrinolysis"]).default("ppci"),
  ecgAt: event,
  aspirinAt: event,
  aspirinContraindicated: z.boolean().default(false),
  troponinSampledAt: event,
  troponinAt: event,
  /** Set false when the first hs-troponin already settles the diagnosis. */
  troponinRepeatNeeded: z.boolean().default(true),
  troponinRepeatAt: event,
  cathCalledAt: event,
  reperfusedAt: event,
});

export const sepsisSchema = z.object({
  kind: z.literal("sepsis"),
  recognizedAt: instant,
  likelihood: z.enum(["shock", "probable", "possible"]),
  hypotension: z.boolean().default(false),
  lactateAt: event,
  lactateValue: z.number().nullable().default(null),
  lactateRepeatAt: event,
  cultureAt: event,
  antibioticAt: event,
  /** 30 mL/kg crystalloid completed. */
  fluidAt: event,
  /** Physician decided against the full bolus (e.g. heart failure, ESRD). */
  fluidDeferred: z.boolean().default(false),
});

export const headInjurySchema = z.object({
  kind: z.literal("head_injury"),
  injuredAt: event,
  /** When a CT risk factor was identified; starts the 1-hour CT clock. */
  riskIdentifiedAt: event,
  ctUrgency: z.enum(["within_1h", "within_8h", "none"]),
  ctAt: event,
  ctReportAt: event,
  ctPositive: z.boolean().default(false),
  neurosurgeryAt: event,
  gcs: z.array(z.object({ at: instant, score: z.number().int().min(3).max(15) })).default([]),
});

export const pathwaySchema = z.discriminatedUnion("kind", [
  acsSchema,
  sepsisSchema,
  headInjurySchema,
]);

export const encounterSchema = z.object({
  id: z.string().min(1),
  /** Being treated before registration; no HN exists yet. */
  temporary: z.boolean().default(false),
  hn: z.string().nullable().default(null),
  name: z.string().nullable().default(null),
  sex: z.enum(["M", "F"]).nullable().default(null),
  age: z.number().int().nonnegative().nullable().default(null),
  complaint: z.string().default(""),
  esi: esiSchema.nullable().default(null),
  /** ESI before the latest re-triage, when it changed. */
  previousEsi: esiSchema.nullable().default(null),
  arrivedAt: instant,
  triagedAt: event,
  /** When triage was saved, as opposed to when it happened. */
  triageRecordedAt: event,
  doctorSeenAt: event,
  dispositionAt: event,
  disposition: z.enum(["admit", "observe", "discharge", "refer"]).nullable().default(null),
  destination: z.string().nullable().default(null),
  /**
   * When the patient physically left the ER. Moving to the observation unit
   * counts as leaving (project decision, Dec 2026); the order to move does not.
   */
  departedAt: event,
  orders: z.array(orderSchema).default([]),
  pathway: pathwaySchema.nullable().default(null),
});

export type Esi = z.infer<typeof esiSchema>;
export type Order = z.infer<typeof orderSchema>;
export type OrderType = Order["type"];
export type AcsPathway = z.infer<typeof acsSchema>;
export type SepsisPathway = z.infer<typeof sepsisSchema>;
export type HeadInjuryPathway = z.infer<typeof headInjurySchema>;
export type Pathway = z.infer<typeof pathwaySchema>;
export type PathwayKind = Pathway["kind"];
export type Encounter = z.infer<typeof encounterSchema>;
export type EncounterInput = z.input<typeof encounterSchema>;

/** The parts of an encounter the clinical rules read. */
export type ClinicalEncounter = Omit<Encounter, "name" | "hn">;

/** What the browser receives: identity is already masked on the server. */
export type BoardEncounter = ClinicalEncounter & {
  displayName: string;
  hnTail: string | null;
  /** Bed, plan and acknowledgements, recorded in this system. */
  ops: CaseOps;
  /**
   * iMed says this patient has left, but nobody in the ER has confirmed it. Until
   * then they keep their bed and their clocks run, so `departedAt` stays null.
   */
  reportedLeft: { at: string | null } | null;
};

/** An ESI 2 visit that missed the stay target, with the times that explain where it went. */
export type LateStay = Pick<
  BoardEncounter,
  "id" | "displayName" | "disposition" | "arrivedAt" | "doctorSeenAt" | "dispositionAt" | "departedAt"
>;

export interface Tally {
  met: number;
  total: number;
}

export type SlaKey =
  | "triage"
  | "doctor"
  | "ecg"
  | "lab"
  | "xray"
  | "ct"
  | "consult"
  | "boarding";

export interface Stats24h {
  esi2: Tally;
  /** ESI 2 visits in `esi2` that left the ER by moving to observation. */
  esi2ToObservation: number;
  sla: Record<SlaKey, Tally>;
  pathways: Record<PathwayKind, { steps: Record<string, Tally>; bundle: Tally }>;
}

export interface LiveSnapshot {
  /** Bumped when this shape changes, so TVs left running reload themselves. */
  version: number;
  generatedAt: string;
  source: {
    simulated: boolean;
    status: "ok" | "error";
    /** Time the source data was true. null = never connected. */
    observedAt: string | null;
  };
  /** Source rows that failed validation and therefore are NOT on the board. */
  rejected: number;
  encounters: BoardEncounter[];
  /**
   * Confirmed as gone by the charge nurse, latest first. On no bed and in no
   * count; sent only so that a mistake can be put right.
   */
  confirmedLeft: BoardEncounter[];
  /** ESI 2 misses behind the 24-hour percentage, latest arrival first. */
  esi2Late: LateStay[];
  stats: Stats24h;
}

export const SNAPSHOT_VERSION = 4;
