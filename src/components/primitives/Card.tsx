import type { ReactNode } from "react";

interface CardProps {
  children: ReactNode;
  padding?: "sm" | "md" | "lg";
  className?: string;
  accent?: "none" | "teal" | "amber" | "pressure";
}

const PADDING_CLASSES = {
  sm: "p-4",
  md: "p-5 sm:p-6",
  lg: "p-6 sm:p-8",
};

const ACCENT_BORDER_CLASSES = {
  none: "",
  teal: "border-l-2 border-l-[var(--color-accent-teal)]",
  amber: "border-l-2 border-l-[var(--color-accent-amber)]",
  pressure: "border-l-2 border-l-[var(--color-status-pressure)]",
};

export function Card({ children, padding = "md", className = "", accent = "none" }: CardProps) {
  return (
    <div
      className={`rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] ${PADDING_CLASSES[padding]} ${ACCENT_BORDER_CLASSES[accent]} ${className}`}
    >
      {children}
    </div>
  );
}
