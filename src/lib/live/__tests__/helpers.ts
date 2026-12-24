import { encounterSchema, type BoardEncounter, type EncounterInput } from "@/types/er-live";
import { toBoardEncounter } from "../privacy";

export const T0 = Date.parse("2026-01-01T03:00:00Z");

/** ISO time, in minutes after T0. */
export const at = (minutes: number) => new Date(T0 + minutes * 60_000).toISOString();
export const ms = (minutes: number) => T0 + minutes * 60_000;

/** A triaged, doctor-seen ESI 3 patient who arrived at T0, unless overridden. */
export function patient(over: Partial<EncounterInput> = {}): BoardEncounter {
  return toBoardEncounter(
    encounterSchema.parse({
      id: "P1",
      name: "นายทดสอบ ระบบ",
      hn: "123456789",
      esi: 3,
      bed: "Y1",
      arrivedAt: at(0),
      triagedAt: at(2),
      doctorSeenAt: at(5),
      ...over,
    })
  );
}
