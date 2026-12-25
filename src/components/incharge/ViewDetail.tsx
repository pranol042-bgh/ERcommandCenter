import { ESI2_GOAL_PCT, PATHWAY_LABELS, TARGETS, type Target } from "@/config/er-live.config";
import { slaKeyOf, type ViewKey } from "@/lib/incharge/views";
import type { Board } from "@/lib/live/board";
import { clockTime } from "@/lib/live/format";
import { PATHWAY_COLUMNS } from "@/lib/live/pathways";
import { SLA_ROWS } from "@/lib/live/sla";
import { percent } from "@/lib/live/stats";
import type { LateStay, LiveSnapshot, PathwayKind, Tally } from "@/types/er-live";

const TITLES: Partial<Record<ViewKey, string>> = {
  all: "ผู้ป่วยใน ER ทั้งหมด",
  unplaced: "ยังไม่ระบุเตียง",
  opd: "ตรวจที่ OPD หน้า ER (ESI 4–5)",
  act: "ต้องทำตอนนี้",
  long_stay: "อยู่เกิน 4 ชั่วโมงนับจากมาถึง",
  esi2: "ESI 2 ออกจาก ER ใน 120 นาที",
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

interface Props {
  view: ViewKey;
  board: Board;
  snapshot: LiveSnapshot;
  now: number;
}

/** What is behind the number that was pressed. Nothing for a plain patient list. */
export function ViewDetail({ view, board, snapshot, now }: Props) {
  const { stats } = snapshot;
  const slaKey = slaKeyOf(view);
  if (slaKey) {
    const row = SLA_ROWS.find(({ key }) => key === slaKey);
    const live = board.sla[slaKey];
    return (
      <Facts
        items={[
          ["เป้า", `${row?.targetLabel}${row?.local ? "*" : ""}`],
          ["ค้างอยู่", live.open],
          ["เกินเวลา", live.overdue],
          ["นานสุด (นาที)", live.longestMinutes === null ? "–" : Math.floor(live.longestMinutes)],
          ["ทันเวลา 24 ชม.", share(stats.sla[slaKey])],
        ]}
      />
    );
  }
  if (view === "esi2") {
    return (
      <>
        <Facts
          items={[
            ["ทันเวลา 24 ชม.", share(stats.esi2)],
            ["เป้า", `≥${ESI2_GOAL_PCT}%`],
            ["ย้ายไป Obs", stats.esi2ToObservation],
          ]}
        />
        <LateStays rows={snapshot.esi2Late} now={now} />
      </>
    );
  }
  if (view === "acs" || view === "sepsis" || view === "head_injury") {
    return (
      <div className="shrink-0 overflow-x-auto rounded-lg bg-live-card p-3">
        <table className="w-full text-left">
          <thead className="text-sm text-live-faint">
            <tr>
              <th className="font-normal">ขั้นตอน</th>
              <th className="font-normal">เป้า (นาที)</th>
              <th className="font-normal">ที่มา</th>
              <th className="text-right font-normal">ทันเวลา 24 ชม.</th>
            </tr>
          </thead>
          <tbody>
            {PATHWAY_COLUMNS[view].map((column) => (
              <tr key={column.key} className="border-t border-live-line">
                <th className="py-1 font-semibold">{column.label}</th>
                <td>{column.targetLabel ?? `≤${column.target.minutes}`}</td>
                <td className="text-sm text-live-soft">{sourceOf(column.target)}</td>
                <td className="text-right font-semibold tabular-nums">
                  {share(stats.pathways[view].steps[column.key] ?? { met: 0, total: 0 })}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-live-line font-bold">
              <th className="py-1" colSpan={3}>
                ครบทุกข้อในรายเดียวกัน
              </th>
              <td className="text-right tabular-nums">{share(stats.pathways[view].bundle)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    );
  }
  return null;
}

const sourceOf = ({ origin, reference }: Target) => (origin === "local" ? `* ${reference}` : reference);

function Facts({ items }: { items: [label: string, value: string | number][] }) {
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-2 rounded-lg bg-live-card px-4 py-2.5">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-live-soft">{label}</dt>
          <dd className="text-xl font-bold">{value}</dd>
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
    <div className="shrink-0 overflow-x-auto rounded-lg bg-live-card p-3">
      <h3 className="font-bold">
        รายที่เกิน {TARGETS.esi2Stay.minutes} นาทีใน 24 ชม. เวลาหายไปช่วงไหน (นาที)
      </h3>
      <table className="mt-1 w-full text-right tabular-nums">
        <thead className="text-sm text-live-faint">
          <tr>
            <th className="text-left font-normal">มาถึง</th>
            <th className="text-left font-normal">ผู้ป่วย</th>
            <th className="font-normal">รอแพทย์</th>
            <th className="font-normal">ตรวจและรอผล</th>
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
                <td className="py-1 text-left">{clockTime(arrived)}</td>
                <td className="text-left">
                  {row.displayName}
                  {row.departedAt ? null : <span className="text-sm text-live-soft"> · ยังอยู่ ER</span>}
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
    </div>
  );
}
