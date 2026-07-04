import type { HeroSection } from "@/types/er-snapshot";
import { Chip } from "@/components/primitives/Chip";

export function HeroHeader({ hero }: { hero: HeroSection }) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-[0.15em] text-[var(--color-accent-teal)]">
        {hero.eyebrow}
      </div>
      <h1 className="mt-3 text-2xl sm:text-3xl lg:text-4xl font-semibold leading-tight text-[var(--color-text-primary)]">
        {hero.headline}
      </h1>
      <p className="mt-4 max-w-3xl text-sm sm:text-base text-[var(--color-text-secondary)]">
        {hero.subtext}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Chip>{hero.badges.site}</Chip>
        <Chip>{hero.badges.dataAsOf}</Chip>
        <Chip>{hero.badges.retrieved}</Chip>
        <Chip variant="accent">{hero.badges.snapshotLabel}</Chip>
      </div>
    </div>
  );
}
