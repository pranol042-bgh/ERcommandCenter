import type { ReactNode } from "react";
import type { StatusLevel } from "@/types/er-snapshot";
import { Card } from "@/components/primitives/Card";
import { StatusBadge } from "@/components/primitives/StatusBadge";

interface KpiCardProps {
  title: string;
  status: StatusLevel;
  value: string;
  comparison?: string;
  footnote?: string;
  children?: ReactNode;
}

export function KpiCard({ title, status, value, comparison, footnote, children }: KpiCardProps) {
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          {title}
        </div>
        <StatusBadge status={status} />
      </div>
      <div className="text-2xl sm:text-3xl font-semibold text-[var(--color-text-primary)]">
        {value}
      </div>
      {comparison ? (
        <div className="text-sm text-[var(--color-text-secondary)]">{comparison}</div>
      ) : null}
      {children}
      {footnote ? (
        <div className="mt-1 text-xs text-[var(--color-text-muted)]">{footnote}</div>
      ) : null}
    </Card>
  );
}
