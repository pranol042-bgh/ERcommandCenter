import type { WhatSection as WhatSectionData } from "@/types/er-snapshot";
import { SectionHeading } from "@/components/layout/SectionHeading";
import { KpiCard } from "@/components/what/KpiCard";
import { Esi2MonitorCard } from "@/components/what/Esi2MonitorCard";
import { ShiftBreakdownRow } from "@/components/what/ShiftBreakdownRow";
import { AcuityMixRow } from "@/components/what/AcuityMixRow";
import { formatPercent, formatSignedMinutes, formatSignedPpt } from "@/lib/format";

export function WhatSection({ what }: { what: WhatSectionData }) {
  const { waitingTimeInEr, esi2Within2Hrs, esi2Load, esi2Monitor } = what.kpiCards;

  return (
    <section className="space-y-6">
      <SectionHeading eyebrow="What" title={what.sectionTitle} subtitle={what.sectionSubtitle} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Waiting time in ER"
          status={waitingTimeInEr.status}
          value={`${waitingTimeInEr.valueMinutes} min`}
          comparison={`vs same-weekday baseline ${formatSignedMinutes(
            waitingTimeInEr.vsBaselineMinutes
          )} · P90 ${waitingTimeInEr.p90Minutes} min`}
          footnote={waitingTimeInEr.footnote}
        />
        <KpiCard
          title="ESI 2 within 2 hrs"
          status={esi2Within2Hrs.status}
          value={formatPercent(esi2Within2Hrs.actualPct)}
          comparison={`Target >= ${esi2Within2Hrs.targetPct}% · Breach ${esi2Within2Hrs.breachCases} cases · Measured ${esi2Within2Hrs.measuredPct}%`}
        />
        <KpiCard
          title="ESI 2 load"
          status={esi2Load.status}
          value={`${esi2Load.caseCount} cases · ${formatPercent(esi2Load.sharePct)}`}
          comparison={`ESI 1-2 share vs baseline ${formatSignedPpt(esi2Load.shareVsBaselinePpt)}`}
          footnote={esi2Load.footnoteTh}
        />
        <Esi2MonitorCard monitor={esi2Monitor} />
      </div>

      <ShiftBreakdownRow shifts={what.shiftBreakdown} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            &gt;4h cases
          </div>
          <div className="mt-1 text-2xl font-semibold text-[var(--color-text-primary)]">
            {what.over4hCases.caseCount}
          </div>
          <div className="mt-1 text-sm text-[var(--color-text-secondary)]">
            {what.over4hCases.contextLabel}
          </div>
        </div>
        <AcuityMixRow mix={what.acuityMix} />
      </div>
    </section>
  );
}
