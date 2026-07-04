interface SectionHeadingProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
}

export function SectionHeading({ eyebrow, title, subtitle }: SectionHeadingProps) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-[0.15em] text-[var(--color-accent-teal)]">
        {eyebrow}
      </div>
      <h2 className="mt-2 text-xl sm:text-2xl font-semibold text-[var(--color-text-primary)]">
        {title}
      </h2>
      {subtitle ? (
        <p className="mt-2 max-w-3xl text-sm text-[var(--color-text-secondary)]">{subtitle}</p>
      ) : null}
    </div>
  );
}
