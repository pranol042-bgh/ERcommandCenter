import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { EncounterInput } from "@/types/er-live";
import { evaluatePathway, gcsDrop, neuroObsInterval } from "../pathways";
import { at, ms, patient } from "./helpers";

type PathwayInput = NonNullable<EncounterInput["pathway"]>;

function step(pathway: PathwayInput, key: string, nowMinutes: number, over: Partial<EncounterInput> = {}) {
  const found = evaluatePathway(patient({ pathway, ...over }), ms(nowMinutes)).find((s) => s.key === key);
  assert.ok(found, `step ${key} missing`);
  return found;
}

describe("ACS", () => {
  it("wants an ECG within 10 minutes of arrival", () => {
    assert.equal(step({ kind: "acs" }, "ecg", 5).clock?.status, "pending");
    assert.equal(step({ kind: "acs" }, "ecg", 8).clock?.status, "warning");
    assert.equal(step({ kind: "acs" }, "ecg", 11).clock?.status, "overdue");
    assert.equal(step({ kind: "acs", ecgAt: at(10) }, "ecg", 60).clock?.status, "met");
    assert.equal(step({ kind: "acs", ecgAt: at(11) }, "ecg", 60).clock?.status, "late");
  });

  it("accepts an ECG done before arrival", () => {
    const { clock } = step({ kind: "acs", ecgAt: at(-12) }, "ecg", 1);
    assert.equal(clock?.status, "met");
    assert.equal(clock?.elapsedMinutes, 0);
  });

  it("never asks a STEMI patient to wait for troponin", () => {
    const stemi: PathwayInput = { kind: "acs", variant: "stemi", ecgAt: at(4), troponinSampledAt: at(6) };
    assert.equal(step(stemi, "troponin", 200).clock, null);
    assert.equal(step(stemi, "troponin_repeat", 200).clock, null);
  });

  it("uses the reperfusion target of the chosen strategy", () => {
    const target = (reperfusion: "ppci" | "transfer_pci" | "fibrinolysis") =>
      step({ kind: "acs", variant: "stemi", reperfusion }, "reperfusion", 5).clock?.targetMinutes;
    assert.equal(target("ppci"), 90);
    assert.equal(target("transfer_pci"), 120);
    assert.equal(target("fibrinolysis"), 30);
  });

  it("does not track reperfusion without ST elevation", () => {
    assert.equal(step({ kind: "acs", variant: "nste" }, "reperfusion", 200).clock, null);
  });
});

describe("Sepsis", () => {
  const sepsis = (over: object): PathwayInput => ({
    kind: "sepsis",
    recognizedAt: at(10),
    likelihood: "probable",
    ...over,
  });

  it("gives 1 hour for antibiotics when shock or probable, 3 hours when only possible", () => {
    assert.equal(step(sepsis({ likelihood: "shock" }), "antibiotic", 71).clock?.status, "overdue");
    assert.equal(step(sepsis({}), "antibiotic", 71).clock?.status, "overdue");
    assert.equal(step(sepsis({ likelihood: "possible" }), "antibiotic", 71).clock?.status, "pending");
    assert.equal(step(sepsis({ likelihood: "possible" }), "antibiotic", 191).clock?.status, "overdue");
  });

  it("counts from recognition, not arrival", () => {
    assert.equal(step(sepsis({}), "antibiotic", 65).clock?.elapsedMinutes, 55);
  });

  it("flags a culture drawn after antibiotics even when both were quick", () => {
    const wrong = step(sepsis({ antibioticAt: at(20), cultureAt: at(25) }), "culture", 60);
    assert.equal(wrong.clock?.status, "met");
    assert.ok(wrong.violation);
    assert.equal(step(sepsis({ antibioticAt: at(25), cultureAt: at(20) }), "culture", 60).violation, undefined);
  });

  it("asks for 30 mL/kg only with shock, hypotension or lactate of 4 or more", () => {
    assert.equal(step(sepsis({}), "fluid", 30).clock, null);
    assert.equal(step(sepsis({ lactateAt: at(15), lactateValue: 3.9 }), "fluid", 30).clock, null);
    assert.ok(step(sepsis({ lactateAt: at(15), lactateValue: 4 }), "fluid", 30).clock);
    assert.ok(step(sepsis({ hypotension: true }), "fluid", 30).clock);
    assert.ok(step(sepsis({ likelihood: "shock" }), "fluid", 30).clock);
  });

  it("respects a physician's decision to defer the fluid bolus", () => {
    assert.equal(step(sepsis({ likelihood: "shock", fluidDeferred: true }), "fluid", 300).clock, null);
  });

  it("repeats lactate only when the first was above 2", () => {
    assert.equal(step(sepsis({ lactateAt: at(15), lactateValue: 2 }), "lactate_repeat", 30).clock, null);
    assert.ok(step(sepsis({ lactateAt: at(15), lactateValue: 2.1 }), "lactate_repeat", 30).clock);
  });
});

