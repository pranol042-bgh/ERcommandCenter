import type { ReactNode } from "react";

interface ChipProps {
  children: ReactNode;
  variant?: "default" | "muted" | "accent";
}

const VARIANT_CLASSES = {
  default: "border-[var(--color-border-subtle)] text-[var(--color-text-secondary)] bg-[var(--color-bg-surface-raised)]",
  muted: "border-[var(--color-border-subtle)] text-[var(--color-text-muted)] bg-transparent",
  accent: "border-[var(--color-accent-teal)]/30 text-[var(--color-accent-teal)] bg-[var(--color-accent-teal-soft)]",
};

export function Chip({ children, variant = "default" }: ChipProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${VARIANT_CLASSES[variant]}`}
    >
      {children}
    </span>
  );
}
