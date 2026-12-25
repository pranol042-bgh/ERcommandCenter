import { TARGETS } from "@/config/er-live.config";
import { createOpsStore, OpsStore } from "@/lib/incharge/ops-store";
import {
  encounterSchema,
  SNAPSHOT_VERSION,
  type BoardEncounter,
  type Encounter,
  type LateStay,
  type LiveSnapshot,
} from "@/types/er-live";
import type { CaseCommand, CaseDetail, CaseEvent, CommandResult, Placement } from "@/types/er-ops";
import { BED_IDS } from "./beds";
import { runClock, verdict } from "./clock";
import { maskName, toBoardEncounter } from "./privacy";
import { getLiveSource } from "./sources";
import type { LiveSource } from "./sources/types";
import { computeStats } from "./stats";

const POLL_MS = 10_000;
const FETCH_TIMEOUT_MS = 8_000;
const DAY_MS = 24 * 60 * 60_000;
/** How long a confirmed departure can still be put right once iMed agrees with it. */
const CORRECTABLE_MS = 60 * 60_000;
const NO_STORE = new OpsStore(null);

/** The last good answer from the source, already validated. */
interface Feed {
  simulated: boolean;
  observedAt: string;
  active: Encounter[];
  closed: Encounter[];
  rejected: number;
  demoPlacements?: Record<string, Placement>;
}

/** One visit in the feed, and whether iMed says the patient has left. */
interface Visit {
  encounter: Encounter;
  reportedLeft: boolean;
}

interface Listener {
  onSnapshot(snapshot: LiveSnapshot): void;
  onShutdown(): void;
}

function parseRows(rows: unknown[]): { valid: Encounter[]; rejected: number } {
  const valid: Encounter[] = [];
  let rejected = 0;
  for (const row of rows) {
    const result = encounterSchema.safeParse(row);
    if (result.success) {
      valid.push(result.data);
    } else {
      rejected += 1;
      // Field paths only: values could identify a patient.
      const fields = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
      console.error(`[er-live] rejected a source row, invalid: ${fields}`);
    }
  }
  return { valid, rejected };
}

/**
 * One poller shared by every connected screen, so ten TVs cost iMed the same as
 * one. It runs only while somebody is watching.
 */
export class LiveService {
  private feed: Feed | null = null;
  private failing = false;
  private polledAt = -Infinity;
  private store: OpsStore | null = null;
  private last: LiveSnapshot | null = null;
  private inflight: Promise<LiveSnapshot> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly listeners = new Set<Listener>();
  private closing = false;

  constructor(
    private readonly source: () => LiveSource = getLiveSource,
    private readonly clock: () => Date = () => new Date(),
    private readonly createStore: (simulated: boolean) => OpsStore = createOpsStore
  ) {}

