// Made-up patients for demos and design review. Every name, HN and time here is
// invented. The script is a 30-minute loop: events appear as the clock reaches
// them, so the board behaves as it would against a live feed.

import type { EncounterInput, Esi, OrderType } from "@/types/er-live";
import type { Placement } from "@/types/er-ops";
import type { LiveFeed, LiveSource } from "./types";

const MINUTE = 60_000;
const LOOP_MINUTES = 30;

/** Minutes relative to the start of the loop. Negative = already happened. */
type At = number;

interface ScriptedOrder {
  type: OrderType;
  label: string;
  ordered: At;
  done?: At;
}

interface Scripted {
  id: string;
  hn?: string;
  name?: string;
  sex?: "M" | "F";
  age?: number;
  complaint: string;
  temporary?: boolean;
  arrived: At;
  triaged?: At;
  /** Defaults to the triage time itself. */
  triageSaved?: At;
  esi: Esi;
  retriage?: { at: At; esi: Esi };
  /** `bed` null = seated. Left out for ESI 4, and where the charge nurse is to be asked. */
  place?: { at: At; bed: string | null };
  doctor?: At;
  orders?: ScriptedOrder[];
  disposition?: { at: At; kind: "admit" | "observe" | "discharge" | "refer"; to?: string };
  departed?: At;
  /** Nobody has confirmed that they left, so they keep their bed. Otherwise the script does it. */
  unconfirmed?: true;
  pathway?: ScriptedPathway;
}

type ScriptedPathway =
  | {
      kind: "acs";
      variant: "stemi" | "nste";
      ecg?: At;
      aspirin?: At;
      sampled?: At;
      troponin?: At;
      repeat?: At;
      cath?: At;
      reperfused?: At;
    }
  | {
      kind: "sepsis";
      from: At;
      likelihood: "shock" | "probable" | "possible";
      hypotension?: boolean;
      lactate?: At;
      lactateValue?: number;
      lactateRepeat?: At;
      culture?: At;
      antibiotic?: At;
      fluid?: At;
    }
  | {
      kind: "head_injury";
      from: At;
      injured: At;
      risk?: At;
      ctUrgency: "within_1h" | "within_8h" | "none";
      ct?: At;
      report?: At;
      positive?: boolean;
      neurosurgery?: At;
      gcs: [At, number][];
    };

