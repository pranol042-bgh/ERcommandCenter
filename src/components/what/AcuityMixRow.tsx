import type { AcuityMixEntry } from "@/types/er-snapshot";
import { Card } from "@/components/primitives/Card";

export function AcuityMixRow({ mix }: { mix: AcuityMixEntry[] }) {
  return (
    <Card padding="sm">
      <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
        Acuity mix
      </div>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
        {mix.map((entry) => (
          <div key={entry.esiLevel} className="text-sm">
            <span className="text-[var(--color-text-secondary)]">{entry.label}:</span>{" "}
            <span className="font-semibold text-[var(--color-text-primary)]">{entry.count}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
