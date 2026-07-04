import type { Esi2MonitorKpi } from "@/types/er-snapshot";
import { Card } from "@/components/primitives/Card";
import { StatusBadge } from "@/components/primitives/StatusBadge";
import { StatTile } from "@/components/primitives/StatTile";
import { formatPercent } from "@/lib/format";

export function Esi2MonitorCard({ monitor }: { monitor: Esi2MonitorKpi }) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          ESI 2 monitor: ESI 2 time in ER
        </div>
        <StatusBadge status={monitor.status} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4">
        <StatTile label="Target" value={monitor.targetLabel} size="sm" />
        <StatTile
          label="Actual"
          value={formatPercent(monitor.actualPct)}
          description={monitor.actualLabel}
          size="sm"
        />
        <StatTile label="Measured" value={formatPercent(monitor.measuredPct)} size="sm" />
        <StatTile
          label="Breach cases"
          value={String(monitor.breachCases)}
          description="cases above 2-hour threshold"
          size="sm"
        />
        <StatTile label="ESI 2 total" value={String(monitor.esi2Total)} size="sm" />
        <StatTile label="Measured cases" value={String(monitor.measuredCases)} size="sm" />
      </div>
    </Card>
  );
}