const ACTIVE: Scripted[] = [
  {
    id: "SIM-01", hn: "650012841", name: "นายสมชาย ใจดี", sex: "M", age: 58,
    complaint: "เจ็บหน้าอกร้าวแขนซ้าย", arrived: -41, triaged: -39, esi: 1,
    place: { at: -39, bed: "CPR" }, doctor: -38,
    pathway: { kind: "acs", variant: "stemi", ecg: -35, aspirin: -30, cath: -24, reperfused: 34 },
    disposition: { at: -20, kind: "admit", to: "Cath lab" }, departed: 12,
  },
  {
    id: "SIM-02", hn: "640099317", name: "นางบุญมี ศรีสุข", sex: "F", age: 71,
    complaint: "ไข้หนาวสั่น ซึม BP ต่ำ", arrived: -56, triaged: -54, esi: 2,
    place: { at: -53, bed: "1" }, doctor: -52,
    pathway: {
      kind: "sepsis", from: -50, likelihood: "shock", hypotension: true,
      lactate: -31, lactateValue: 5.2, culture: -28, antibiotic: 6, fluid: 40,
    },
    orders: [{ type: "xray", label: "CXR", ordered: -45, done: -22 }],
  },
  {
    // A second ESI 1 while the only CPR room is taken.
    id: "SIM-03", hn: "660034472", name: "นายวิชัย ทองแท้", sex: "M", age: 34,
    complaint: "รถชน ซึม ปลุกตื่น", arrived: -48, triaged: -46, esi: 1,
    place: { at: -46, bed: "2" }, doctor: -46,
    pathway: {
      kind: "head_injury", from: -46, injured: -95, risk: -46, ctUrgency: "within_1h",
      ct: -20, report: -6, positive: true, neurosurgery: 18,
      gcs: [[-46, 9], [-18, 9], [11, 8]],
    },
    orders: [{ type: "ct", label: "CT brain", ordered: -44, done: -6 }],
  },
  {
    // No HN yet: treatment started before registration.
    id: "TEMP-1", temporary: true, sex: "M", complaint: "MC ล้ม แผลที่ศีรษะ สับสน",
    arrived: -7, triaged: -6, esi: 2, place: { at: -7, bed: "OR minor" }, doctor: -6,
    pathway: {
      kind: "head_injury", from: -6, injured: -40, risk: -6, ctUrgency: "within_1h",
      ct: 14, report: 28, gcs: [[-6, 13], [22, 14]],
    },
    orders: [{ type: "ct", label: "CT brain", ordered: -4, done: 28 }],
  },
  {
    id: "SIM-04", hn: "580071203", name: "นายประเสริฐ แก้วมณี", sex: "M", age: 66,
    complaint: "COPD หายใจล้มเหลว ใส่ท่อ", arrived: -158, triaged: -157, esi: 1,
    place: { at: -157, bed: "3" }, doctor: -156,
    orders: [
      { type: "lab", label: "ABG", ordered: -150, done: -128 },
      { type: "xray", label: "CXR", ordered: -148, done: -120 },
    ],
    disposition: { at: -74, kind: "admit", to: "ICU" }, departed: 21,
  },
  {
    id: "SIM-05", hn: "610045518", name: "นางสาวอรทัย พูนผล", sex: "F", age: 62,
    complaint: "แน่นหน้าอก เหงื่อแตก", arrived: -101, triaged: -98, esi: 2,
    place: { at: -96, bed: "4" }, doctor: -92,
    pathway: { kind: "acs", variant: "nste", ecg: -93, aspirin: -84, sampled: -82, troponin: -48, repeat: 16 },
    orders: [
      { type: "lab", label: "Troponin", ordered: -83, done: -48 },
      { type: "consult", label: "Cardio", ordered: -20, done: 8 },
      { type: "lab", label: "Troponin ซ้ำ", ordered: 15, done: 50 },
    ],
  },
  {
    // Chest pain with the ECG already past 10 minutes.
    id: "SIM-06", hn: "670002196", name: "นายธนากร วงศ์ไทย", sex: "M", age: 49,
    complaint: "จุกแน่นลิ้นปี่ 1 ชม.", arrived: -13, triaged: -10, esi: 2,
    place: { at: -8, bed: "5" }, doctor: -4,
    pathway: { kind: "acs", variant: "nste", ecg: 4, aspirin: 7, sampled: 5, troponin: 29 },
    orders: [{ type: "lab", label: "Troponin", ordered: 4, done: 29 }],
  },
  {
    id: "SIM-07", hn: "590018834", name: "นายสุเทพ มั่นคง", sex: "M", age: 77,
    complaint: "ปัสสาวะขุ่น ไข้สูง สับสน", arrived: -141, triaged: -138, esi: 2,
    place: { at: -136, bed: "6" }, doctor: -131,
    pathway: {
      kind: "sepsis", from: -131, likelihood: "probable",
      lactate: -112, lactateValue: 2.6, lactateRepeat: -14, culture: -52, antibiotic: -58,
    },
    disposition: { at: -38, kind: "admit", to: "Med ชาย" }, departed: 17, unconfirmed: true,
  },
  {
    id: "SIM-08", hn: "630077120", name: "นางลำไย ดวงจันทร์", sex: "F", age: 54,
    complaint: "ไข้ ไอ หอบเล็กน้อย", arrived: -74, triaged: -71, esi: 3,
    place: { at: -66, bed: "9" }, doctor: -52,
    pathway: { kind: "sepsis", from: -52, likelihood: "possible", lactate: -20, lactateValue: 1.6, culture: -18 },
    orders: [
      { type: "lab", label: "CBC, BUN/Cr", ordered: -50, done: 3 },
      { type: "xray", label: "CXR", ordered: -50, done: -12 },
    ],
  },
  {
    // Re-triaged upward: started as ESI 3, deteriorated in the queue.
    id: "SIM-09", hn: "550023679", name: "นายบุญเลิศ สายทอง", sex: "M", age: 74,
    complaint: "ล้มศีรษะกระแทก กิน warfarin", arrived: -92, triaged: -88, esi: 3,
    retriage: { at: -66, esi: 2 }, place: { at: -64, bed: "7" }, doctor: -62,
    pathway: {
      kind: "head_injury", from: -88, injured: -150, risk: -66, ctUrgency: "within_1h",
      ct: 7, report: 26, gcs: [[-88, 15], [-66, 14], [-34, 14], [2, 14], [29, 14]],
    },
    orders: [{ type: "ct", label: "CT brain", ordered: -61, done: 26 }],
  },
  {
    id: "SIM-10", hn: "680001145", name: "นางสาวกมลชนก รัตนา", sex: "F", age: 27,
    complaint: "ปวดท้องน้อยขวา", arrived: -112, triaged: -109, esi: 3,
    place: { at: -100, bed: "เสริม 1" }, doctor: -86,
    orders: [
      { type: "lab", label: "CBC, UA, UPT", ordered: -72, done: 9 },
      { type: "consult", label: "ศัลย์", ordered: 10, done: 27 },
    ],
  },
  {
    // Triage charted 18 minutes after it happened.
    id: "SIM-11", hn: "620058893", name: "เด็กชายภูริ แสงดี", sex: "M", age: 9,
    complaint: "หอบหืดกำเริบ", arrived: -46, triaged: -44, triageSaved: -26, esi: 2,
    place: { at: -43, bed: null }, doctor: -40,
  },
  {
    id: "SIM-12", hn: "690003307", name: "นางสาวพิมพ์ใจ อินทร์แก้ว", sex: "F", age: 41,
    complaint: "ตกบันได ศีรษะแตก", arrived: -84, triaged: -81, esi: 3,
    place: { at: -70, bed: null }, doctor: -63,
    pathway: {
      kind: "head_injury", from: -81, injured: -130, risk: -63, ctUrgency: "within_8h",
      ct: 19, gcs: [[-80, 15], [-51, 15], [-22, 15], [6, 15]],
    },
    orders: [{ type: "ct", label: "CT brain", ordered: -58, done: 44 }],
  },
  {
    id: "SIM-13", hn: "570066041", name: "นายอนุชา เพชรรัตน์", sex: "M", age: 45,
    complaint: "ชักครั้งแรก หยุดแล้ว", arrived: -86, triaged: -84, esi: 2,
    place: { at: -82, bed: "8" }, doctor: -77,
    orders: [
      { type: "lab", label: "Electrolyte", ordered: -70, done: -28 },
      { type: "ct", label: "CT brain", ordered: -66, done: 13 },
    ],
    disposition: { at: 16, kind: "observe" }, departed: 26,
  },
  {
    id: "SIM-14", hn: "680034415", name: "นายก้องภพ ชูใจ", sex: "M", age: 22,
    complaint: "ข้อเท้าพลิก บวม", arrived: -96, triaged: -92, esi: 4,
    doctor: -58,
    orders: [{ type: "xray", label: "X-ray ข้อเท้า", ordered: -52, done: 5 }],
  },
  {
    id: "SIM-15", hn: "690011728", name: "เด็กหญิงณิชา บุญรอด", sex: "F", age: 4,
    complaint: "ไข้ 2 วัน กินได้", arrived: -58, triaged: -55, esi: 4,
    doctor: -21,
  },
  {
    id: "SIM-16", hn: "600029954", name: "นายมานพ คงทน", sex: "M", age: 38,
    complaint: "มีดบาดมือ เย็บแล้ว", arrived: -88, triaged: -85, esi: 4,
    doctor: -52,
    // Sent to the cashier, and iMed closes the visit only after they have paid.
    disposition: { at: -9, kind: "discharge" }, departed: 24,
  },
  {
    id: "SIM-17", hn: "670045583", name: "นางวันดี เจริญสุข", sex: "F", age: 67,
    complaint: "ไข้สูง หนาวสั่น", arrived: -5, triaged: 3, esi: 2,
    doctor: 11,
    pathway: {
      kind: "sepsis", from: 12, likelihood: "probable", lactate: 25, lactateValue: 3.1, culture: 27,
    },
  },
  {
    id: "SIM-18", hn: "690020066", name: "นายเอกชัย พรหมมา", sex: "M", age: 31,
    complaint: "เจ็บคอ มีไข้", arrived: -2, triaged: 1, esi: 4,
  },
  {
    id: "SIM-19", hn: "640088902", name: "นางสาวศิริพร มีสุข", sex: "F", age: 29,
    complaint: "ผื่นลมพิษ ไม่หอบ", arrived: -38, triaged: -35, esi: 4,
    doctor: 14,
  },
  {
    id: "SIM-20", hn: "560010237", name: "นายสำราญ ยิ่งยง", sex: "M", age: 60,
    complaint: "เวียนศีรษะ อาเจียน", arrived: -31, triaged: -27, esi: 3,
    doctor: 9,
  },
  {
    id: "SIM-21", hn: "610092264", name: "นายชาญชัย บัวงาม", sex: "M", age: 52,
    complaint: "แน่นหน้าอก เหงื่อแตก", arrived: 14, triaged: 17, esi: 1,
    doctor: 19,
    pathway: { kind: "acs", variant: "stemi", ecg: 21, aspirin: 24, cath: 29 },
  },
  {
    id: "SIM-22", hn: "680057710", name: "นางเพ็ญศรี วารี", sex: "F", age: 48,
    complaint: "ปวดท้อง อาเจียน", arrived: 20, triaged: 23, esi: 3,
  },
];

