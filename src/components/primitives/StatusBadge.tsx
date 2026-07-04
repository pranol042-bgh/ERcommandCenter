import type { StatusLevel } from "@/types/er-snapshot";
import { getStatusStyle } from "@/lib/status";

interface StatusBadgeProps {
  status: StatusLevel;
  label?: string;
}

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const style = getStatusStyle(status);
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[0.6875rem] font-semibold uppercase tracking-wider ${style.textClass} ${style.bgClass} ${style.borderClass}`}
    >
      {label ?? style.label}
    </span>
  );
}
