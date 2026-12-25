import type { Placement } from "@/types/er-ops";
export interface LiveFeed {
  /**
   * When this data was true in the HIS. For a read replica use the replay
   * timestamp, not the query time, so replication lag shows up on screen.
   */
  observedAt: string;
  /** Everyone in the ER now, from registration onward (not only after triage). */
  active: unknown[];
  /**
   * Visits that left the ER in the last 24 hours, including to observation.
   * Send each visit in one list only, or it is counted twice.
   */
  closed: unknown[];
  /**
   * Demo only: places as if a charge nurse had already recorded them, by visit id.
   * iMed has no beds for the ER, so a real source never sets this.
   */
  demoPlacements?: Record<string, Placement>;
}

export interface LiveSource {
  simulated: boolean;
  fetch(now: Date, signal: AbortSignal): Promise<LiveFeed>;
}
