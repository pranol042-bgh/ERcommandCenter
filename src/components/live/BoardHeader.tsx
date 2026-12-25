import { FRESHNESS, SITE_LABEL } from "@/config/er-live.config";
import { ago, clockDate, clockTime, shiftName } from "@/lib/live/format";

interface BoardHeaderProps {
  now: number;
  ageSeconds: number;
  connected: boolean;
  simulated: boolean;
  rejected: number;
}

export function BoardHeader({ now, ageSeconds, connected, simulated, rejected }: BoardHeaderProps) {
  const slow = !connected || ageSeconds > FRESHNESS.slowAfterSeconds;
  return (
    <header className="flex items-center gap-4">
      <h1 className="text-2xl font-bold">{SITE_LABEL} Command Center</h1>
      {simulated ? (
        <span className="rounded border-2 border-live-accent px-2 py-0.5 text-lg font-bold text-live-accent">
          ข้อมูลจำลอง ห้ามใช้ดูแลผู้ป่วยจริง
        </span>
      ) : null}
      {rejected > 0 ? (
        <span className="rounded bg-live-warn px-2 py-0.5 text-lg font-bold text-live-page">
          มีผู้ป่วย {rejected} รายที่ข้อมูลผิดรูปแบบ ไม่ได้แสดงบนจอ
        </span>
      ) : null}
      <span
        className={`ml-auto rounded px-2 py-0.5 text-base ${
          slow ? "bg-live-warn font-bold text-live-page" : "text-live-soft"
        }`}
      >
        {connected ? "ข้อมูลเมื่อ " : "การเชื่อมต่อหลุด ข้อมูลเมื่อ "}
        {ago(ageSeconds)}
      </span>
      <span className="text-lg text-live-soft">
        {clockDate(now)} · {shiftName(now)}
      </span>
      <span className="text-4xl font-bold leading-none tabular-nums">{clockTime(now)}</span>
    </header>
  );
}
