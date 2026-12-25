import { DOCTOR_TARGETS, TARGETS } from "@/config/er-live.config";
import type { ClinicalEncounter, Order, OrderType, SlaKey } from "@/types/er-live";
import { runClock, type Clock } from "./clock";
import type { Owner } from "./pathways";

export interface SlaClock {
  key: SlaKey;
  /** Unique within the patient, unlike `key`: there can be several lab orders. */
  id: string;
  action: string;
  owner: Owner;
  clock: Clock;
  /** Already tracked by the patient's guideline pathway; not repeated as a task. */
  coveredByPathway: boolean;
}

export const SLA_ROWS: readonly { key: SlaKey; label: string; targetLabel: string; local: boolean }[] = [
  { key: "triage", label: "คัดกรอง", targetLabel: `≤${TARGETS.triage.minutes}`, local: false },
  { key: "doctor", label: "พบแพทย์", targetLabel: "ตาม ESI", local: false },
  { key: "ecg", label: "EKG", targetLabel: `≤${TARGETS.acsEcg.minutes}`, local: false },
  { key: "lab", label: "Lab", targetLabel: `≤${TARGETS.lab.minutes}`, local: TARGETS.lab.origin === "local" },
  { key: "xray", label: "X-ray", targetLabel: `≤${TARGETS.xray.minutes}`, local: TARGETS.xray.origin === "local" },
  { key: "ct", label: "CT + ผลอ่าน", targetLabel: `≤${TARGETS.ct.minutes}`, local: TARGETS.ct.origin === "local" },
  { key: "consult", label: "Consult", targetLabel: `≤${TARGETS.consult.minutes}`, local: TARGETS.consult.origin === "local" },
  { key: "boarding", label: "รอเตียง admit", targetLabel: `≤${TARGETS.boarding.minutes}`, local: TARGETS.boarding.origin === "local" },
];

const ORDER_RULES: Record<OrderType, { minutes: number; owner: Owner; verb: string }> = {
  ecg: { minutes: TARGETS.acsEcg.minutes, owner: "พยาบาล", verb: "ทำ" },
  lab: { minutes: TARGETS.lab.minutes, owner: "Lab", verb: "ตามผล" },
  xray: { minutes: TARGETS.xray.minutes, owner: "รังสี", verb: "ตามผล" },
  ct: { minutes: TARGETS.ct.minutes, owner: "รังสี", verb: "ตามผล" },
  consult: { minutes: TARGETS.consult.minutes, owner: "ที่ปรึกษา", verb: "ตาม" },
};

const COVERED: Record<string, readonly OrderType[]> = {
  acs: ["ecg"],
  sepsis: [],
  head_injury: ["ct"],
};

function orderClock(order: Order, now: number): Omit<SlaClock, "coveredByPathway"> {
  const rule = ORDER_RULES[order.type];
  return {
    key: order.type,
    id: `order:${order.id}`,
    action: `${rule.verb} ${order.label}`,
    owner: rule.owner,
    clock: runClock(order.orderedAt, order.completedAt, rule.minutes, now),
  };
}

export function slaClocks(enc: ClinicalEncounter, now: number): SlaClock[] {
  const clocks: SlaClock[] = [
    {
      key: "triage",
      id: "triage",
      action: "คัดกรอง",
      owner: "พยาบาล",
      clock: runClock(enc.arrivedAt, enc.triagedAt, TARGETS.triage.minutes, now),
      coveredByPathway: false,
    },
  ];

  if (enc.triagedAt && enc.esi) {
    clocks.push({
      key: "doctor",
      id: "doctor",
      action: "แพทย์ตรวจ",
      owner: "แพทย์",
      clock: runClock(enc.triagedAt, enc.doctorSeenAt, DOCTOR_TARGETS[enc.esi].minutes, now),
      coveredByPathway: false,
    });
  }

  const covered = enc.pathway ? COVERED[enc.pathway.kind] : [];
  for (const order of enc.orders) {
    clocks.push({ ...orderClock(order, now), coveredByPathway: covered.includes(order.type) });
  }

  // An ACS patient's first ECG counts here even if it was never placed as an order.
  if (enc.pathway?.kind === "acs" && !enc.orders.some((o) => o.type === "ecg")) {
    clocks.push({
      key: "ecg",
      id: "ecg",
      action: "ทำ EKG",
      owner: "พยาบาล",
      clock: runClock(enc.arrivedAt, enc.pathway.ecgAt, TARGETS.acsEcg.minutes, now),
      coveredByPathway: true,
    });
  }

  if (enc.disposition === "admit" && enc.dispositionAt) {
    clocks.push({
      key: "boarding",
      id: "boarding",
      action: enc.destination ? `ย้ายขึ้น ${enc.destination}` : "ย้ายขึ้นหอผู้ป่วย",
      owner: "หอผู้ป่วย",
      clock: runClock(enc.dispositionAt, enc.departedAt, TARGETS.boarding.minutes, now),
      coveredByPathway: false,
    });
  }

  return clocks;
}
