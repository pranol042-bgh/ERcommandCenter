import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBoard } from "@/lib/live/board";
import { patient, T0 } from "@/lib/live/__tests__/helpers";
import type { Placement } from "@/types/er-ops";
import { candidatesFor, freeBeds, positionsAfter, undoOf, type PlaceCommand } from "../placing";

const bed = (name: string): Placement => ({ kind: "bed", bed: name });
const now = T0 + 20 * 60_000;

describe("taking a move back", () => {
  const move = (placement: Placement, occupant?: PlaceCommand["occupant"]): PlaceCommand => ({ type: "place", placement, occupant });

  it("returns the patient to where they were", () => {
    for (const before of [bed("3"), { kind: "none" }, { kind: "waiting" }] as Placement[]) {
      const [step, ...rest] = undoOf("me", before, move(bed("6")))!;
      assert.deepEqual([step.id, step.command.placement, rest], ["me", before, []]);
    }
  });

  it("swaps both patients back in one command", () => {
    const swap = move(bed("6"), { id: "other", then: "swap" });
    assert.deepEqual(undoOf("me", bed("3"), swap), [
      { id: "me", command: { type: "place", placement: bed("3"), occupant: { id: "other", then: "swap" } } },
    ]);
    assert.deepEqual(positionsAfter("me", bed("3"), swap), [["me", bed("6")], ["other", bed("3")]]);
  });

  it("clears the bed before putting back whoever was sent away from it", () => {
    for (const then of ["none", "left"] as const) {
      const sent = move(bed("6"), { id: "other", then });
      const steps = undoOf("me", { kind: "none" }, sent)!;
      assert.deepEqual(steps.map(({ id, command }) => [id, command.placement]), [["me", { kind: "none" }], ["other", bed("6")]]);
      assert.deepEqual(positionsAfter("me", { kind: "none" }, sent)[1], ["other", { kind: then }]);
    }
  });

  it("never marks anybody as gone", () => {
    assert.equal(undoOf("me", bed("3"), move({ kind: "left" })), null);
    assert.equal(undoOf("me", { kind: "left" }, move({ kind: "none" })), null);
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
