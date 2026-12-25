import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it, mock } from "node:test";
import type { CaseEvent } from "@/types/er-ops";
import { createOpsStore, OpsStore } from "../ops-store";

const NOW = Date.parse("2026-12-25T10:00:00Z");
const dir = mkdtempSync(join(tmpdir(), "er-ops-"));
after(() => rmSync(dir, { recursive: true }));

const placed = (caseId: string, bed: string, at = "2026-12-25T09:00:00.000Z"): CaseEvent => ({
  at,
  by: "ทดสอบ",
  caseId,
  op: { type: "place", placement: { kind: "bed", bed } },
});

describe("OpsStore", () => {
  it("still knows every bed after a restart", () => {
    const file = join(dir, "restart", "log.jsonl");
    const store = new OpsStore(file, NOW);
    store.append([placed("a", "A1")]);
    store.append([placed("a", "A3"), placed("b", "A1")]);

    const restarted = new OpsStore(file, NOW);
    assert.deepEqual(restarted.get("a").placement, { kind: "bed", bed: "A3" });
    assert.deepEqual(restarted.get("b").placement, { kind: "bed", bed: "A1" });
    assert.equal(restarted.get("a").history.length, 2);
  });

  it("loses only the line cut short by a power failure", () => {
    const quiet = mock.method(console, "error", () => {});
    const file = join(dir, "cut.jsonl");
    new OpsStore(file, NOW).append([placed("a", "A1")]);
    appendFileSync(file, '{"at":"2026-12-25T09:01:00.000Z","by":"ทด');
    new OpsStore(file, NOW).append([placed("b", "A2")]);

    const store = new OpsStore(file, NOW);
    quiet.mock.restore();
    assert.deepEqual(store.get("a").placement, { kind: "bed", bed: "A1" });
    assert.deepEqual(store.get("b").placement, { kind: "bed", bed: "A2" });
  });

  it("changes nothing on screen when the disk refuses", () => {
    const blocked = join(dir, "blocked");
    writeFileSync(blocked, "");
    const store = new OpsStore(null);
    Object.assign(store, { file: join(blocked, "log.jsonl") });
    assert.throws(() => store.append([placed("a", "A1")]));
    assert.equal(store.get("a").placement, null);
  });

  it("writes real patients to ER_DATA_DIR and never demo ones", () => {
    process.env.ER_DATA_DIR = join(dir, "data");
    createOpsStore(true).append([placed("demo", "A1")]);
    assert.equal(existsSync(process.env.ER_DATA_DIR), false);
    createOpsStore(false).append([placed("real", "A1", new Date().toISOString())]);
    assert.equal(createOpsStore(false).get("real").placement?.kind, "bed");
    assert.equal(createOpsStore(false).get("demo").placement, null);
    delete process.env.ER_DATA_DIR;
  });

  it("does not bring back visits from weeks ago", () => {
    const file = join(dir, "old.jsonl");
    new OpsStore(file, NOW).append([placed("old", "A1", "2026-12-01T09:00:00.000Z")]);
    assert.equal(new OpsStore(file, NOW).get("old").placement, null);
  });
});
