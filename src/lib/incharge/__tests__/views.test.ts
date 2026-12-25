import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBoard } from "@/lib/live/board";
import { at, patient, T0 } from "@/lib/live/__tests__/helpers";
import { byBed, tilesFor } from "../views";

const now = T0 + 20 * 60_000;
const lab = (id: string) => ({ id, type: "lab" as const, label: id, orderedAt: at(5), completedAt: null });

describe("overview drill-down", () => {
  const encounters = [
    patient({ id: "green", bed: "B1", orders: [lab("CBC")] }),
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
    assert.equal(ids("act").length, board.queue.length);
  });

  it("lists by bed with bedless patients on top", () => {
    const order = byBed(board.tiles).map((tile) => tile.id);
    assert.deepEqual(order.slice(2), ["red", "green"]);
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
    assert.deepEqual(tilesFor("act", open, [], now).map((t) => t.id), ["gcs"]);
    const { key } = open.tiles[0].gcsDrop!;
    const done = buildBoard([falling({ acks: { [key]: at(19) } })], now);
    assert.deepEqual(tilesFor("act", done, [], now), []);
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
