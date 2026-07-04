import type { StatusLevel } from "@/types/er-snapshot";

interface StatusStyle {
  label: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
}

const STATUS_STYLES: Record<StatusLevel, StatusStyle> = {
  stable: {
    label: "Stable",
    textClass: "text-[var(--color-status-stable)]",
    bgClass: "bg-[var(--color-status-stable-bg)]",
    borderClass: "border-[var(--color-status-stable)]/30",
  },
  active: {
    label: "Active",
    textClass: "text-[var(--color-status-active)]",
    bgClass: "bg-[var(--color-status-active-bg)]",
    borderClass: "border-[var(--color-status-active)]/30",
  },
  pressure: {
    label: "Pressure",
    textClass: "text-[var(--color-status-pressure)]",
    bgClass: "bg-[var(--color-status-pressure-bg)]",
    borderClass: "border-[var(--color-status-pressure)]/30",
  },
  blocked: {
    label: "Blocked",
    textClass: "text-[var(--color-status-blocked)]",
    bgClass: "bg-[var(--color-status-blocked-bg)]",
    borderClass: "border-[var(--color-status-blocked)]/30",
  },
};

export function getStatusStyle(status: StatusLevel): StatusStyle {
  return STATUS_STYLES[status];
}
