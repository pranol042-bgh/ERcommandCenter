import type { Metadata } from "next";
import { connection } from "next/server";
import { ObservationScreen } from "@/components/live/ObservationScreen";
import { liveService } from "@/lib/live/service";

export const metadata: Metadata = {
  title: "ER Observation Board",
  description: "Patients who moved from the ER to the observation unit",
};

export default async function ErObservationPage() {
  await connection();
  return <ObservationScreen initial={await liveService.current()} />;
}
