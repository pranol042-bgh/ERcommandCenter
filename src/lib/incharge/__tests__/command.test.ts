import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { LiveService } from "@/lib/live/service";
import { at, T0 } from "@/lib/live/__tests__/helpers";
import type { EncounterInput } from "@/types/er-live";
import type { CaseCommand } from "@/types/er-ops";

const row = (id: string, over: Partial<EncounterInput> = {}): EncounterInput => ({
  id,
  name: "นายสมชาย ใจดี",
  hn: "650012841",
  arrivedAt: at(0),
  triagedAt: at(2),
  esi: 2,
  ...over,
});

function setup(rows: EncounterInput[]) {
  let minute = 5;
  let feed = rows;
  const service = new LiveService(
    () => ({
      simulated: false,
      fetch: async () => ({ observedAt: at(minute), active: feed, closed: [] }),
    }),
    () => new Date(T0 + minute * 60_000)
  );
  const send = (id: string, command: CaseCommand) => service.command(id, command, "พว.อารี");
  return {
    service,
    send,
    toBed: (id: string, bed: string) => send(id, { type: "place", placement: { kind: "bed", bed } }),
    /** The next poll, `next` minutes after T0. */
    at: (next: number, newRows = feed) => {
      minute = next;
      feed = newRows;
      return service.refresh();
    },
    placements: async () =>
      Object.fromEntries(
        (await service.current()).encounters.map(({ id, ops }) => [
          id,
          ops.placement.kind === "bed" ? ops.placement.bed : ops.placement.kind,
        ])
      ),
  };
}

describe("bed mapping", () => {
  it("starts with no bed, whatever iMed sends", async () => {
    const er = setup([{ ...row("a"), bed: "A1" } as EncounterInput]);
    assert.deepEqual(await er.placements(), { a: "none" });
  });

  it("shows a new bed on every screen at once and keeps it over later polls", async () => {
    const er = setup([row("a")]);
    const seen: string[] = [];
    await er.service.current();
    const unsubscribe = er.service.subscribe({
      onSnapshot: ({ encounters }) => void seen.push(encounters[0].ops.placement.kind),
      onShutdown: () => {},
    });
    assert.deepEqual(await er.toBed("a", "A1"), { ok: true });
    unsubscribe();
    assert.equal(seen.at(-1), "bed");
    await er.at(6);
    assert.deepEqual(await er.placements(), { a: "A1" });
  });

  it("asks what happened to the patient already on the bed instead of doubling up", async () => {
    const er = setup([row("a"), row("b")]);
    await er.toBed("a", "A1");
    const refused = await er.toBed("b", "A1");
    assert.deepEqual(refused, {
      ok: false,
      reason: "occupied",
      occupant: { id: "a", displayName: "สม*** ใ." },
    });
    assert.deepEqual(await er.placements(), { a: "A1", b: "none" });
  });

  it("swaps two patients in one step", async () => {
    const er = setup([row("a"), row("b")]);
    await er.toBed("a", "A1");
    await er.toBed("b", "CPR");
    const placement = { kind: "bed", bed: "A1" } as const;
    await er.send("b", { type: "place", placement, occupant: { id: "a", then: "swap" } });
    assert.deepEqual(await er.placements(), { a: "CPR", b: "A1" });
  });

  it("asks again when somebody else took the bed meanwhile", async () => {
    const er = setup([row("a"), row("b"), row("c")]);
    await er.toBed("c", "A1");
    const placement = { kind: "bed", bed: "A1" } as const;
    const result = await er.send("b", { type: "place", placement, occupant: { id: "a", then: "left" } });
    assert.equal(result.ok, false);
    assert.deepEqual(await er.placements(), { a: "none", b: "none", c: "A1" });
  });

  it("frees the bed as soon as iMed says the patient has left", async () => {
    const er = setup([row("a"), row("b")]);
    await er.toBed("a", "A1");
    await er.at(10, [row("a", { departedAt: at(9) }), row("b")]);
    assert.deepEqual(await er.toBed("b", "A1"), { ok: true });
  });

  it("refuses unknown beds and patients who are not in the ER", async () => {
    const er = setup([row("a")]);
    assert.deepEqual(await er.toBed("a", "Z9"), { ok: false, reason: "unknown_bed" });
    assert.deepEqual(await er.toBed("nobody", "A1"), { ok: false, reason: "gone" });
  });
});

describe("marking a patient as gone before iMed does", () => {
  it("takes them off the board, stops the ESI 2 clock and can be undone", async () => {
    const er = setup([row("a")]);
    await er.at(100);
    await er.send("a", { type: "place", placement: { kind: "left" } });
    let snapshot = await er.at(200);
    assert.equal(snapshot.encounters.length, 0);
    assert.equal(snapshot.awaitingClosure.length, 1);
    assert.deepEqual(snapshot.stats.esi2, { met: 1, total: 1 });

    await er.send("a", { type: "place", placement: { kind: "none" } });
    snapshot = await er.service.current();
    assert.equal(snapshot.encounters.length, 1);
    assert.deepEqual(snapshot.stats.esi2, { met: 0, total: 1 });
  });

  it("gives way to the time iMed records", async () => {
    const er = setup([row("a")]);
    await er.at(100);
    await er.send("a", { type: "place", placement: { kind: "left" } });
    const snapshot = await er.at(200, [row("a", { departedAt: at(150) })]);
    assert.equal(snapshot.awaitingClosure.length, 0);
    assert.deepEqual(snapshot.stats.esi2, { met: 0, total: 1 });
    assert.equal(snapshot.esi2Late[0].departedAt, at(150));
  });
});

describe("when the log cannot be read", () => {
  it("keeps showing every patient but refuses to record", async () => {
    const quiet = mock.method(console, "error", () => {});
    const service = new LiveService(
      () => ({
        simulated: false,
        fetch: async () => ({ observedAt: at(1), active: [row("a")], closed: [] }),
      }),
      () => new Date(T0 + 60_000),
      () => {
        throw new Error("EACCES");
      }
    );
    assert.equal((await service.current()).encounters.length, 1);
    await assert.rejects(service.command("a", { type: "plan", text: "x" }, "พว.อารี"));
    quiet.mock.restore();
  });
});

describe("identity", () => {
  it("goes only to the signed-in charge nurse; screens get no staff names either", async () => {
    const er = setup([row("a")]);
    await er.send("a", { type: "plan", text: "รอญาติ" });
    const json = JSON.stringify(await er.service.current());
    assert.ok(json.includes("รอญาติ"));
    for (const secret of ["สมชาย", "650012841", "อารี"]) assert.ok(!json.includes(secret), secret);

    const detail = await er.service.caseDetail("a");
    assert.equal(detail?.name, "นายสมชาย ใจดี");
    assert.equal(detail?.hn, "650012841");
    assert.equal(detail?.history[0].by, "พว.อารี");
    assert.equal(await er.service.caseDetail("nobody"), null);
  });
});
