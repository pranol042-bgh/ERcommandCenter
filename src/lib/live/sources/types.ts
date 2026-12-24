export interface LiveFeed {
  /**
   * When this data was true in the HIS. For a read replica use the replay
   * timestamp, not the query time, so replication lag shows up on screen.
   */
  observedAt: string;
  /**
   * Everyone in the ER now, from registration onward (not only after triage),
   * and everyone who moved from the ER to observation and is still there.
   */
  active: unknown[];
  /**
   * Visits that left the ER in the last 24 hours, except those still in
   * observation. Send each visit in one list only, or it is counted twice.
   */
  closed: unknown[];
}

export interface LiveSource {
  simulated: boolean;
  fetch(now: Date, signal: AbortSignal): Promise<LiveFeed>;
}
