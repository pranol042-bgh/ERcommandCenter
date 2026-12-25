// Formatting is done by hand rather than with Intl so that the server and the
// TV's browser always render identical text.

import type { Clock } from "./clock";

const BANGKOK_OFFSET_MS = 7 * 60 * 60_000;
const DAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const MONTHS = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

const two = (n: number) => String(n).padStart(2, "0");
const inBangkok = (ms: number) => new Date(ms + BANGKOK_OFFSET_MS);

export function clockTime(ms: number): string {
  const d = inBangkok(ms);
  return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}

export function clockDate(ms: number): string {
  const d = inBangkok(ms);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear() + 543}`;
}

/** Same shift boundaries as the daily report. */
export function shiftName(ms: number): string {
  const hour = inBangkok(ms).getUTCHours();
  if (hour >= 7 && hour < 17) return "เวรเช้า";
  return hour >= 17 ? "เวรบ่าย" : "เวรดึก";
}

/** Hours and minutes, e.g. 1:05. */
export function stay(minutes: number): string {
  const whole = Math.floor(minutes);
  return `${Math.floor(whole / 60)}:${two(whole % 60)}`;
}

/** Minutes left ("เหลือ 9") or over ("เกิน 12") for a running clock. */
export function countdown(clock: Clock): string {
  if (clock.status === "overdue") return `เกิน ${Math.max(1, Math.floor(-clock.remainingMinutes))}`;
  return `เหลือ ${Math.ceil(clock.remainingMinutes)}`;
}

/** Short enough for a bed column. "?" = nobody has said where the patient is. */
export function bedLabel({
  bed,
  unplaced,
  atOpd,
}: {
  bed: string | null;
  unplaced: boolean;
  atOpd: boolean;
}): string {
  return bed ?? (atOpd ? "OPD" : unplaced ? "?" : "รอ");
}

export function ago(seconds: number): string {
  if (seconds < 60) return `${Math.max(0, Math.floor(seconds))} วินาทีที่แล้ว`;
  return `${Math.floor(seconds / 60)} นาทีที่แล้ว`;
}
