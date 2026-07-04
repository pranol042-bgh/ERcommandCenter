import type { LeadingIndicatorRow as LeadingIndicatorRowData } from "@/types/er-snapshot";
import { Card } from "@/components/primitives/Card";
import { StatusBadge } from "@/components/primitives/StatusBadge";

export function IndicatorRow({ indicator }: { indicator: LeadingIndicatorRowData }) {
  return (
    <Card padding="sm" className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div>
        <div className="font-semibold text-[var(--color-text-primary)]">{indicator.title}</div>
        <div className="mt-1 text-sm text-[var(--color-text-muted)]">{indicator.subtextTh}</div>
      </div>
      <div className="flex items-center gap-4 sm:justify-end">
        <div className="text-right">
          <div className="text-lg font-semibold text-[var(--color-text-primary)]">{indicator.value}</div>
          <div className="text-sm text-[var(--color-text-secondary)]">{indicator.comparison}</div>
        </div>
        <StatusBadge status={indicator.status} />
      </div>
    </Card>
  );
}
