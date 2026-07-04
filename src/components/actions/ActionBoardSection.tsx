import type { ActionBoardSection as ActionBoardSectionData } from "@/types/er-snapshot";
import { SectionHeading } from "@/components/layout/SectionHeading";
import { ActionCard } from "@/components/actions/ActionCard";

export function ActionBoardSection({ data }: { data: ActionBoardSectionData }) {
  return (
    <section className="space-y-4">
      <SectionHeading eyebrow="Now what" title={data.sectionTitle} subtitle={data.subtext} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {data.actions.map((action) => (
          <ActionCard key={action.title} action={action} />
        ))}
      </div>
    </section>
  );
}
