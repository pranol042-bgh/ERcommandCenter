import type { Board } from "@/lib/live/board";
import { SLA_ROWS } from "@/lib/live/sla";
import { percent } from "@/lib/live/stats";
import type { Stats24h } from "@/types/er-live";

export function SlaPanel({ live, stats }: { live: Board["sla"]; stats: Stats24h["sla"] }) {
  return (
    <section className="rounded-lg bg-live-card px-3 py-2">
      <h2 className="text-lg font-bold leading-normal">SLA ส่งตรวจและขั้นตอนหลัก</h2>
      <table className="w-full border-collapse text-right text-base">
        <thead>
          <tr className="border-b border-live-line text-sm leading-normal text-live-faint">
            <th className="text-left font-normal">นาที</th>
            <th className="font-normal">ค้าง</th>
            <th className="font-normal">เกินเวลา</th>
            <th className="font-normal">นานสุด</th>
            <th className="font-normal">24 ชม.</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {SLA_ROWS.map((row) => {
            const now = live[row.key];
            const pct = percent(stats[row.key]);
            return (
              <tr key={row.key} className="h-[1.6rem] leading-none">
                <th className="text-left font-semibold whitespace-nowrap">
                  {row.label}{" "}
                  <span className="text-sm font-normal text-live-soft">
                    {row.targetLabel}
                    {row.local ? "*" : ""}
                  </span>
                </th>
                <td>{now.open}</td>
                <td>
                  {now.overdue > 0 ? (
                    <span className="inline-block min-w-7 rounded bg-live-over px-1.5 text-center font-bold leading-snug text-white">
                      {now.overdue}
                    </span>
                  ) : (
                    <span className="text-live-faint">0</span>
                  )}
                </td>
                <td>{now.longestMinutes === null ? "–" : Math.floor(now.longestMinutes)}</td>
                <td className="font-semibold">{pct === null ? "–" : `${pct}%`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
