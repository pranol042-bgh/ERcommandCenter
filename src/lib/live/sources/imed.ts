import type { LiveFeed, LiveSource } from "./types";

/**
 * The one file to complete once the read-only iMed view is available.
 *
 * Query the view and return rows shaped like `encounterSchema` in
 * src/types/er-live.ts. Field-by-field notes are in docs/live-board.md.
 * Rows are validated by the caller, so return what the view gives you rather
 * than guessing: a missing timestamp must stay null, never "now".
 */
export const imedSource: LiveSource = {
  simulated: false,
  async fetch(): Promise<LiveFeed> {
    throw new Error("iMed source is not implemented yet. See docs/live-board.md.");
  },
};
