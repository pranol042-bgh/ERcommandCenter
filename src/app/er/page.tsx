import { notFound } from "next/navigation";
import { fetchErSnapshot } from "@/lib/data/er-snapshot.repository";
import { isValidIsoDate } from "@/lib/format";
import { PageShell } from "@/components/layout/PageShell";
import { HeroHeader } from "@/components/hero/HeroHeader";
import { SoWhatSideCard } from "@/components/hero/SoWhatSideCard";
import { HeroStatTiles } from "@/components/hero/HeroStatTiles";
import { WhatSection } from "@/components/what/WhatSection";
import { ArrivalsSection } from "@/components/sowhat/ArrivalsSection";
import { FactorList } from "@/components/sowhat/FactorList";
import { LeadingIndicatorsSection } from "@/components/leading/LeadingIndicatorsSection";
import { LaggingTrendSection } from "@/components/lagging/LaggingTrendSection";
import { ExceptionNoteCard } from "@/components/exception/ExceptionNoteCard";
import { ActionBoardSection } from "@/components/actions/ActionBoardSection";
import { DefinitionNotePanel } from "@/components/definition/DefinitionNotePanel";

interface ErPageProps {
  searchParams: Promise<{ date?: string; site?: string }>;
}

export default async function ErPage({ searchParams }: ErPageProps) {
  const { date, site } = await searchParams;
  if (date && !isValidIsoDate(date)) {
    notFound();
  }
  const snapshot = await fetchErSnapshot({ date, site });

  if (!snapshot) {
    notFound();
  }

  return (
    <PageShell>
      <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-6 items-start">
        <HeroHeader hero={snapshot.hero} />
        <div className="space-y-4">
          <SoWhatSideCard hero={snapshot.hero} />
          <HeroStatTiles hero={snapshot.hero} />
        </div>
      </div>

      <WhatSection what={snapshot.what} />
      <ArrivalsSection data={snapshot.soWhatArrivals} />
      <FactorList data={snapshot.soWhatFactors} />
      <LeadingIndicatorsSection data={snapshot.leadingIndicators} />
      <LaggingTrendSection data={snapshot.laggingTrend} />
      <ExceptionNoteCard data={snapshot.exceptions} />
      <ActionBoardSection data={snapshot.actionBoard} />
      <DefinitionNotePanel note={snapshot.definitionNote} />
    </PageShell>
  );
}
