import type { LeadingIndicatorsSection as LeadingIndicatorsSectionData } from "@/types/er-snapshot";
import { SectionHeading } from "@/components/layout/SectionHeading";
import { IndicatorRow } from "@/components/leading/IndicatorRow";

export function LeadingIndicatorsSection({ data }: { data: LeadingIndicatorsSectionData }) {
  return (
    <section className="space-y-4">
      <SectionHeading eyebrow="Leading indicators" title={data.sectionTitle} subtitle={data.subtext} />
      <div className="space-y-3">
        {data.indicators.map((indicator) => (
          <IndicatorRow key={indicator.key} indicator={indicator} />
        ))}
      </div>
    </section>
  );
}
