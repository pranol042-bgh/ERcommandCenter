// The observation unit's view: patients who left the ER for observation, and
// those on their way. Same clinical clocks as the ER board, so work that was
// open at the move stays on a screen somebody is responsible for.

import type { BoardEncounter } from "@/types/er-live";
import { compareTiles, toTile, type Task, type Tile } from "./board";
import { MINUTE } from "./clock";

export interface GcsReading {
  at: number;
  score: number;
}

export interface ObservedPatient {
  tile: Tile;
  observedMinutes: number;
  /** Latest three, oldest first. */
  gcs: GcsReading[];
}

export interface IncomingPatient {
  tile: Tile;
  /** Work to hand over with the patient. The ER's own stay KPI is not part of it. */
  handover: Task[];
}

export interface ObservationBoard {
  patients: ObservedPatient[];
  incoming: IncomingPatient[];
  census: { total: number; overdue: number; gcsDrops: number; incoming: number };
}

function recentGcs(enc: BoardEncounter): GcsReading[] {
  if (enc.pathway?.kind !== "head_injury") return [];
  return enc.pathway.gcs
    .map((g) => ({ at: Date.parse(g.at), score: g.score }))
    .sort((a, b) => a.at - b.at)
    .slice(-3);
}

export function buildObservation(
  observation: readonly BoardEncounter[],
  inEr: readonly BoardEncounter[],
  now: number
): ObservationBoard {
  const patients = observation
    .map((enc) => ({
      tile: toTile(enc, now),
      observedMinutes: enc.departedAt ? Math.max(0, (now - Date.parse(enc.departedAt)) / MINUTE) : 0,
      gcs: recentGcs(enc),
    }))
    // A falling GCS outranks any late task.
    .sort(
      (a, b) =>
        Number(b.tile.gcsDrop !== null) - Number(a.tile.gcsDrop !== null) ||
        compareTiles(a.tile, b.tile)
    );

  const incoming = inEr
    .filter((enc) => enc.disposition === "observe" && enc.dispositionAt)
    .map((enc) => toTile(enc, now))
    .sort(compareTiles)
    .map((tile) => ({
      tile,
      handover: [...tile.tasks.filter((task) => task.rank !== 2), ...tile.upcoming],
    }));

  return {
    patients,
    incoming,
    census: {
      total: patients.length,
      overdue: patients.filter((p) => p.tile.tasks[0]?.clock.status === "overdue").length,
      gcsDrops: patients.filter((p) => p.tile.gcsDrop).length,
      incoming: incoming.length,
    },
  };
}
