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
  let closed: EncounterInput[] = [];
  const service = new LiveService(
    () => ({
      simulated: false,
      fetch: async () => ({ observedAt: at(minute), active: feed, closed }),
    }),
    () => new Date(T0 + minute * 60_000)
  );
  const send = (id: string, command: CaseCommand) => service.command(id, command, "พว.อารี");
  return {
    service,
    send,
    toBed: (id: string, bed: string) => send(id, { type: "place", placement: { kind: "bed", bed } }),
    /** The next poll, `next` minutes after T0. */
    at: (next: number, newRows = feed, newClosed = closed) => {
      minute = next;
      feed = newRows;
      closed = newClosed;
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
    const er = setup([{ ...row("a"), bed: "1" } as EncounterInput]);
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
    assert.deepEqual(await er.toBed("a", "1"), { ok: true });
    unsubscribe();
    assert.equal(seen.at(-1), "bed");
    await er.at(6);
    assert.deepEqual(await er.placements(), { a: "1" });
  });

  it("asks what happened to the patient already on the bed instead of doubling up", async () => {
    const er = setup([row("a"), row("b")]);
    await er.toBed("a", "1");
    const refused = await er.toBed("b", "1");
    assert.deepEqual(refused, {
      ok: false,
      reason: "occupied",
      occupant: { id: "a", displayName: "สม*** ใ." },
    });
    assert.deepEqual(await er.placements(), { a: "1", b: "none" });
  });

  it("swaps two patients in one step", async () => {
    const er = setup([row("a"), row("b")]);
    await er.toBed("a", "1");
    await er.toBed("b", "CPR");
    const placement = { kind: "bed", bed: "1" } as const;
    await er.send("b", { type: "place", placement, occupant: { id: "a", then: "swap" } });
    assert.deepEqual(await er.placements(), { a: "CPR", b: "1" });
  });

  it("asks again when somebody else took the bed meanwhile", async () => {
    const er = setup([row("a"), row("b"), row("c")]);
    await er.toBed("c", "1");
    const placement = { kind: "bed", bed: "1" } as const;
    const result = await er.send("b", { type: "place", placement, occupant: { id: "a", then: "left" } });
    assert.equal(result.ok, false);
    assert.deepEqual(await er.placements(), { a: "none", b: "none", c: "1" });
  });


  it("refuses unknown beds and patients who are not in the ER", async () => {
    const er = setup([row("a")]);
    assert.deepEqual(await er.toBed("a", "Z9"), { ok: false, reason: "unknown_bed" });
    assert.deepEqual(await er.toBed("nobody", "1"), { ok: false, reason: "gone" });
  });
});

describe("confirming that a patient has left the ER", () => {
  const leave: CaseCommand = { type: "place", placement: { kind: "left" } };

  it("takes them off the bed and every count, and stops the ESI 2 clock", async () => {
    const er = setup([row("a"), row("b")]);
    await er.toBed("a", "1");
    await er.at(100);
    await er.send("a", leave);
    assert.deepEqual(await er.placements(), { b: "none" });
    assert.deepEqual(await er.toBed("b", "1"), { ok: true });
    const snapshot = await er.at(110);
    assert.deepEqual(snapshot.confirmedLeft.map(({ id }) => id), ["a"]);
    assert.deepEqual(snapshot.stats.esi2, { met: 1, total: 1 });
  });

  it("can be taken back, and the clock then runs from arrival again", async () => {
    const er = setup([row("a")]);
    await er.at(100);
    await er.send("a", leave);
    await er.at(200);
    await er.toBed("a", "1");
    const snapshot = await er.service.current();
    assert.equal(snapshot.encounters.length, 1);
    assert.deepEqual(snapshot.stats.esi2, { met: 0, total: 1 });
  });

  it("keeps the confirmed time when iMed closes the visit later, or closed it earlier", async () => {
    for (const closedAt of [90, 150]) {
      const er = setup([row("a")]);
      await er.toBed("a", "1");
      await er.at(110);
      await er.send("a", leave);
      const snapshot = await er.at(200, [row("a", { departedAt: at(closedAt) })]);
      assert.equal(snapshot.encounters.length, 0);
      assert.deepEqual(snapshot.stats.esi2, { met: 1, total: 1 }, `closed at ${closedAt}`);
    }
  });

  it("lets the first of two confirmations stand", async () => {
    const er = setup([row("a")]);
    await er.at(110);
    await er.send("a", leave);
    await er.at(130);
    assert.deepEqual(await er.send("a", leave), { ok: true });
    assert.deepEqual((await er.service.current()).stats.esi2, { met: 1, total: 1 });
  });
});

describe("when iMed says a patient has left but nobody has confirmed it", () => {
  const closed = row("a", { departedAt: at(100), disposition: "admit", dispositionAt: at(60) });
  const inClosedList = (er: ReturnType<typeof setup>, minute: number) => er.at(minute, [row("b")], [closed]);

  for (const [list, report] of [
    ["the open", (er: ReturnType<typeof setup>, minute: number) => er.at(minute, [closed, row("b")])],
    ["the closed", inClosedList],
  ] as const) {
    it(`keeps the bed taken and the clock running, from ${list} list`, async () => {
      const er = setup([row("a"), row("b")]);
      await er.toBed("a", "1");
      const snapshot = await report(er, 130);
      const a = snapshot.encounters.find(({ id }) => id === "a");
      assert.deepEqual(a?.reportedLeft, { at: at(100) });
      assert.equal(a?.departedAt, null);
      assert.deepEqual(snapshot.stats.esi2, { met: 0, total: 2 });
      const refused = await er.toBed("b", "1");
      assert.ok(!refused.ok && refused.reason === "occupied");

      await er.send("a", { type: "place", placement: { kind: "left" } });
      assert.deepEqual(await er.toBed("b", "1"), { ok: true });
      assert.equal((await er.service.current()).confirmedLeft.length, 1);
    });
  }

  it("does not hold patients who were never given a place", async () => {
    const er = setup([row("a"), row("b")]);
    const snapshot = await inClosedList(er, 130);
    assert.deepEqual(snapshot.encounters.map(({ id }) => id), ["b"]);
    assert.deepEqual(snapshot.stats.esi2, { met: 1, total: 2 });
  });

  it("stops offering the way back an hour after both agree", async () => {
    const er = setup([row("a"), row("b")]);
    await er.toBed("a", "1");
    await inClosedList(er, 101);
    await er.send("a", { type: "place", placement: { kind: "left" } });
    assert.equal((await inClosedList(er, 150)).confirmedLeft.length, 1);
    assert.equal((await inClosedList(er, 170)).confirmedLeft.length, 0);
    assert.deepEqual(await er.toBed("a", "2"), { ok: false, reason: "gone" });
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
