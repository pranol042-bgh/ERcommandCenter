import type { HeroSection } from "@/types/er-snapshot";
import { Card } from "@/components/primitives/Card";

export function SoWhatSideCard({ hero }: { hero: HeroSection }) {
  return (
    <Card accent="teal" className="h-full">
      <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent-teal)]">
        So what
      </div>
      <div className="mt-2 text-lg font-semibold text-[var(--color-text-primary)]">
        {hero.soWhatCard.headline}
      </div>
      <div className="mt-2 text-sm text-[var(--color-text-secondary)]">
        {hero.soWhatCard.subtext}
      </div>
    </Card>
  );
}
