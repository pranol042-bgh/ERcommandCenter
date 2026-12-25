import { ESI2_GOAL_PCT, PATHWAY_LABELS, TARGETS, type Target } from "@/config/er-live.config";
import { slaKeyOf, type ViewKey } from "@/lib/incharge/views";
import type { Board } from "@/lib/live/board";
import { clockTime } from "@/lib/live/format";
import { PATHWAY_COLUMNS } from "@/lib/live/pathways";
import { SLA_ROWS } from "@/lib/live/sla";
import { percent } from "@/lib/live/stats";
import type { LateStay, LiveSnapshot, PathwayKind, Stats24h, Tally } from "@/types/er-live";
import { Section } from "./Box";

const TITLES: Partial<Record<ViewKey, string>> = {
  late: "เกินเวลา หรือ GCS ลด",
  near: "ใกล้ครบเวลา",
  unplaced: "ยังไม่ระบุเตียง",
  leaving: "รอยืนยันออกจาก ER",
  unbedded: "ไม่ได้อยู่บนเตียง",
  all: "ผู้ป่วยใน ER",
  opd: "ตรวจที่ OPD หน้า ER",
  long_stay: "อยู่เกิน 4 ชม.",
  kpi: "KPI และ SLA",
  esi2: `ESI 2 ภายใน ${TARGETS.esi2Stay.minutes} นาที`,
};

export function viewTitle(view: ViewKey): string {
  const slaKey = slaKeyOf(view);
  if (slaKey) return `SLA ${SLA_ROWS.find((row) => row.key === slaKey)?.label}`;
  return TITLES[view] ?? PATHWAY_LABELS[view as PathwayKind].title;
}

const share = (tally: Tally) => {
  const pct = percent(tally);
  return pct === null ? "ยังไม่มีราย" : `${pct}% (${tally.met}/${tally.total})`;
};

/** The figures behind the number that was pressed. Nothing for a plain patient list. */
export function ViewFacts({ view, board, stats }: { view: ViewKey; board: Board; stats: Stats24h }) {
  const slaKey = slaKeyOf(view);
  if (slaKey) {
    const row = SLA_ROWS.find(({ key }) => key === slaKey);
    const live = board.sla[slaKey];
    return (
      <Facts
        items={[
          ["เป้า (นาที)", `${row?.targetLabel}${row?.local ? "*" : ""}`],
          ["เกินเวลา", live.overdue],
          ["นานสุด (นาที)", live.longestMinutes === null ? "–" : Math.floor(live.longestMinutes)],
          ["ทัน 24 ชม.", share(stats.sla[slaKey])],
        ]}
      />
    );
  }
  if (view === "esi2") {
    return (
      <Facts
        items={[
          ["ทัน 24 ชม.", share(stats.esi2)],
          ["เป้า", `≥${ESI2_GOAL_PCT}%`],
          ["ย้ายไป Obs", stats.esi2ToObservation],
        ]}
      />
    );
  }
  if (view === "acs" || view === "sepsis" || view === "head_injury") {
    return <Facts items={[["ครบทุกข้อในรายเดียวกัน 24 ชม.", share(stats.pathways[view].bundle)]]} />;
  }
  return null;
}

type TableView = PathwayKind | "esi2";
export const hasTables = (view: ViewKey): view is TableView =>
  view === "esi2" || view === "acs" || view === "sepsis" || view === "head_injury";

/** The last 24 hours, below the patients: worth reading, but nothing to act on now. */
export function ViewTables({ view, snapshot, now }: { view: TableView; snapshot: LiveSnapshot; now: number }) {
  if (view === "esi2") return <LateStays rows={snapshot.esi2Late} now={now} />;
  const steps = snapshot.stats.pathways[view].steps;
  return (
    <Section title="แต่ละขั้นตอน 24 ชม." note="* รอโรงพยาบาลยืนยัน">
      <table className="w-full text-left text-[0.9375rem]">
        <tbody>
          {PATHWAY_COLUMNS[view].map((column) => (
            <tr key={column.key} className="border-t border-live-line first:border-t-0">
              <th className="py-1 pr-2 font-semibold">
                {column.label}
                <span className="block text-[0.8125rem] font-normal text-live-soft">{sourceOf(column.target)}</span>
              </th>
              <td className="pr-2 whitespace-nowrap text-live-soft">{column.targetLabel ?? `≤${column.target.minutes}`} น.</td>
              <td className="text-right font-semibold whitespace-nowrap tabular-nums">
                {share(steps[column.key] ?? { met: 0, total: 0 })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

const sourceOf = ({ origin, reference }: Target) => (origin === "local" ? `* ${reference}` : reference);

function Facts({ items }: { items: [label: string, value: string | number][] }) {
  return (
    <dl className="flex justify-between gap-3 rounded-lg bg-live-page px-3 py-1.5">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-[0.8125rem] whitespace-nowrap text-live-soft">{label}</dt>
          <dd className="text-[1.0625rem] font-bold whitespace-nowrap">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Shows which leg of the visit used up the 120 minutes. */
function LateStays({ rows, now }: { rows: LateStay[]; now: number }) {
  if (rows.length === 0) return null;
  const time = (at: string | null) => (at ? Date.parse(at) : null);
  return (
    <Section title={`เกิน ${TARGETS.esi2Stay.minutes} นาทีใน 24 ชม.`} note="◂ = ช่วงที่นานสุด (นาที)">
      <table className="w-full text-right text-sm tabular-nums">
        <thead className="text-sm text-live-faint">
          <tr>
            <th className="text-left font-normal">ผู้ป่วย</th>
            <th className="font-normal">รอแพทย์</th>
            <th className="font-normal">ตรวจ/รอผล</th>
            <th className="font-normal">รอออก</th>
            <th className="font-normal">รวม</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const arrived = Date.parse(row.arrivedAt);
            const end = time(row.departedAt) ?? now;
            const seen = time(row.doctorSeenAt);
            const decided = time(row.dispositionAt);
            const legs = [
              (seen ?? end) - arrived,
              seen === null ? null : (decided ?? end) - seen,
              decided === null ? null : end - decided,
            ];
            const longest = Math.max(...legs.map((leg) => leg ?? 0));
            return (
              <tr key={row.id} className="border-t border-live-line">
                <td className="py-1 text-left">
                  {row.displayName}
                  <span className="block text-[0.8125rem] text-live-soft">
                    มา {clockTime(arrived)}
                    {row.departedAt ? "" : " · ยังอยู่ ER"}
                  </span>
                </td>
                {legs.map((leg, index) => (
                  <td key={index} className={leg === longest ? "font-bold" : "text-live-soft"}>
                    {leg === null ? "–" : Math.round(leg / 60_000)}
                    {leg === longest ? " ◂" : ""}
                  </td>
                ))}
                <td className="font-bold">{Math.round((end - arrived) / 60_000)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Section>
  );
}
