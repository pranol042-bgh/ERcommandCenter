import { NEURO_OBS, TARGETS, type Target } from "@/config/er-live.config";
import type {
  AcsPathway,
  BoardEncounter,
  HeadInjuryPathway,
  PathwayKind,
  SepsisPathway,
} from "@/types/er-live";
import { MINUTE, runClock, type Clock } from "./clock";

/** The parts of an encounter the clinical rules read. */
export type ClinicalEncounter = Omit<BoardEncounter, "displayName" | "hnTail">;

export type Owner =
  | "พยาบาล"
  | "แพทย์"
  | "Lab"
  | "รังสี"
  | "Cath team"
  | "ศัลย์ประสาท"
  | "ที่ปรึกษา"
  | "หอผู้ป่วย";

export interface StepColumn {
  key: string;
  label: string;
  target: Target;
  /** Shown instead of "≤ n" when the target depends on the patient. */
  targetLabel?: string;
}

export interface StepResult {
  key: string;
  /** What the owner has to do, phrased for the action queue. */
  action: string;
  owner: Owner;
  /** null = this step does not apply to this patient. */
  clock: Clock | null;
  /** Done in time but not done correctly, e.g. culture drawn after antibiotics. */
  violation?: string;
  /** A repeating step: it is never "done", only up to date. */
  recurring?: boolean;
}

export const PATHWAY_COLUMNS: Record<PathwayKind, readonly StepColumn[]> = {
  acs: [
    { key: "ecg", label: "EKG", target: TARGETS.acsEcg },
    { key: "aspirin", label: "ASA", target: TARGETS.acsAspirin },
    { key: "troponin", label: "Trop", target: TARGETS.acsTroponin },
    { key: "troponin_repeat", label: "Trop ซ้ำ", target: TARGETS.acsTroponinRepeat },
    { key: "cath_call", label: "Cath", target: TARGETS.acsCathCall },
    { key: "reperfusion", label: "PCI", target: TARGETS.acsPpci },
  ],
  sepsis: [
    { key: "lactate", label: "Lactate", target: TARGETS.sepsisLactate },
    { key: "culture", label: "H/C", target: TARGETS.sepsisCulture },
    {
      key: "antibiotic",
      label: "ATB",
      target: TARGETS.sepsisAntibioticUrgent,
      targetLabel: `≤${TARGETS.sepsisAntibioticUrgent.minutes}/${TARGETS.sepsisAntibioticPossible.minutes}`,
    },
    { key: "fluid", label: "30 mL/kg", target: TARGETS.sepsisFluid },
    { key: "lactate_repeat", label: "Lactate ซ้ำ", target: TARGETS.sepsisLactateRepeat },
  ],
  head_injury: [
    { key: "first_gcs", label: "GCS แรก", target: TARGETS.headFirstGcs },
    { key: "ct", label: "CT", target: TARGETS.headCtUrgent, targetLabel: "≤60/8 ชม." },
    { key: "ct_report", label: "อ่านผล CT", target: TARGETS.headCtReport },
    {
      key: "neuro_obs",
      label: "GCS ซ้ำ",
      target: { minutes: NEURO_OBS.belowFifteenEvery, origin: "guideline", reference: "NICE NG232 (2023)" },
      targetLabel: "ทุก 30–120",
    },
    { key: "neurosurgery", label: "ศัลย์ประสาท", target: TARGETS.headNeurosurgery },
  ],
};

