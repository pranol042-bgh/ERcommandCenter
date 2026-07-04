import type { LaggingTrendSection as LaggingTrendSectionData } from "@/types/er-snapshot";
import { SectionHeading } from "@/components/layout/SectionHeading";
import { Card } from "@/components/primitives/Card";
import { WtdTrendChart } from "@/components/charts/WtdTrendChart";

export function LaggingTrendSection({ data }: { data: LaggingTrendSectionData }) {
  return (
    <section className="space-y-4">
      <SectionHeading eyebrow="Lagging trend" title={data.sectionTitle} subtitle={data.subtext} />
      <Card>
        <WtdTrendChart series={data.series} />
      </Card>
    </section>
  );
}
