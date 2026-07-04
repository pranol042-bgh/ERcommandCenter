import type { DefinitionNote } from "@/types/er-snapshot";
import { SectionHeading } from "@/components/layout/SectionHeading";
import { Card } from "@/components/primitives/Card";

export function DefinitionNotePanel({ note }: { note: DefinitionNote }) {
  return (
    <section className="space-y-4">
      <SectionHeading eyebrow="Definition note" title={note.sectionTitle} />
      <Card className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Primary KPI rule
          </div>
          <div className="mt-1 font-mono text-[var(--color-text-primary)]">{note.primaryKpiRule}</div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Current caveat
          </div>
          <div className="mt-1 text-[var(--color-text-secondary)]">{note.caveat}</div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Shift rule
          </div>
          <div className="mt-1 text-[var(--color-text-secondary)]">
            Day {note.shiftRule.day} · Afternoon {note.shiftRule.afternoon} · Night{" "}
            {note.shiftRule.night}
          </div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Refresh model
          </div>
          <div className="mt-1 text-[var(--color-text-secondary)]">{note.refreshModel}</div>
        </div>
      </Card>
    </section>
  );
}
