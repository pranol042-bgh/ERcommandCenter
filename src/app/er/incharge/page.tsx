import type { Metadata } from "next";
import { connection } from "next/server";
import { InchargeConsole } from "@/components/incharge/InchargeConsole";
import { SignIn } from "@/components/incharge/SignIn";
import { consoleAccess, currentIncharge } from "@/lib/incharge/session";
import { liveService } from "@/lib/live/service";

export const metadata: Metadata = {
  title: "ER Incharge",
  description: "Case management for the ER charge nurse",
};

export default async function InchargePage() {
  await connection();
  const access = consoleAccess();
  if (access.status === "disabled") {
    return (
      <main lang="th" className="grid min-h-dvh place-items-center bg-live-page p-6 font-live text-live-ink">
        <div role="alert" className="text-center">
          <h1 className="text-2xl font-bold">หน้า Incharge ยังเปิดใช้ไม่ได้</h1>
          <p className="mt-2 text-live-soft">{access.reason} (ดูวิธีตั้งค่าใน docs/incharge.md)</p>
        </div>
      </main>
    );
  }
  const incharge = await currentIncharge();
  if (!incharge) return <SignIn needsPin={access.pin !== null} />;
  return <InchargeConsole initial={await liveService.current()} incharge={incharge} />;
}