  async current(): Promise<LiveSnapshot> {
    const fresh = this.clock().getTime() - this.polledAt < POLL_MS;
    return this.last && fresh ? this.last : this.refresh();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    this.timer ??= setInterval(() => void this.refresh(), POLL_MS);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    };
  }

  /** True once the server is exiting. A screen reconnecting now would block it. */
  get isClosing(): boolean {
    return this.closing;
  }

  /** Ends every open stream; Next.js will not exit while one is still running. */
  shutdown(): void {
    this.closing = true;
    for (const listener of [...this.listeners]) listener.onShutdown();
  }

  refresh(): Promise<LiveSnapshot> {
    this.inflight ??= this.poll().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  /** Identity and history of a patient the charge nurse can still act on; null otherwise. */
  async caseDetail(caseId: string): Promise<CaseDetail | null> {
    await this.current();
    const encounter = this.onBooks().find((e) => e.id === caseId);
    if (!encounter) return null;
    return {
      name: encounter.name,
      hn: encounter.hn,
      history: this.ops.get(caseId).history.map(({ at, by, op }) => ({ at, by, op })),
    };
  }

  /** Records a charge nurse's action and shows it on every screen at once. */
  async command(caseId: string, command: CaseCommand, by: string): Promise<CommandResult> {
    await this.current();
    const onBooks = this.onBooks();
    if (!onBooks.some((e) => e.id === caseId)) return { ok: false, reason: "gone" };

    const at = this.clock().toISOString();
    const events: CaseEvent[] = [];
    const place = (id: string, placement: Placement) => {
      const before = this.placementOf(id);
      if (placement.kind === "left") {
        // Two people may confirm the same departure; the first one saw it happen.
        if (before.kind === "left") return;
        // The demo script's beds are not in the log, and going back needs one.
        if (before.kind !== "none" && !this.ops.get(id).placement) {
          events.push({ at, by: "ข้อมูลจำลอง", caseId: id, op: { type: "place", placement: before } });
        }
      }
      events.push({ at, by, caseId: id, op: { type: "place", placement } });
    };
    if (command.type === "place") {
      const { placement, occupant: seen } = command;
      if (placement.kind === "bed") {
        if (!BED_IDS.includes(placement.bed)) return { ok: false, reason: "unknown_bed" };
        const occupant = onBooks.find((e) => {
          const theirs = this.placementOf(e.id);
          return e.id !== caseId && theirs.kind === "bed" && theirs.bed === placement.bed;
        });
        if (occupant) {
          // Somebody else may have changed the bed since the nurse looked at it.
          if (seen?.id !== occupant.id) {
            const { id, name } = occupant;
            return { ok: false, reason: "occupied", occupant: { id, displayName: maskName(name) } };
          }
          const own = this.placementOf(caseId);
          const next: Placement =
            seen.then === "swap" && own.kind === "bed"
              ? own
              : { kind: seen.then === "left" ? "left" : "none" };
          place(occupant.id, next);
        }
      }
      place(caseId, placement);
    } else {
      events.push({ at, by, caseId, op: command });
    }

    this.openStore().append(events);
    this.publish();
    return { ok: true };
  }

  /** Throws while the log cannot be read, so that nothing is recorded on top of it. */
  private openStore(): OpsStore {
    return (this.store ??= this.createStore(this.source().simulated));
  }

  /** For display: without the log everyone shows as "bed unknown", but still shows. */
  private get ops(): Pick<OpsStore, "get"> {
    try {
      return this.openStore();
    } catch (error) {
      console.error("[er-incharge] cannot read the log:", error instanceof Error ? error.message : error);
      return NO_STORE;
    }
  }

  private visits(): Visit[] {
    if (!this.feed) return [];
    return [
      // A visit can stay open in the HIS after the patient moved to observation.
      ...this.feed.active.map((encounter) => ({ encounter, reportedLeft: encounter.departedAt !== null })),
      ...this.feed.closed.map((encounter) => ({ encounter, reportedLeft: true })),
    ];
  }

  /**
   * - present:   in the ER as far as anybody here knows.
   * - confirmed: the charge nurse saw them go.
   * - gone:      left according to iMed, and never given a place here, so there
   *              is no bed to check.
   */
  private standing({ encounter, reportedLeft }: Visit): "present" | "confirmed" | "gone" {
    const { kind } = this.placementOf(encounter.id);
    if (kind === "left") return "confirmed";
    return reportedLeft && kind === "none" ? "gone" : "present";
  }

  /** Until when a wrong confirmation can be taken back: at least as long as iMed has the visit open. */
  private isCorrectable({ encounter, reportedLeft }: Visit): boolean {
    const { placedAt } = this.ops.get(encounter.id);
    return !reportedLeft || (placedAt !== null && this.clock().getTime() - Date.parse(placedAt) <= CORRECTABLE_MS);
  }

  /** Everyone the charge nurse can still act on. */
  private onBooks(): Encounter[] {
    return this.visits()
      .filter((visit) => {
        const standing = this.standing(visit);
        return standing === "present" || (standing === "confirmed" && this.isCorrectable(visit));
      })
      .map(({ encounter }) => encounter);
  }

  private placementOf(caseId: string): Placement {
    const recorded = this.ops.get(caseId).placement;
    if (recorded) return recorded;
    const demo = this.feed?.demoPlacements?.[caseId];
    if (demo?.kind !== "bed") return demo ?? { kind: "none" };
    // The demo script must not push a patient into a bed somebody really chose.
    const taken = this.visits().some(({ encounter }) => {
      const theirs = this.ops.get(encounter.id).placement;
      return theirs?.kind === "bed" && theirs.bed === demo.bed;
    });
    return taken ? { kind: "none" } : demo;
  }

  private toBoard({ encounter, reportedLeft }: Visit): BoardEncounter {
    const { plan, acks } = this.ops.get(encounter.id);
    return toBoardEncounter(
      { ...encounter, departedAt: null },
      { placement: this.placementOf(encounter.id), plan, acks },
      reportedLeft ? { at: encounter.departedAt } : null
    );
  }

  private publish(): LiveSnapshot {
    const snapshot = this.compose();
    this.last = snapshot;
    for (const listener of [...this.listeners]) listener.onSnapshot(snapshot);
    return snapshot;
  }

  private async poll(): Promise<LiveSnapshot> {
    const now = this.clock();
    const abort = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const source = this.source();
      const feed = await Promise.race([
        source.fetch(now, abort.signal),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => {
            abort.abort();
            reject(new Error("source timed out"));
          }, FETCH_TIMEOUT_MS);
        }),
      ]);
      const active = parseRows(feed.active);
      this.feed = {
        simulated: source.simulated,
        observedAt: feed.observedAt,
        active: active.valid,
        closed: parseRows(feed.closed).valid,
        rejected: active.rejected,
        demoPlacements: feed.demoPlacements,
      };
      this.failing = false;
    } catch (error) {
      console.error("[er-live] source failed:", error instanceof Error ? error.message : error);
      // Keep the last good patients on screen; observedAt stays old, so the
      // board itself shows how stale they are.
      this.failing = true;
    } finally {
      clearTimeout(timeout);
      this.polledAt = this.clock().getTime();
    }
    return this.publish();
  }

  private compose(): LiveSnapshot {
    const now = this.clock().getTime();
    const header = { version: SNAPSHOT_VERSION, generatedAt: new Date(now).toISOString() };
    if (!this.feed) {
      return {
        ...header,
        source: { simulated: false, status: "error", observedAt: null },
        rejected: 0,
        encounters: [],
        confirmedLeft: [],
        esi2Late: [],
        stats: computeStats([], [], now),
      };
    }

    const { feed } = this;
    const here: Visit[] = [];
    const confirmed: Visit[] = [];
    const left: Encounter[] = [];
    for (const visit of this.visits()) {
      const { encounter } = visit;
      const standing = this.standing(visit);
      if (standing === "present") {
        here.push(visit);
      } else if (standing === "gone") {
        left.push(encounter);
      } else {
        // The wait ends when the patient was seen to go. iMed closes the visit at
        // another time: later at the cashier, or earlier when the ward is booked.
        left.push({ ...encounter, departedAt: this.ops.get(encounter.id).placedAt });
        if (this.isCorrectable(visit)) confirmed.push(visit);
      }
    }
    const present = here.map(({ encounter }) => ({ ...encounter, departedAt: null }));
    const closed = left.filter((e) => !e.departedAt || now - Date.parse(e.departedAt) <= DAY_MS);
    const confirmedAt = ({ encounter }: Visit) => Date.parse(this.ops.get(encounter.id).placedAt ?? "") || 0;

    return {
      ...header,
      source: {
        simulated: feed.simulated,
        status: this.failing ? "error" : "ok",
        observedAt: feed.observedAt,
      },
      rejected: feed.rejected,
      encounters: here.map((visit) => this.toBoard(visit)),
      confirmedLeft: confirmed
        .sort((a, b) => confirmedAt(b) - confirmedAt(a))
        .map((visit) => this.toBoard(visit)),
      esi2Late: lateStays([...present, ...closed], now),
      stats: computeStats(present, closed, now),
    };
  }
}

function lateStays(encounters: readonly Encounter[], now: number): LateStay[] {
  return encounters
    .filter(
      (e) =>
        e.esi === 2 &&
        verdict(runClock(e.arrivedAt, e.departedAt, TARGETS.esi2Stay.minutes, now).status) === false
    )
    .sort((a, b) => Date.parse(b.arrivedAt) - Date.parse(a.arrivedAt))
    .map(({ id, name, disposition, arrivedAt, doctorSeenAt, dispositionAt, departedAt }) => ({
      id,
      displayName: maskName(name),
      disposition,
      arrivedAt,
      doctorSeenAt,
      dispositionAt,
      departedAt,
    }));
}

// Survives dev-server module reloads, which would otherwise leak pollers.
const globalStore = globalThis as typeof globalThis & { __erLiveService?: LiveService };

function createSharedService(): LiveService {
  const service = new LiveService();
  process.once("SIGTERM", () => service.shutdown());
  process.once("SIGINT", () => service.shutdown());
  return service;
}

export const liveService = (globalStore.__erLiveService ??= createSharedService());