function timeline(start: number, elapsed: number) {
  const iso = (at: At) => new Date(start + at * MINUTE).toISOString();
  return {
    /** For moments that must exist. */
    iso,
    has: (at: At | undefined): at is At => at !== undefined && at <= elapsed,
    /** null while the event is still in the future. */
    seen: (at: At | undefined) => (at !== undefined && at <= elapsed ? iso(at) : null),
  };
}

type Timeline = ReturnType<typeof timeline>;

function scriptedPathway(s: Scripted, t: Timeline): EncounterInput["pathway"] {
  const p = s.pathway;
  if (!p) return null;
  switch (p.kind) {
    case "acs":
      if (!t.has(s.triaged)) return null;
      return {
        kind: "acs",
        variant: t.has(p.ecg) ? p.variant : null,
        ecgAt: t.seen(p.ecg),
        aspirinAt: t.seen(p.aspirin),
        troponinSampledAt: t.seen(p.sampled),
        troponinAt: t.seen(p.troponin),
        troponinRepeatAt: t.seen(p.repeat),
        cathCalledAt: t.seen(p.cath),
        reperfusedAt: t.seen(p.reperfused),
      };
    case "sepsis":
      if (!t.has(p.from)) return null;
      return {
        kind: "sepsis",
        recognizedAt: t.iso(p.from),
        likelihood: p.likelihood,
        hypotension: p.hypotension,
        lactateAt: t.seen(p.lactate),
        lactateValue: t.has(p.lactate) ? (p.lactateValue ?? null) : null,
        lactateRepeatAt: t.seen(p.lactateRepeat),
        cultureAt: t.seen(p.culture),
        antibioticAt: t.seen(p.antibiotic),
        fluidAt: t.seen(p.fluid),
      };
    case "head_injury":
      if (!t.has(p.from)) return null;
      return {
        kind: "head_injury",
        injuredAt: t.iso(p.injured),
        riskIdentifiedAt: t.seen(p.risk),
        ctUrgency: p.ctUrgency,
        ctAt: t.seen(p.ct),
        ctReportAt: t.seen(p.report),
        ctPositive: t.has(p.report) ? p.positive : false,
        neurosurgeryAt: t.seen(p.neurosurgery),
        gcs: p.gcs.filter(([at]) => t.has(at)).map(([at, score]) => ({ at: t.iso(at), score })),
      };
  }
}

