import {
  encounterSchema,
  SNAPSHOT_VERSION,
  type Encounter,
  type LiveSnapshot,
} from "@/types/er-live";
import { toBoardEncounter } from "./privacy";
import { getLiveSource } from "./sources";
import type { LiveSource } from "./sources/types";
import { computeStats } from "./stats";

const POLL_MS = 10_000;
const FETCH_TIMEOUT_MS = 8_000;
const DAY_MS = 24 * 60 * 60_000;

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
  private last: LiveSnapshot | null = null;
  private inflight: Promise<LiveSnapshot> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly listeners = new Set<Listener>();
  private closing = false;

  constructor(
    private readonly source: () => LiveSource = getLiveSource,
    private readonly clock: () => Date = () => new Date()
  ) {}

  async current(): Promise<LiveSnapshot> {
    const age = this.last ? this.clock().getTime() - Date.parse(this.last.generatedAt) : Infinity;
    return this.last && age < POLL_MS ? this.last : this.refresh();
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
    this.inflight ??= this.load().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  private async load(): Promise<LiveSnapshot> {
    const snapshot = await this.read();
    this.last = snapshot;
    for (const listener of [...this.listeners]) listener.onSnapshot(snapshot);
    return snapshot;
  }

  private async read(): Promise<LiveSnapshot> {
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
      const closed = parseRows(feed.closed);
      // Patients in observation left the ER but are still being cared for.
      const observation = active.valid.filter(
        (e) => e.departedAt && e.disposition === "observe" && !e.observationEndedAt
      );
      const present = active.valid.filter((e) => !e.departedAt);
      const dayAgo = now.getTime() - DAY_MS;
      const left = active.valid.filter((e) => e.departedAt && Date.parse(e.departedAt) >= dayAgo);
      return {
        version: SNAPSHOT_VERSION,
        generatedAt: this.clock().toISOString(),
        source: { simulated: source.simulated, status: "ok", observedAt: feed.observedAt },
        rejected: active.rejected,
        encounters: present.map(toBoardEncounter),
        observation: observation.map(toBoardEncounter),
        stats: computeStats(present, [...left, ...closed.valid], now.getTime()),
      };
    } catch (error) {
      console.error("[er-live] source failed:", error instanceof Error ? error.message : error);
      // Keep the last good patients on screen; observedAt stays old, so the
      // board itself shows how stale they are.
      const last = this.last;
      return {
        version: SNAPSHOT_VERSION,
        generatedAt: this.clock().toISOString(),
        source: {
          simulated: last?.source.simulated ?? false,
          status: "error",
          observedAt: last?.source.observedAt ?? null,
        },
        rejected: last?.rejected ?? 0,
        encounters: last?.encounters ?? [],
        observation: last?.observation ?? [],
        stats: last?.stats ?? computeStats([], [], now.getTime()),
      };
    } finally {
      clearTimeout(timeout);
    }
  }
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
