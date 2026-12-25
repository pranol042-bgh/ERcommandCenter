import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBoard, toTile } from "../board";
import { computeStats, percent } from "../stats";
import { at, ms, patient } from "./helpers";

describe("ESI 2 within 120 minutes", () => {
  const esi2 = (over = {}) => patient({ esi: 2, ...over });

  it("warns from 90 minutes and is overdue after 120", () => {
    const status = (m: number) => toTile(esi2(), ms(m)).esi2?.status;
    assert.equal(status(89), "pending");
    assert.equal(status(90), "warning");
    assert.equal(status(120), "warning");
    assert.equal(status(121), "overdue");
  });

  it("applies to ESI 2 only", () => {
    assert.equal(toTile(patient({ esi: 1 }), ms(300)).esi2, null);
    assert.equal(toTile(patient({ esi: 3 }), ms(300)).esi2, null);
  });

  it("counts a patient still waiting past 120 minutes as a miss, but not one still in time", () => {
    const closed = [esi2({ departedAt: at(100) }), esi2({ departedAt: at(130) })];
    const { esi2: tally } = computeStats([esi2(), esi2({ arrivedAt: at(400) })], closed, ms(450));
    assert.deepEqual(tally, { met: 1, total: 3 });
    assert.equal(percent(tally), 33);
  });

  it("stops the clock when the patient reaches observation, not when the move is ordered", () => {
    const ordered = { disposition: "observe" as const, dispositionAt: at(110) };
    const waiting = toTile(esi2(ordered), ms(125));
    assert.equal(waiting.esi2?.status, "overdue");
    assert.equal(waiting.phase, "รอย้ายไป Obs");

    const moved = [esi2({ ...ordered, departedAt: at(118) }), esi2({ ...ordered, departedAt: at(125) })];
    const stats = computeStats([], moved, ms(300));
    assert.deepEqual(stats.esi2, { met: 1, total: 2 });
    assert.equal(stats.esi2ToObservation, 2);
  });

  it("reports no percentage rather than 0% when there is nothing to judge", () => {
    assert.equal(percent({ met: 0, total: 0 }), null);
  });
});

describe("urgency order", () => {
  it("puts overdue antibiotics above an ESI 2 overstay and a late lab", () => {
    const lab = { id: "o", type: "lab" as const, label: "CBC", orderedAt: at(5) };
    const board = buildBoard(
      [
        patient({ id: "lab", bed: "7", orders: [lab] }),
        patient({ id: "stay", bed: "2", esi: 2 }),
        patient({
          id: "sepsis",
          bed: "CPR",
          esi: 1,
          pathway: {
            kind: "sepsis", recognizedAt: at(80), likelihood: "shock",
            lactateAt: at(82), lactateValue: 1, cultureAt: at(83),
          },
        }),
      ],
      ms(145)
    );
    assert.deepEqual(board.queue.map((t) => t.id), ["sepsis", "stay", "lab"]);
  });

  it("does not let a distant guideline deadline hide an ESI 2 overstay", () => {
    const tile = toTile(
      patient({
        esi: 2,
        pathway: { kind: "acs", variant: "nste", ecgAt: at(5), aspirinAt: at(6), troponinSampledAt: at(28), troponinAt: at(50) },
      }),
      ms(125)
    );
    assert.match(tile.tasks[0].action, /^ESI 2/);
    assert.equal(tile.tasks.length, 2);
  });

  it("does not list the same CT twice for a head injury", () => {
    const tile = toTile(
      patient({
        orders: [{ id: "ct", type: "ct", label: "CT brain", orderedAt: at(5) }],
        pathway: { kind: "head_injury", ctUrgency: "within_1h", riskIdentifiedAt: at(5), gcs: [{ at: at(100), score: 14 }] },
      }),
      ms(110)
    );
    assert.equal(tile.tasks.filter((t) => t.action.includes("CT")).length, 1);
  });
});

describe("next step", () => {
  it("shows a STEMI patient's PCI deadline rather than the bed transfer", () => {
    const tile = toTile(
      patient({
        esi: 1,
        disposition: "admit",
        dispositionAt: at(10),
        destination: "Cath lab",
        pathway: { kind: "acs", variant: "stemi", ecgAt: at(3), aspirinAt: at(5), cathCalledAt: at(9) },
      }),
      ms(20)
    );
    assert.equal(tile.tasks.length, 0);
    assert.equal(tile.upcoming[0].action, "ส่ง Primary PCI");
  });
});

