import type { ShiftBreakdown } from "@/types/er-snapshot";
import { Card } from "@/components/primitives/Card";
import { formatShiftLabel } from "@/lib/format";

export function ShiftBreakdownRow({ shifts }: { shifts: ShiftBreakdown[] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {shifts.map((shift) => (
        <Card key={shift.shift} padding="sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            {formatShiftLabel(shift.shift)} shift
          </div>
          <div className="mt-1 text-2xl font-semibold text-[var(--color-text-primary)]">
            {shift.visits}
          </div>
          <div className="mt-1 text-sm text-[var(--color-text-secondary)]">
            visits · median {shift.medianMinutes} min · &gt;4h {shift.over4hCases}
          </div>
        </Card>
      ))}
    </div>
  );
}