function acsSteps(enc: ClinicalEncounter, p: AcsPathway, now: number): StepResult[] {
  const stemi = p.variant === "stemi";
  const reperfusionTarget = {
    ppci: TARGETS.acsPpci,
    transfer_pci: TARGETS.acsTransferPci,
    fibrinolysis: TARGETS.acsFibrinolysis,
  }[p.reperfusion];
  const reperfusionAction = {
    ppci: "ส่ง Primary PCI",
    transfer_pci: "ส่งต่อทำ PCI",
    fibrinolysis: "ให้ยาละลายลิ่มเลือด",
  }[p.reperfusion];

  return [
    {
      key: "ecg",
      action: "ทำและอ่าน EKG",
      owner: "พยาบาล",
      clock: runClock(enc.arrivedAt, p.ecgAt, TARGETS.acsEcg.minutes, now),
    },
    {
      key: "aspirin",
      action: "ให้ ASA",
      owner: "พยาบาล",
      clock:
        p.aspirinContraindicated && !p.aspirinAt
          ? null
          : runClock(enc.arrivedAt, p.aspirinAt, TARGETS.acsAspirin.minutes, now),
    },
    {
      // STEMI is treated on the ECG; waiting for troponin must never look like a task.
      key: "troponin",
      action: "ตามผล Troponin",
      owner: "Lab",
      clock: stemi ? null : runClock(enc.arrivedAt, p.troponinAt, TARGETS.acsTroponin.minutes, now),
    },
    {
      key: "troponin_repeat",
      action: "เจาะ Troponin ซ้ำ",
      owner: "พยาบาล",
      clock:
        stemi || !p.troponinSampledAt || !p.troponinRepeatNeeded
          ? null
          : runClock(p.troponinSampledAt, p.troponinRepeatAt, TARGETS.acsTroponinRepeat.minutes, now),
    },
    {
      key: "cath_call",
      action: "เรียกทีม Cath lab",
      owner: "แพทย์",
      clock:
        stemi && p.reperfusion === "ppci"
          ? runClock(enc.arrivedAt, p.cathCalledAt, TARGETS.acsCathCall.minutes, now)
          : null,
    },
    {
      key: "reperfusion",
      action: reperfusionAction,
      owner: p.reperfusion === "ppci" ? "Cath team" : "แพทย์",
      clock: stemi ? runClock(enc.arrivedAt, p.reperfusedAt, reperfusionTarget.minutes, now) : null,
    },
  ];
}

function sepsisSteps(p: SepsisPathway, now: number): StepResult[] {
  const start = p.recognizedAt;
  const antibioticTarget =
    p.likelihood === "possible" ? TARGETS.sepsisAntibioticPossible : TARGETS.sepsisAntibioticUrgent;
  const needsFluid =
    !p.fluidDeferred && (p.likelihood === "shock" || p.hypotension || (p.lactateValue ?? 0) >= 4);
  const cultureAfterAntibiotic =
    p.antibioticAt !== null &&
    (p.cultureAt === null || Date.parse(p.cultureAt) > Date.parse(p.antibioticAt));

  return [
    {
      key: "lactate",
      action: "เจาะ Lactate",
      owner: "พยาบาล",
      clock: runClock(start, p.lactateAt, TARGETS.sepsisLactate.minutes, now),
    },
    {
      key: "culture",
      action: cultureAfterAntibiotic ? "เจาะ H/C (ให้ ATB ไปแล้ว)" : "เจาะ H/C ก่อนให้ ATB",
      owner: "พยาบาล",
      clock: runClock(start, p.cultureAt, TARGETS.sepsisCulture.minutes, now),
      violation: cultureAfterAntibiotic ? "หลัง ATB" : undefined,
    },
    {
      key: "antibiotic",
      action: "ให้ ATB",
      owner: "พยาบาล",
      clock: runClock(start, p.antibioticAt, antibioticTarget.minutes, now),
    },
    {
      key: "fluid",
      action: "ให้สารน้ำครบ 30 mL/kg",
      owner: "พยาบาล",
      clock:
        needsFluid || p.fluidAt ? runClock(start, p.fluidAt, TARGETS.sepsisFluid.minutes, now) : null,
    },
    {
      key: "lactate_repeat",
      action: "เจาะ Lactate ซ้ำ",
      owner: "พยาบาล",
      clock:
        p.lactateAt && (p.lactateValue ?? 0) > 2
          ? runClock(p.lactateAt, p.lactateRepeatAt, TARGETS.sepsisLactateRepeat.minutes, now)
          : null,
    },
  ];
}

type GcsReading = { at: number; score: number };

/** Minutes allowed until the reading after `readings[index]`. */
export function neuroObsInterval(readings: readonly GcsReading[], index: number): number {
  if (readings[index].score < 15) return NEURO_OBS.belowFifteenEvery;
  // Start of the current unbroken run of GCS 15. A drop below 15 restarts the schedule.
  let first = index;
  while (first > 0 && readings[first - 1].score === 15) first -= 1;
  const atFifteenFor = (readings[index].at - readings[first].at) / MINUTE;
  const band = NEURO_OBS.atFifteen.find((b) => atFifteenFor < b.untilMinutes);
  return band?.every ?? NEURO_OBS.belowFifteenEvery;
}

