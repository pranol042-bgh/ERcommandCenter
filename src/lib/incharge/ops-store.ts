import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, writeSync } from "node:fs";
import { dirname, join } from "node:path";
import { caseEventSchema, type CaseEvent, type CaseOps, type Placement } from "@/types/er-ops";

/** No ER visit lasts this long, so older events are not loaded back into memory. */
const REPLAY_MS = 7 * 24 * 60 * 60_000;

interface CaseState extends Omit<CaseOps, "placement"> {
  /** null = the charge nurse has never placed this patient. */
  placement: Placement | null;
  placedAt: string | null;
  history: CaseEvent[];
}

const emptyState = (): CaseState => ({ placement: null, placedAt: null, plan: null, acks: {}, history: [] });

/**
 * An append-only log, one JSON event per line, replayed at startup. It is both
 * the storage and the audit trail of who recorded what. One server process
 * owns the file.
 */
export class OpsStore {
  private readonly cases = new Map<string, CaseState>();

  /** `file` null keeps everything in memory, for simulated patients. */
  constructor(private readonly file: string | null, now = Date.now()) {
    if (file) this.replay(file, now);
  }

  get(caseId: string): Readonly<CaseState> {
    return this.cases.get(caseId) ?? emptyState();
  }

  /** Throws if the disk refuses, in which case nothing has changed. */
  append(events: CaseEvent[]): void {
    if (events.length === 0) return;
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      const fd = openSync(this.file, "a", 0o600);
      try {
        // One write, so a bed swap is never half recorded. The leading newline
        // keeps a line cut short by a power failure from swallowing this one.
        writeSync(fd, `\n${events.map((event) => JSON.stringify(event)).join("\n")}\n`);
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
    }
    for (const event of events) this.applyEvent(event);
  }

  private replay(file: string, now: number): void {
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    let skipped = 0;
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      const event = parseEvent(line);
      if (!event) skipped += 1;
      else if (now - Date.parse(event.at) <= REPLAY_MS) this.applyEvent(event);
    }
    if (skipped > 0) console.error(`[er-incharge] skipped ${skipped} unreadable line(s) in the log`);
  }

  private applyEvent(event: CaseEvent): void {
    const state = this.cases.get(event.caseId) ?? emptyState();
    const { op, at } = event;
    switch (op.type) {
      case "place":
        state.placement = op.placement;
        state.placedAt = at;
        break;
      case "ack":
        state.acks = { ...state.acks, [op.task]: at };
        break;
      case "unack": {
        const rest = { ...state.acks };
        delete rest[op.task];
        state.acks = rest;
        break;
      }
      case "plan":
        state.plan = op.text ? { text: op.text, at } : null;
        break;
    }
    state.history = [...state.history, event];
    this.cases.set(event.caseId, state);
  }
}

function parseEvent(line: string): CaseEvent | null {
  try {
    return caseEventSchema.parse(JSON.parse(line));
  } catch {
    return null;
  }
}

/** Demo actions stay in memory, so they can never mix with real patients. */
export function createOpsStore(simulated: boolean): OpsStore {
  const dir = process.env.ER_DATA_DIR;
  return new OpsStore(simulated || !dir ? null : join(dir, "er-incharge.jsonl"));
}
