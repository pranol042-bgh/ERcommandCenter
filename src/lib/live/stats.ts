import { NEURO_OBS, TARGETS } from "@/config/er-live.config";
import type { PathwayKind, SlaKey, Stats24h, Tally } from "@/types/er-live";
import { runClock, verdict } from "./clock";
import {
  evaluatePathway,
  PATHWAY_COLUMNS,
  type ClinicalEncounter,
  type StepResult,
} from "./pathways";
import { slaClocks } from "./sla";

const empty = (): Tally => ({ met: 0, total: 0 });

function add(tally: Tally, passed: boolean | null): void {
  if (passed === null) return;
  tally.total += 1;
  if (passed) tally.met += 1;
}

export function percent(tally: Tally): number | null {
  return tally.total === 0 ? null : Math.round((tally.met / tally.total) * 100);
}

function stepVerdict(step: StepResult, isClosed: boolean): boolean | null {
  if (!step.clock) return null;
  if (step.violation) return false;
  if (step.recurring) {
    if (step.clock.remainingMinutes < -NEURO_OBS.graceMinutes) return false;
    // Up to date when the patient left: every round was kept.
    return isClosed ? true : null;
  }
  return verdict(step.clock.status);
}

/**
 * Compliance over the last 24 hours. Patients still in the ER who have already
 * missed a target count as misses now; otherwise the percentage would look
 * better the longer a late patient stays.
 */
export function computeStats(
  active: readonly ClinicalEncounter[],
  closed: readonly ClinicalEncounter[],
  now: number
): Stats24h {
  const sla: Record<SlaKey, Tally> = {
    triage: empty(),
    doctor: empty(),
    ecg: empty(),
    lab: empty(),
    xray: empty(),
    ct: empty(),
    consult: empty(),
    boarding: empty(),
  };
  const pathwayTally = (kind: PathwayKind) => ({
    steps: Object.fromEntries(PATHWAY_COLUMNS[kind].map((c) => [c.key, empty()])),
    bundle: empty(),
  });
  const stats: Stats24h = {
    esi2: empty(),
    esi2ToObservation: 0,
    sla,
    pathways: {
      acs: pathwayTally("acs"),
      sepsis: pathwayTally("sepsis"),
      head_injury: pathwayTally("head_injury"),
    },
  };

  const tallyOne = (enc: ClinicalEncounter, at: number, isClosed: boolean) => {
    if (enc.esi === 2) {
      const stay = runClock(enc.arrivedAt, enc.departedAt, TARGETS.esi2Stay.minutes, at);
      add(stats.esi2, verdict(stay.status));
      if (isClosed && enc.disposition === "observe") stats.esi2ToObservation += 1;
    }
    for (const { key, clock } of slaClocks(enc, at)) add(sla[key], verdict(clock.status));

    if (!enc.pathway) return;
    const group = stats.pathways[enc.pathway.kind];
    const results = evaluatePathway(enc, at).map((step) => {
      const passed = stepVerdict(step, isClosed);
      add(group.steps[step.key], passed);
      return passed;
    });
    const failed = results.includes(false);
    // The bundle is decided once the patient has left, or as soon as one step fails.
    if (failed || (isClosed && results.includes(true))) add(group.bundle, !failed);
  };

  for (const enc of active) tallyOne(enc, now, false);
  // A closed visit is judged as of departure: steps not yet due then do not count.
  for (const enc of closed) {
    tallyOne(enc, enc.departedAt ? Date.parse(enc.departedAt) : now, true);
  }
  return stats;
}
