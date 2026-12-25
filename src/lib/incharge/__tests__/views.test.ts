import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBoard, isLate } from "@/lib/live/board";
import { at, patient, T0 } from "@/lib/live/__tests__/helpers";
import { followUps, inFixedOrder, isUnfollowed, leadingTask, nextUp, pendingIn, tilesFor } from "../views";

const now = T0 + 20 * 60_000;
const lab = (id: string) => ({ id, type: "lab" as const, label: id, orderedAt: at(5), completedAt: null });

describe("overview drill-down", () => {
  const encounters = [
    patient({ id: "green", bed: "7", orders: [lab("CBC")] }),
    patient({ id: "nowhere", bed: null }),
    patient({ id: "red", bed: "CPR", orders: [lab("CBC"), lab("Lactate")] }),
    patient({ id: "chair", bed: null, ops: { placement: { kind: "waiting" } } }),
  ];
  const board = buildBoard(encounters, now);
  const ids = (view: Parameters<typeof tilesFor>[0]) =>
    tilesFor(view, board, encounters, now).map((tile) => tile.id).sort();

  it("opens exactly the patients behind each number", () => {
    assert.equal(ids("all").length, board.census.total);
    assert.deepEqual(ids("unplaced"), ["nowhere"]);
    assert.deepEqual(ids("sla:lab"), ["green", "red"]);
    assert.equal(ids("late").length + ids("near").length, board.queue.length);
    assert.deepEqual(ids("unbedded"), ["chair", "nowhere"]);
  });

  it("finds a patient forgotten at the OPD in front of the ER", () => {
    const later = T0 + 300 * 60_000;
    const forgotten = [patient({ id: "opd", bed: null, esi: 4 })];
    const late = buildBoard(forgotten, later);
    const found = (view: "all" | "opd" | "long_stay") => tilesFor(view, late, forgotten, later).length;
    assert.deepEqual([found("all"), found("opd"), found("long_stay")], [0, 1, 1]);
  });

  it("shows the clock of the number that was pressed, not the patient's most urgent one", () => {
    const enc = patient({
      id: "two",
      orders: [
        { ...lab("CBC"), orderedAt: at(5) },
        { id: "film", type: "xray" as const, label: "CXR", orderedAt: at(10), completedAt: null },
      ],
    });
    const later = T0 + 80 * 60_000;
    const [tile] = buildBoard([enc], later).tiles;
    assert.equal(pendingIn("sla:lab", tile, enc, later)?.action, "ตามผล CBC");
    assert.equal(pendingIn("sla:xray", tile, enc, later)?.action, "ตามผล CXR");
    assert.equal(pendingIn("sla:ct", tile, enc, later), null);
  });
});

describe("following up", () => {
  const falling = (ops = {}) =>
    patient({
      id: "gcs",
      pathway: {
        kind: "head_injury",
        injuredAt: at(0),
        ctUrgency: "none",
        gcs: [
          { at: at(5), score: 15 },
          { at: at(18), score: 13 },
        ],
      } as never,
      ops,
    });
  const late = (ops = {}) => patient({ id: "late", orders: [lab("CBC")], ops });
  const later = T0 + 70 * 60_000;

  it("keeps a falling GCS on the list until somebody follows it up", () => {
    const open = buildBoard([falling()], now);
    assert.deepEqual(open.queue.map((t) => t.id), ["gcs"]);
    const { key } = open.tiles[0].gcsDrop!;
    const done = buildBoard([falling({ acks: { [key]: at(19) } })], now);
    assert.deepEqual(done.queue, []);
  });

  it("puts a falling GCS before every clock, and counts it as late although it has none", () => {
    const board = buildBoard([late(), falling()], later);
    assert.equal(board.queue[0].id, "gcs");
    assert.ok(isLate(board.tiles.find((t) => t.id === "gcs")!));
  });

  it("orders falling GCS by how sick the patient is, not by when it was noticed", () => {
    const fell = (id: string, esi: 1 | 2, from: number, to: number) => {
      const enc = falling();
      return { ...enc, id, esi, pathway: { ...enc.pathway!, gcs: [{ at: at(5), score: from }, { at: at(18), score: to }] } } as typeof enc;
    };
    const board = buildBoard([fell("mild", 2, 15, 14), fell("deep", 2, 15, 9), fell("worst", 1, 9, 8)], now);
    assert.deepEqual(board.queue.map((t) => t.id), ["worst", "deep", "mild"]);
  });

  it("stays unfollowed until every overdue task has been taken on", () => {
    const orders = [lab("CBC"), lab("Lactate")];
    const at70 = (acks: Record<string, string>) =>
      buildBoard([patient({ id: "p", orders, ops: { acks } })], later).tiles[0];
    const [first, second] = at70({}).tasks;
    assert.equal(isUnfollowed(at70({ [first.key]: at(69) })), true);
    assert.equal(isUnfollowed(at70({ [first.key]: at(69), [second.key]: at(69) })), false);
  });

  it("does not stop the clock, but lets untouched work of the same urgency go first", () => {
    const [task] = buildBoard([late()], later).queue[0].tasks;
    const handled = late({ acks: { [task.key]: at(69) } });
    const other = patient({ id: "other", orders: [{ ...lab("X"), orderedAt: at(8) }] });
    const board = buildBoard([handled, other], later);
    assert.deepEqual(board.queue.map((t) => t.id), ["other", "late"]);
    assert.equal(board.queue[1].tasks[0].clock.status, "overdue");
    assert.equal(board.sla.lab.overdue, 2);
  });
});

