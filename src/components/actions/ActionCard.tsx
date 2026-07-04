import type { ActionCard as ActionCardData } from "@/types/er-snapshot";
import { Card } from "@/components/primitives/Card";
import { Chip } from "@/components/primitives/Chip";

export function ActionCard({ action }: { action: ActionCardData }) {
  return (
    <Card accent="teal" className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Chip variant="accent">{action.priority}</Chip>
        <Chip>{action.status}</Chip>
        <Chip variant="muted">{action.ownerRole}</Chip>
        <Chip variant="muted">{action.dueLabel}</Chip>
      </div>
      <div>
        <div className="text-lg font-semibold text-[var(--color-text-primary)]">{action.title}</div>
        <div className="mt-1 text-sm text-[var(--color-text-secondary)]">{action.context}</div>
      </div>
      <div className="space-y-1.5 text-sm">
        <div>
          <span className="font-semibold uppercase tracking-wider text-xs text-[var(--color-text-muted)]">
            Action{" "}
          </span>
          <span className="text-[var(--color-text-primary)]">{action.action}</span>
        </div>
        <div>
          <span className="font-semibold uppercase tracking-wider text-xs text-[var(--color-text-muted)]">
            Lead KPI{" "}
          </span>
          <span className="text-[var(--color-text-secondary)]">{action.leadKpi}</span>
        </div>
        <div>
          <span className="font-semibold uppercase tracking-wider text-xs text-[var(--color-text-muted)]">
            Lag KPI{" "}
          </span>
          <span className="text-[var(--color-text-secondary)]">{action.lagKpi}</span>
        </div>
      </div>
    </Card>
  );
}
