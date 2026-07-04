import type { HeroSection } from "@/types/er-snapshot";
import { Card } from "@/components/primitives/Card";
import { StatusBadge } from "@/components/primitives/StatusBadge";

export function HeroStatTiles({ hero }: { hero: HeroSection }) {
  const tiles = [
    { key: "yesterday", tile: hero.statTiles.yesterday },
    { key: "wtdPattern", tile: hero.statTiles.wtdPattern },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {tiles.map(({ key, tile }) => (
        <Card key={key} padding="sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            {tile.label}
          </div>
          <div className="mt-2">
            <StatusBadge status={tile.status} />
          </div>
          <div className="mt-2 text-sm text-[var(--color-text-secondary)]">{tile.description}</div>
        </Card>
      ))}
    </div>
  );
}
