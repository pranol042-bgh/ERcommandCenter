import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { EncounterInput } from "@/types/er-live";
import { buildObservation } from "../observation";
import { at, ms, patient } from "./helpers";

const observed = (over: Partial<EncounterInput> = {}) =>
  patient({ disposition: "observe", dispositionAt: at(60), departedAt: at(70), bed: "O1", ...over });

const headInjury = (gcs: [number, number][]): EncounterInput["pathway"] => ({
  kind: "head_injury",
  ctUrgency: "none",
  gcs: gcs.map(([minute, score]) => ({ at: at(minute), score })),
});

describe("observation screen", () => {
  it("keeps the GCS rounds running after the patient leaves the ER", () => {
    const enc = observed({ pathway: headInjury([[5, 14], [35, 14], [65, 14]]) });
    const [row] = buildObservation([enc], [], ms(100)).patients;
    assert.equal(row.observedMinutes, 30);
    assert.equal(row.tile.tasks[0].action, "ประเมิน GCS ซ้ำ");
    assert.equal(row.tile.tasks[0].clock.status, "overdue");
  });

  it("stops the ESI 2 clock at the move, so the unit is not chased for the ER's KPI", () => {
    const [row] = buildObservation([observed({ esi: 2 })], [], ms(300)).patients;
    assert.deepEqual(row.tile.tasks, []);
    assert.equal(row.tile.phase, "สังเกตอาการ");
  });

  it("puts a falling GCS above a late lab, whatever order the readings arrive in", () => {
    const lateLab = observed({
      id: "late lab",
      orders: [{ id: "1", type: "lab", label: "CBC", orderedAt: at(10) }],
    });
    const falling = observed({ id: "falling", pathway: headInjury([[95, 13], [5, 15], [35, 15], [65, 15]]) });
    const { patients, census } = buildObservation([lateLab, falling], [], ms(100));
    assert.deepEqual(patients.map((p) => p.tile.id), ["falling", "late lab"]);
    assert.deepEqual(patients[0].tile.gcsDrop, { from: 15, to: 13 });
    assert.deepEqual(patients[0].gcs.map((g) => g.score), [15, 15, 13]);
    assert.deepEqual(census, { total: 2, overdue: 1, gcsDrops: 1, incoming: 0 });
  });

  it("does not flag a GCS that is stable or improving", () => {
    const enc = observed({ pathway: headInjury([[5, 13], [35, 14], [65, 14]]) });
    assert.equal(buildObservation([enc], [], ms(70)).patients[0].tile.gcsDrop, null);
  });

  it("lists patients ordered to observation, with the work to hand over", () => {
    const coming = patient({
      id: "coming",
      esi: 2,
      disposition: "observe",
      dispositionAt: at(100),
      pathway: headInjury([[5, 15], [35, 15], [65, 15], [95, 15]]),
      orders: [{ id: "1", type: "consult", label: "ศัลย์", orderedAt: at(98) }],
    });
    const { incoming } = buildObservation([], [coming, patient({ id: "staying" })], ms(105));
    assert.deepEqual(incoming.map((p) => p.tile.id), ["coming"]);
    assert.deepEqual(incoming[0].handover.map((t) => t.action), ["ประเมิน GCS ซ้ำ", "ตาม ศัลย์"]);
  });
});
