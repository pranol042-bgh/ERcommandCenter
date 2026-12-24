export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // Dates such as 2026-02-31 roll over instead of failing, so compare back.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export function formatSignedMinutes(minutes: number): string {
  const sign = minutes > 0 ? "+" : "";
  return `${sign}${minutes} min`;
}

export function formatSignedPpt(ppt: number): string {
  const sign = ppt > 0 ? "+" : "";
  return `${sign}${ppt} ppt`;
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

export function formatShiftLabel(shift: "day" | "afternoon" | "night"): string {
  return shift.charAt(0).toUpperCase() + shift.slice(1);
}
