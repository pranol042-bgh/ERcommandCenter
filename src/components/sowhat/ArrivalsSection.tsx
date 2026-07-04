import type { ArrivalsVsBaseline } from "@/types/er-snapshot";
import { SectionHeading } from "@/components/layout/SectionHeading";
import { Card } from "@/components/primitives/Card";
import { ArrivalsVsBaselineChart } from "@/components/charts/ArrivalsVsBaselineChart";

export function ArrivalsSection({ data }: { data: ArrivalsVsBaseline }) {
  return (
    <section className="space-y-4">
      <SectionHeading eyebrow="So what" title={data.sectionTitle} subtitle={data.subtext} />
      <Card>
        <ArrivalsVsBaselineChart hourly={data.hourly} />
      </Card>
    </section>
  );
}