function neuroObsStep(p: HeadInjuryPathway, now: number): StepResult {
  const base = { key: "neuro_obs", action: "ประเมิน GCS ซ้ำ", owner: "พยาบาล" } as const;
  const readings = p.gcs
    .map((g) => ({ at: Date.parse(g.at), score: g.score }))
    .sort((a, b) => a.at - b.at);
  if (readings.length === 0) return { ...base, clock: null };

  const missed = readings.some((reading, i) => {
    const next = readings[i + 1];
    if (!next) return false;
    const allowed = neuroObsInterval(readings, i) + NEURO_OBS.graceMinutes;
    return (next.at - reading.at) / MINUTE > allowed;
  });
  const last = readings.length - 1;
  return {
    ...base,
    clock: runClock(readings[last].at, null, neuroObsInterval(readings, last), now),
    violation: missed ? "ขาดรอบ" : undefined,
    recurring: true,
  };
}

function headInjurySteps(enc: ClinicalEncounter, p: HeadInjuryPathway, now: number): StepResult[] {
  const firstGcs = p.gcs.length
    ? p.gcs.reduce((a, b) => (Date.parse(a.at) <= Date.parse(b.at) ? a : b)).at
    : null;

  let ct: Clock | null = null;
  const riskAt = p.riskIdentifiedAt ?? enc.triagedAt ?? enc.arrivedAt;
  if (p.ctUrgency === "within_1h") {
    ct = runClock(riskAt, p.ctAt, TARGETS.headCtUrgent.minutes, now);
  } else if (p.ctUrgency === "within_8h") {
    // 8 hours runs from the injury. Unknown injury time, or arrival after that
    // window, falls back to 1 hour from the risk factor being identified.
    const eightHours = TARGETS.headCtRoutine.minutes;
    const inWindow =
      p.injuredAt !== null &&
      Date.parse(enc.arrivedAt) - Date.parse(p.injuredAt) <= eightHours * MINUTE;
    ct = inWindow
      ? runClock(p.injuredAt as string, p.ctAt, eightHours, now)
      : runClock(riskAt, p.ctAt, TARGETS.headCtUrgent.minutes, now);
  }

  return [
    {
      key: "first_gcs",
      action: "ประเมิน GCS ครั้งแรก",
      owner: "พยาบาล",
      clock: runClock(enc.arrivedAt, firstGcs, TARGETS.headFirstGcs.minutes, now),
    },
    { key: "ct", action: "ส่ง CT brain", owner: "รังสี", clock: ct },
    {
      key: "ct_report",
      action: "ตามผลอ่าน CT",
      owner: "รังสี",
      clock: p.ctAt ? runClock(p.ctAt, p.ctReportAt, TARGETS.headCtReport.minutes, now) : null,
    },
    neuroObsStep(p, now),
    {
      key: "neurosurgery",
      action: "ปรึกษาศัลย์ประสาท",
      owner: "แพทย์",
      clock:
        p.ctPositive && p.ctReportAt
          ? runClock(p.ctReportAt, p.neurosurgeryAt, TARGETS.headNeurosurgery.minutes, now)
          : null,
    },
  ];
}

/** Latest GCS against the best one so far, when it is lower. */
export function gcsDrop(enc: ClinicalEncounter): { from: number; to: number } | null {
  if (enc.pathway?.kind !== "head_injury" || enc.pathway.gcs.length === 0) return null;
  const { gcs } = enc.pathway;
  const latest = gcs.reduce((a, b) => (Date.parse(b.at) >= Date.parse(a.at) ? b : a)).score;
  const best = Math.max(...gcs.map((g) => g.score));
  return latest < best ? { from: best, to: latest } : null;
}

export function evaluatePathway(enc: ClinicalEncounter, now: number): StepResult[] {
  switch (enc.pathway?.kind) {
    case "acs":
      return acsSteps(enc, enc.pathway, now);
    case "sepsis":
      return sepsisSteps(enc.pathway, now);
    case "head_injury":
      return headInjurySteps(enc, enc.pathway, now);
    default:
      return [];
  }
}
