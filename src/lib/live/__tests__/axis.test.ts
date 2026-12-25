import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { axisPosition, layoutAxis, type AxisItem, type AxisSize } from "../axis";

const AXIS: AxisSize = { width: 46, maxMinutes: 180, limitMinutes: 120, lanes: 3, gap: 0.25 };
const LIMIT = axisPosition(120, AXIS);
const item = (id: string, minutes: number, width = 5): AxisItem => ({ id, minutes, overdue: minutes > 120, width });

function check(items: AxisItem[]) {
  const { placed, hidden } = layoutAxis(items, AXIS);
  assert.equal(placed.size + hidden, items.length);
  const boxes = items.flatMap((i) => {
    const at = placed.get(i.id);
    return at ? [{ ...i, ...at, right: at.left + i.width }] : [];
  });
  for (const box of boxes) {
    assert.ok(box.left >= 0 && box.right <= AXIS.width, `${box.id} is outside the axis`);
    assert.ok(box.overdue ? box.left >= LIMIT : box.right <= LIMIT, `${box.id} is across the limit`);
    for (const other of boxes) {
      if (other.id === box.id || other.lane !== box.lane) continue;
      assert.ok(other.left >= box.right || box.left >= other.right, `${box.id} overlaps ${other.id}`);
    }
  }
  return { placed, hidden };
}

describe("ESI 2 time axis", () => {
  it("keeps a long name that has just arrived inside the axis", () => {
    assert.equal(check([item("OR minor", 8, 8.5)]).placed.get("OR minor")?.left, 0);
  });

  it("puts a lone label at its own time", () => {
    assert.equal(check([item("a", 60)]).placed.get("a")?.left, axisPosition(60, AXIS) - 2.5);
  });

  it("shows everyone when several arrive together", () => {
    assert.equal(check([88, 90, 91, 93, 95, 97].map((m, i) => item(`p${i}`, m))).hidden, 0);
  });

  it("keeps 1:59 and 2:01 on their own side of the limit", () => {
    check([item("before", 119), item("after", 121)]);
  });

  it("never overlaps in a crowd, and leaves out the shortest stays first", () => {
    const crowd = Array.from({ length: 40 }, (_, i) => item(`p${i}`, i * 7, i % 5 === 0 ? 8.5 : 5));
    const { placed, hidden } = check(crowd);
    assert.ok(hidden > 0);
    assert.ok(placed.has("p39"));
  });
});
