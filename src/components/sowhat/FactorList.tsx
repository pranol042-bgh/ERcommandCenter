import type { FactorsSection } from "@/types/er-snapshot";
import { SectionHeading } from "@/components/layout/SectionHeading";
import { Chip } from "@/components/primitives/Chip";
import { FactorRow } from "@/components/sowhat/FactorRow";

export function FactorList({ data }: { data: FactorsSection }) {
  return (
    <section className="space-y-4">
      <SectionHeading eyebrow="So what" title={data.sectionTitle} />
      <div className="flex flex-wrap gap-2">
        {data.tags.map((tag) => (
          <Chip key={tag} variant="muted">
            {tag}
          </Chip>
        ))}
      </div>
      <div className="text-lg font-semibold text-[var(--color-text-primary)]">{data.headline}</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {data.factors.map((factor) => (
          <FactorRow key={factor.key} factor={factor} />
        ))}
      </div>
    </section>
  );
}