function toEncounter(s: Scripted, t: Timeline, idSuffix = ""): EncounterInput {
  const triaged = t.has(s.triaged);
  const retriaged = s.retriage && t.has(s.retriage.at) ? s.retriage : null;
  const disposed = s.disposition && t.has(s.disposition.at) ? s.disposition : null;
  return {
    id: s.id + idSuffix,
    temporary: s.temporary,
    hn: s.hn ?? null,
    name: s.name ?? null,
    sex: s.sex ?? null,
    age: s.age ?? null,
    complaint: s.complaint,
    esi: triaged ? (retriaged?.esi ?? s.esi) : null,
    previousEsi: retriaged ? s.esi : null,
    arrivedAt: t.iso(s.arrived),
    triagedAt: t.seen(s.triaged),
    triageRecordedAt: t.seen(s.triageSaved ?? s.triaged),
    doctorSeenAt: t.seen(s.doctor),
    dispositionAt: t.seen(s.disposition?.at),
    disposition: disposed?.kind ?? null,
    destination: disposed?.to ?? null,
    departedAt: t.seen(s.departed),
    orders: (s.orders ?? [])
      .filter((o) => t.has(o.ordered))
      .map((o, i) => ({
        id: `${s.id}-${i}`,
        type: o.type,
        label: o.label,
        orderedAt: t.iso(o.ordered),
        completedAt: t.seen(o.done),
      })),
    pathway: scriptedPathway(s, t),
  };
}

