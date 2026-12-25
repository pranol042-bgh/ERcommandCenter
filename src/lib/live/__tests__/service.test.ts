import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { encounterSchema } from "@/types/er-live";
import { isValidIsoDate } from "@/lib/format";
import { BED_ZONES, EXTRA_CELL, FLOOR_PLAN, WAITING_CELL } from "@/config/er-live.config";
import { BED_IDS, PLAN_CELLS, placeName } from "../beds";
import { maskName } from "../privacy";
import { LiveService } from "../service";
import { getLiveSource } from "../sources";
import { simulatedFeed } from "../sources/simulated";
import type { LiveFeed, LiveSource } from "../sources/types";
import { at, T0 } from "./helpers";

const quiet = () => mock.method(console, "error", () => {});

function source(fetch: () => Promise<LiveFeed>): () => LiveSource {
  return () => ({ simulated: false, fetch });
}

describe("LiveService", () => {
  const row = { id: "1", name: "นายสมชาย ใจดี", hn: "650012841", arrivedAt: at(0) };

  it("never sends a full name or HN to the browser", async () => {
    const service = new LiveService(
      source(async () => ({ observedAt: at(1), active: [row], closed: [] })),
      () => new Date(T0)
    );
    const json = JSON.stringify(await service.current());
    assert.ok(!json.includes("สมชาย") && !json.includes("ใจดี") && !json.includes("650012841"));
    assert.ok(json.includes("2841"));
  });

  it("keeps good rows and reports how many were rejected", async () => {
    const errors = quiet();
    const service = new LiveService(
      source(async () => ({ observedAt: at(1), active: [row, { id: "2", arrivedAt: "yesterday" }], closed: [] })),
      () => new Date(T0)
    );
    const snapshot = await service.current();
    errors.mock.restore();
    assert.equal(snapshot.encounters.length, 1);
    assert.equal(snapshot.rejected, 1);
  });

  it("takes a patient who moved to observation off the board but keeps them in the KPI", async () => {
    const moved = { ...row, esi: 2, disposition: "observe", departedAt: at(100) };
    const service = new LiveService(
      source(async () => ({
        observedAt: at(1500),
        active: [
          { ...row, id: "still here", arrivedAt: at(1490) },
          { ...moved, id: "moved today" },
          { ...moved, id: "moved over 24 h ago", departedAt: at(50) },
        ],
        closed: [],
      })),
      () => new Date(T0 + 1500 * 60_000)
    );
    const { encounters, stats } = await service.current();
    assert.deepEqual(encounters.map((e) => e.id), ["still here"]);
    assert.deepEqual(stats.esi2, { met: 1, total: 1 });
    assert.equal(stats.esi2ToObservation, 1);
  });

  it("keeps the last patients on failure, with their original data time", async () => {
    const errors = quiet();
    let fail = false;
    const service = new LiveService(
      source(async () => {
        if (fail) throw new Error("down");
        return { observedAt: at(1), active: [row], closed: [] };
      }),
      () => new Date(T0)
    );
    await service.refresh();
    fail = true;
    const snapshot = await service.refresh();
    errors.mock.restore();
    assert.equal(snapshot.source.status, "error");
    assert.equal(snapshot.source.observedAt, at(1));
    assert.equal(snapshot.encounters.length, 1);
  });

  it("says it has no data instead of showing an empty ER when it never connected", async () => {
    const errors = quiet();
    const service = new LiveService(source(async () => Promise.reject(new Error("down"))));
    const snapshot = await service.current();
    errors.mock.restore();
    assert.equal(snapshot.source.observedAt, null);
  });

  it("asks the source once for simultaneous readers", async () => {
    let calls = 0;
    const service = new LiveService(
      source(async () => {
        calls += 1;
        return { observedAt: at(1), active: [], closed: [] };
      })
    );
    await Promise.all([service.current(), service.current(), service.current()]);
    assert.equal(calls, 1);
  });
});

describe("source selection", () => {
  it("refuses an unknown name rather than falling back to made-up patients", () => {
    process.env.ER_LIVE_SOURCE = "imd";
    assert.throws(() => getLiveSource(), /Unknown ER_LIVE_SOURCE/);
    delete process.env.ER_LIVE_SOURCE;
  });
});

describe("maskName", () => {
  it("drops the title and hides the rest, keeping Thai vowels attached", () => {
    assert.equal(maskName("นายสมชาย ใจดี"), "สม*** ใ.");
    assert.equal(maskName("เด็กหญิงณิชา บุญรอด"), "ณิช*** บุ.");
    assert.equal(maskName(null), "ไม่ทราบชื่อ");
    assert.equal(maskName("  "), "ไม่ทราบชื่อ");
  });
});

describe("simulator", () => {
  it("produces valid rows with no future events at every minute of the loop", () => {
    for (let minute = 0; minute < 30; minute += 1) {
      const now = new Date(T0 + minute * 60_000);
      const feed = simulatedFeed(now);
      for (const row of [...feed.active, ...feed.closed]) {
        const parsed = encounterSchema.parse(row);
        assert.ok(Date.parse(parsed.arrivedAt) <= now.getTime());
        assert.ok(!parsed.departedAt || Date.parse(parsed.departedAt) <= now.getTime());
      }
    }
  });

  it("never puts two patients on one bed, or anyone on a bed that does not exist", () => {
    for (let minute = 0; minute < 30; minute += 1) {
      const { demoPlacements = {} } = simulatedFeed(new Date(T0 + minute * 60_000));
      const beds = Object.values(demoPlacements).flatMap((p) => (p.kind === "bed" ? [p.bed] : []));
      assert.equal(new Set(beds).size, beds.length, `minute ${minute}`);
      assert.deepEqual(beds.filter((bed) => !BED_IDS.includes(bed)), []);
    }
  });
});

describe("bed layout", () => {
  it("matches what the hospital gave: 11 beds and 2 extra", () => {
    const count = (extra: boolean) =>
      BED_ZONES.filter((zone) => Boolean(zone.extra) === extra).flatMap((zone) => zone.beds).length;
    assert.equal(count(false), 11);
    assert.equal(count(true), 2);
    assert.equal(new Set(BED_IDS).size, 13);
    assert.deepEqual(["CPR", "3", "เสริม 1"].map(placeName), ["ห้อง CPR", "เตียง 3", "เตียงเสริม 1"]);
  });

  it("has every bed on the floor plan, once, in a solid block", () => {
    const names = PLAN_CELLS.map((cell) => cell.name);
    const regular = BED_ZONES.filter((zone) => !zone.extra).flatMap((zone) => zone.beds);
    assert.deepEqual([...names].sort(), [...regular, EXTRA_CELL, WAITING_CELL].sort());
    const size = ({ area }: { area: string }) => {
      const [top, left, bottom, right] = area.split(" / ").map(Number);
      return (bottom - top) * (right - left);
    };
    assert.equal(PLAN_CELLS.reduce((sum, cell) => sum + size(cell), 0), FLOOR_PLAN.flat().length);
  });
});

describe("isValidIsoDate", () => {
  it("rejects dates that do not exist", () => {
    assert.equal(isValidIsoDate("2026-02-31"), false);
    assert.equal(isValidIsoDate("2026-02-28"), true);
    assert.equal(isValidIsoDate("garbage"), false);
  });
});
