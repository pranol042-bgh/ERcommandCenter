import type { Metadata } from "next";
import { connection } from "next/server";
import { LiveBoard } from "@/components/live/LiveBoard";
import { liveService } from "@/lib/live/service";

export const metadata: Metadata = {
  title: "ER Live Board",
  description: "Real-time ER overview for the whole team, on a TV",
};

export default async function ErLivePage() {
  await connection();
  return <LiveBoard initial={await liveService.current()} />;
}