/** Small seeded generator, so the 24-hour history is the same on every load. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const CLOSED_MIX: { esi: Esi; pathway?: "stemi" | "nste" | "sepsis" | "head_injury"; count: number }[] = [
  { esi: 1, pathway: "stemi", count: 2 },
  { esi: 1, pathway: "sepsis", count: 2 },
  { esi: 2, pathway: "nste", count: 4 },
  { esi: 2, pathway: "sepsis", count: 4 },
  { esi: 2, pathway: "head_injury", count: 3 },
  { esi: 2, count: 5 },
  { esi: 3, pathway: "head_injury", count: 4 },
  { esi: 3, count: 18 },
  { esi: 4, count: 11 },
  { esi: 5, count: 6 },
];

function closedHistory(loopStart: number): EncounterInput[] {
  const random = seeded(20261224);
  /** Usually around `typical`, sometimes well over. */
  const took = (typical: number, slipChance = 0.18) =>
    Math.round(typical * (0.55 + random() * 0.4) * (random() < slipChance ? 2.1 : 1));

  const history: EncounterInput[] = [];
  for (const { esi, pathway, count } of CLOSED_MIX) {
    for (let i = 0; i < count; i += 1) {
      const doctor = took({ 1: 1, 2: 9, 3: 28, 4: 55, 5: 100 }[esi]);
      const stay = Math.max(doctor + 15, took({ 1: 150, 2: 118, 3: 130, 4: 90, 5: 125 }[esi], 0.22));
      // Everyone here left before the loop started and within the last day.
      const departed = -(5 + Math.floor(random() * (23 * 60 - 260)));
      const arrived = departed - stay;
      const triaged = arrived + took(4);
      const seen = triaged + doctor;
      const admitted = esi <= 2 || random() < 0.2;
      const observed = esi === 2 && (!pathway || pathway === "head_injury") && i % 2 === 1;
      const orders: ScriptedOrder[] = [];
      if (esi <= 3) orders.push({ type: "lab", label: "Lab", ordered: seen + 4, done: seen + 4 + took(58) });
      if (random() < 0.5) orders.push({ type: "xray", label: "X-ray", ordered: seen + 5, done: seen + 5 + took(42) });
      if (admitted) orders.push({ type: "consult", label: "Consult", ordered: seen + 30, done: seen + 30 + took(28) });
      if (pathway === "head_injury") {
        orders.push({ type: "ct", label: "CT brain", ordered: seen + 3, done: seen + 3 + took(84) });
      }

      const scripted: Scripted = {
        id: `SIM-C${history.length}`,
        complaint: "",
        arrived,
        triaged,
        esi,
        doctor: seen,
        orders,
        disposition: {
          at: Math.max(seen + 5, departed - took(admitted ? 58 : 15)),
          kind: observed ? "observe" : admitted ? "admit" : "discharge",
        },
        departed,
        pathway: closedPathway(pathway, arrived, triaged, departed, took),
      };
      history.push(toEncounter(scripted, timeline(loopStart, 0)));
    }
  }
  return history;
}

