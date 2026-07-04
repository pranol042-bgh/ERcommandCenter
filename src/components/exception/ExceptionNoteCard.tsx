import type { ExceptionSection } from "@/types/er-snapshot";
import { SectionHeading } from "@/components/layout/SectionHeading";
import { Card } from "@/components/primitives/Card";
import { StatusBadge } from "@/components/primitives/StatusBadge";

export function ExceptionNoteCard({ data }: { data: ExceptionSection }) {
  return (
    <section className="space-y-4">
      <SectionHeading eyebrow="Now what discipline" title={data.sectionTitle} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {data.items.map((item) => (
          <Card key={item.title} accent="pressure">
            <div className="flex items-start justify-between gap-2">
              <div className="font-semibold text-[var(--color-text-primary)]">{item.title}</div>
              <StatusBadge status={item.status} />
            </div>
            <div className="mt-2 text-sm text-[var(--color-text-secondary)]">{item.note}</div>
          </Card>
        ))}
      </div>
    </section>
  );
}
