import type { FactorRow as FactorRowData } from "@/types/er-snapshot";
import { Card } from "@/components/primitives/Card";
import { StatusBadge } from "@/components/primitives/StatusBadge";

export function FactorRow({ factor }: { factor: FactorRowData }) {
  return (
    <Card padding="sm">
      <div className="flex items-start justify-between gap-2">
        <div className="font-semibold text-[var(--color-text-primary)]">{factor.title}</div>
        <StatusBadge status={factor.status} />
      </div>
      <div className="mt-2 text-sm text-[var(--color-text-secondary)]">{factor.descriptionEn}</div>
      <div className="mt-1 text-sm text-[var(--color-text-muted)]">{factor.descriptionTh}</div>
    </Card>
  );
}