function closedPathway(
  kind: (typeof CLOSED_MIX)[number]["pathway"],
  arrived: At,
  triaged: At,
  departed: At,
  took: (typical: number, slipChance?: number) => number
): ScriptedPathway | undefined {
  switch (kind) {
    case "stemi":
      return {
        kind: "acs", variant: "stemi", ecg: arrived + took(9), aspirin: arrived + took(26),
        cath: arrived + took(19), reperfused: arrived + took(86),
      };
    case "nste": {
      const sampled = arrived + took(18);
      return {
        kind: "acs", variant: "nste", ecg: arrived + took(9), aspirin: arrived + took(26),
        sampled, troponin: sampled + took(42), repeat: sampled + took(112),
      };
    }
    case "sepsis": {
      const from = triaged + 4;
      const antibiotic = from + took(56, 0.25);
      return {
        kind: "sepsis", from, likelihood: "probable", lactate: from + took(40), lactateValue: 2.8,
        lactateRepeat: from + took(118), culture: antibiotic - 6 + took(4, 0.1), antibiotic,
      };
    }
    case "head_injury": {
      const ct = triaged + took(54, 0.25);
      const gcs: [At, number][] = [];
      for (let at = arrived + took(8); at < departed; at += took(33, 0.05)) gcs.push([at, 14]);
      return {
        kind: "head_injury", from: triaged, injured: arrived - 45, risk: triaged,
        ctUrgency: "within_1h", ct, report: ct + took(52), gcs,
      };
    }
    default:
      return undefined;
  }
}

export function simulatedFeed(now: Date): LiveFeed {
  const loop = Math.floor(now.getTime() / (LOOP_MINUTES * MINUTE));
  const loopStart = loop * LOOP_MINUTES * MINUTE;
  const elapsed = (now.getTime() - loopStart) / MINUTE;
  const t = timeline(loopStart, elapsed);
  // New visit ids every loop, so what was recorded on the last one does not carry
  // over. The slash is deliberate: real visit numbers may contain one.
  const suffix = `/${loop}`;
  const present = ACTIVE.filter((s) => t.has(s.arrived));
  const left = (s: Scripted) => t.has(s.departed);
  const inEr = present.filter((s) => !left(s));
  return {
    observedAt: now.toISOString(),
    active: inEr.map((s) => toEncounter(s, t, suffix)),
    closed: [
      ...closedHistory(loopStart),
      ...present.filter(left).map((s) => toEncounter(s, t, suffix)),
    ],
    demoPlacements: Object.fromEntries(
      present.flatMap((s): [string, Placement][] => {
        const { id, place } = s;
        if (!place || !t.has(place.at) || (left(s) && !s.unconfirmed)) return [];
        const placement: Placement = place.bed ? { kind: "bed", bed: place.bed } : { kind: "waiting" };
        return [[id + suffix, placement]];
      })
    ),
  };
}

export const simulatedSource: LiveSource = {
  simulated: true,
  async fetch(now) {
    return simulatedFeed(now);
  },
};