describe("what the nurse acts on", () => {
  const admitted = (acks: Record<string, string> = {}) =>
    patient({
      id: "admitted",
      bed: "6",
      esi: 2,
      doctorSeenAt: at(10),
      dispositionAt: at(30),
      disposition: "admit" as const,
      destination: "Med ชาย",
      ops: { acks },
    });
  const later = T0 + 125 * 60_000;

  it("asks for one call to the ward, not one for each clock, and records both", () => {
    const tile = buildBoard([admitted()], later).tiles[0];
    assert.equal(tile.tasks.length, 2);
    const [row, ...rest] = followUps(tile);
    assert.deepEqual(rest, []);
    assert.equal(row.action, "ย้ายขึ้น Med ชาย");
    assert.equal(row.stay?.status, "overdue");
    assert.equal(row.ackedAt, null);

    const acks = Object.fromEntries(row.tasks.map(({ key }) => [key, at(124)]));
    const done = buildBoard([admitted(acks)], later).tiles[0];
    assert.equal(followUps(done)[0].ackedAt, at(124));
    assert.equal(isUnfollowed(done), false);
  });

  it("keeps work inside the ER apart from the ESI 2 clock", () => {
    const enc = patient({ id: "own", bed: "6", esi: 2, triagedAt: at(1) });
    const tile = buildBoard([enc], later).tiles[0];
    assert.equal(followUps(tile).length, tile.tasks.length);
  });

  it("does not let the ESI 2 clock hide a task that is due sooner", () => {
    const orders = [{ ...lab("CBC"), orderedAt: at(45) }];
    const enc = patient({ id: "p", bed: "6", esi: 2, triagedAt: at(1), doctorSeenAt: at(5), orders });
    const near = buildBoard([enc], T0 + 98 * 60_000).tiles[0];
    assert.equal(near.tasks[0].rank, 2);
    assert.equal(leadingTask(near)?.action, "ตามผล CBC");
    const over = buildBoard([enc], later).tiles[0];
    assert.equal(leadingTask(over)?.rank, 2);
  });

  it("leads with an ESI 1 patient nobody has put on a bed, even before anything is due", () => {
    const board = buildBoard([admitted(), patient({ id: "lost", bed: null, esi: 1, triagedAt: at(124), arrivedAt: at(124) })], later);
    assert.deepEqual(nextUp(board).map((t) => t.id), ["lost", "admitted"]);
  });

  it("keeps cards in place when only their clocks change", () => {
    const people = [
      patient({ id: "a", bed: null, esi: 3, arrivedAt: at(0) }),
      patient({ id: "b", bed: null, esi: 3, arrivedAt: at(5), orders: [lab("CBC")] }),
      patient({ id: "c", bed: null, esi: 2, arrivedAt: at(9) }),
    ];
    for (const minutes of [20, 66, 125]) {
      const { unbedded } = buildBoard(people, T0 + minutes * 60_000);
      assert.deepEqual(inFixedOrder(unbedded).map((t) => t.id), ["c", "a", "b"]);
    }
  });
});
