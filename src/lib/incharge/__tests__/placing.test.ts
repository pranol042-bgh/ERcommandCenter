import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBoard } from "@/lib/live/board";
import { patient, T0 } from "@/lib/live/__tests__/helpers";
import type { Placement } from "@/types/er-ops";
import { candidatesFor, freeBeds, undoOf } from "../placing";

const bed = (name: string): Placement => ({ kind: "bed", bed: name });
const now = T0 + 20 * 60_000;

describe("taking a move back", () => {
  it("returns the patient to where they were", () => {
    assert.deepEqual(undoOf(bed("3"), { type: "place", placement: bed("6") }), { type: "place", placement: bed("3") });
    assert.deepEqual(undoOf({ kind: "none" }, { type: "place", placement: bed("6") }), {
      type: "place",
      placement: { kind: "none" },
    });
  });

  it("swaps both patients back", () => {
    assert.deepEqual(
      undoOf(bed("3"), { type: "place", placement: bed("6"), occupant: { id: "other", then: "swap" } }),
      { type: "place", placement: bed("3"), occupant: { id: "other", then: "swap" } }
    );
  });

  it("offers nothing when the other patient was sent elsewhere, or somebody left", () => {
    for (const then of ["none", "left"] as const) {
      assert.equal(undoOf(bed("3"), { type: "place", placement: bed("6"), occupant: { id: "other", then } }), null);
    }
    assert.equal(undoOf(bed("3"), { type: "place", placement: { kind: "left" } }), null);
    assert.equal(undoOf({ kind: "left" }, { type: "place", placement: { kind: "none" } }), null);
  });
});

describe("filling an empty bed", () => {
  const board = buildBoard(
    [
      patient({ id: "esi3", bed: null, esi: 3 }),
      patient({ id: "esi2", bed: null, esi: 2 }),
      patient({ id: "chair", bed: null, esi: 2, ops: { placement: { kind: "waiting" } } }),
      patient({ id: "extra", bed: "เสริม 1", esi: 3 }),
      patient({ id: "minor", bed: null, esi: 4 }),
      patient({ id: "settled", bed: "1", esi: 2 }),
    ],
    now
  );
  const ids = (name: string) =>
    Object.values(candidatesFor(name, board)).map((tiles) => tiles.map((tile) => tile.id));

  it("offers patients without a bed first, the ones it is meant for on top", () => {
    assert.deepEqual(ids("7"), [["esi3", "esi2"], ["extra"], ["chair"], ["minor"]]);
    assert.equal(ids("2")[0][0], "esi2");
  });

  it("does not offer one extra bed to a patient on the other", () => {
    assert.deepEqual(ids("เสริม 2")[1], []);
  });

  it("counts extra beds apart", () => {
    const { regular, extra } = freeBeds(board);
    assert.equal(regular.length, 10);
    assert.deepEqual(extra, ["เสริม 2"]);
  });
});