describe("nobody disappears", () => {
  it("lists patients with no bed or an unknown bed separately", () => {
    const board = buildBoard([patient({ id: "a", bed: null }), patient({ id: "b", bed: "HALL-3" })], ms(10));
    assert.deepEqual(board.unbedded.map((t) => t.id).sort(), ["a", "b"]);
    assert.equal(board.occupiedBeds, 0);
  });

  it("keeps both patients when a bed is assigned twice", () => {
    const board = buildBoard([patient({ id: "a" }), patient({ id: "b" })], ms(10));
    assert.equal(board.occupants.get("1")?.length, 2);
    assert.equal(board.census.total, 2);
  });

  it("shows an untriaged patient as soon as they register", () => {
    const board = buildBoard([patient({ bed: null, esi: null, triagedAt: null, doctorSeenAt: null })], ms(5));
    assert.equal(board.census.awaitingTriage, 1);
    assert.equal(board.queue[0].tasks[0].action, "คัดกรอง");
    assert.equal(board.queue[0].tasks[0].clock.status, "overdue");
  });
});

describe("ESI 4 seen at the OPD in front of the ER", () => {
  const minor = (over = {}) => patient({ id: "minor", bed: null, esi: 4, doctorSeenAt: null, ...over });

  it("is not asked for a bed or counted in the ER, but is still timed", () => {
    const board = buildBoard([minor(), patient({ id: "er" })], ms(80));
    assert.equal(board.census.total, 1);
    assert.deepEqual(board.unbedded, []);
    assert.deepEqual(board.opd.map((t) => [t.id, t.unplaced]), [["minor", false]]);
    assert.ok(board.queue.some((t) => t.id === "minor" && t.tasks[0].clock.status === "overdue"));
  });

  it("shows up when forgotten there for over 4 hours", () => {
    assert.equal(buildBoard([minor()], ms(239)).census.longStay, 0);
    assert.equal(buildBoard([minor()], ms(241)).census.longStay, 1);
  });

  it("needs a bed at once when re-triaged upward", () => {
    const board = buildBoard([minor({ esi: 2, previousEsi: 4 })], ms(20));
    assert.deepEqual(board.opd, []);
    assert.equal(board.unbedded[0].unplaced, true);
  });

  it("is in the ER like anyone else once given a bed, e.g. for stitches", () => {
    const board = buildBoard([minor({ bed: "OR minor" })], ms(20));
    assert.deepEqual(board.opd, []);
    assert.equal(board.occupiedBeds, 1);
  });

  it("is not assumed before triage", () => {
    const board = buildBoard([minor({ esi: null, triagedAt: null })], ms(2));
    assert.equal(board.tiles[0].unplaced, true);
  });
});

describe("extra beds", () => {
  it("are counted apart from the normal 11", () => {
    const board = buildBoard([patient({ id: "a" }), patient({ id: "b", bed: "เสริม 1" })], ms(10));
    assert.deepEqual([board.occupiedBeds, board.occupiedExtraBeds, board.bedCount], [1, 1, 11]);
  });
});

describe("guideline compliance", () => {
  it("fails the bundle on a single wrong step and ignores steps not yet due at departure", () => {
    const sepsis = (over: object) =>
      patient({
        esi: 1,
        departedAt: at(90),
        pathway: {
          kind: "sepsis", recognizedAt: at(10), likelihood: "shock",
          lactateAt: at(20), lactateValue: 1, cultureAt: at(22), antibioticAt: at(30), ...over,
        },
      });
    const { sepsis: good } = computeStats([], [sepsis({})], ms(600)).pathways;
    assert.deepEqual(good.bundle, { met: 1, total: 1 });
    assert.deepEqual(good.steps.fluid, { met: 0, total: 0 });

    const { sepsis: bad } = computeStats([], [sepsis({ cultureAt: at(31) })], ms(600)).pathways;
    assert.deepEqual(bad.steps.culture, { met: 0, total: 1 });
    assert.deepEqual(bad.bundle, { met: 0, total: 1 });
  });
});