describe("Head injury", () => {
  const head = (over: object): PathwayInput => ({ kind: "head_injury", ctUrgency: "within_1h", ...over });

  it("runs the 1-hour CT clock from the risk factor being identified", () => {
    const p = head({ injuredAt: at(-200), riskIdentifiedAt: at(20) });
    assert.equal(step(p, "ct", 79).clock?.status, "warning");
    assert.equal(step(p, "ct", 81).clock?.status, "overdue");
  });

  it("runs the 8-hour CT clock from the injury", () => {
    const p = head({ ctUrgency: "within_8h", injuredAt: at(-60), riskIdentifiedAt: at(5) });
    assert.equal(step(p, "ct", 0).clock?.dueAt, ms(420));
  });

  it("falls back to 1 hour when arrival is over 8 hours after injury, or the time is unknown", () => {
    const late = head({ ctUrgency: "within_8h", injuredAt: at(-500), riskIdentifiedAt: at(5) });
    const unknown = head({ ctUrgency: "within_8h", riskIdentifiedAt: at(5) });
    assert.equal(step(late, "ct", 10).clock?.dueAt, ms(65));
    assert.equal(step(unknown, "ct", 10).clock?.dueAt, ms(65));
  });

  it("tracks no CT when none is indicated", () => {
    assert.equal(step(head({ ctUrgency: "none" }), "ct", 500).clock, null);
  });

  it("follows the NICE observation schedule", () => {
    const readings = (pairs: [number, number][]) => pairs.map(([m, score]) => ({ at: ms(m), score }));
    const interval = (pairs: [number, number][]) => neuroObsInterval(readings(pairs), pairs.length - 1);
    assert.equal(interval([[0, 14]]), 30);
    assert.equal(interval([[0, 15]]), 30);
    assert.equal(interval([[0, 15], [120, 15]]), 60);
    assert.equal(interval([[0, 15], [360, 15]]), 120);
    // A drop restarts everything, including after recovery to 15.
    assert.equal(interval([[0, 15], [360, 15], [480, 14]]), 30);
    assert.equal(interval([[0, 15], [360, 15], [480, 14], [510, 15]]), 30);
  });

  it("remembers a missed observation round", () => {
    const gcs = (second: number) => ({ gcs: [{ at: at(3), score: 14 }, { at: at(second), score: 14 }] });
    assert.equal(step(head(gcs(37)), "neuro_obs", 40).violation, undefined);
    assert.ok(step(head(gcs(39)), "neuro_obs", 40).violation);
  });

  it("flags a GCS below the best so far, whatever order the readings arrive in", () => {
    const drop = (pairs: [number, number][]) =>
      gcsDrop(patient({ pathway: head({ gcs: pairs.map(([m, score]) => ({ at: at(m), score })) }) }));
    assert.deepEqual(drop([[65, 13], [5, 15], [35, 15]]), { from: 15, to: 13 });
    assert.equal(drop([[5, 13], [35, 14], [65, 14]]), null);
    assert.equal(drop([]), null);
  });

  it("asks for neurosurgery only after a positive CT report", () => {
    assert.equal(step(head({ ctAt: at(20), ctReportAt: at(40) }), "neurosurgery", 60).clock, null);
    assert.ok(step(head({ ctAt: at(20), ctReportAt: at(40), ctPositive: true }), "neurosurgery", 60).clock);
  });
});
