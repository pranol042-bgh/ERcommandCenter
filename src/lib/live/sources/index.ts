import { imedSource } from "./imed";
import { simulatedSource } from "./simulated";
import type { LiveSource } from "./types";

export function getLiveSource(): LiveSource {
  const name = process.env.ER_LIVE_SOURCE ?? "simulated";
  switch (name) {
    case "simulated":
      return simulatedSource;
    case "imed":
      return imedSource;
    default:
      // A typo must not silently put made-up patients on a clinical screen.
      throw new Error(`Unknown ER_LIVE_SOURCE "${name}". Use "imed" or "simulated".`);
  }
}
