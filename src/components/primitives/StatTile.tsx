interface StatTileProps {
  label: string;
  value: string;
  description?: string;
  size?: "sm" | "md" | "lg";
}

const VALUE_SIZE_CLASSES = {
  sm: "text-xl",
  md: "text-2xl",
  lg: "text-3xl sm:text-4xl",
};

export function StatTile({ label, value, description, size = "md" }: StatTileProps) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
        {label}
      </div>
      <div className={`mt-1 font-semibold text-[var(--color-text-primary)] ${VALUE_SIZE_CLASSES[size]}`}>
        {value}
      </div>
      {description ? (
        <div className="mt-1 text-sm text-[var(--color-text-secondary)]">{description}</div>
      ) : null}
    </div>
  );
}
