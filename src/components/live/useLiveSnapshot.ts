"use client";

import { useEffect, useState } from "react";
import { SNAPSHOT_VERSION, type LiveSnapshot } from "@/types/er-live";

const RECONNECT_MS = 3_000;
/** Snapshots arrive every 10 s. Longer silence means the link is dead, even if
 * the browser has not noticed (an unplugged cable raises no error). */
const SILENCE_MS = 30_000;

interface LiveState {
  snapshot: LiveSnapshot;
  /** Server time, ticking every second. TV clocks are often wrong. */
  now: number;
  connected: boolean;
}

export function useLiveSnapshot(initial: LiveSnapshot): LiveState {
  const [snapshot, setSnapshot] = useState(initial);
  const [now, setNow] = useState(() => Date.parse(initial.generatedAt));
  const [connected, setConnected] = useState(true);

  useEffect(() => {
    let offset = Date.parse(initial.generatedAt) - Date.now();
    let events: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    // performance.now() is unaffected by the TV's clock being corrected.
    let lastHeard = performance.now();

    const connect = () => {
      clearTimeout(retry);
      events?.close();
      lastHeard = performance.now();
      events = new EventSource("/api/er-live/stream");
      events.onmessage = (event: MessageEvent<string>) => {
        const next = JSON.parse(event.data) as LiveSnapshot;
        if (next.version !== SNAPSHOT_VERSION) {
          // The server was upgraded while this TV kept running the old page.
          window.location.reload();
          return;
        }
        lastHeard = performance.now();
        offset = Date.parse(next.generatedAt) - Date.now();
        setSnapshot(next);
        setNow(Date.now() + offset);
        setConnected(true);
      };
      events.onerror = () => {
        setConnected(false);
        // The browser retries dropped streams itself, but gives up for good
        // after an HTTP error such as a 502 during a restart.
        if (events?.readyState === EventSource.CLOSED) {
          clearTimeout(retry);
          retry = setTimeout(connect, RECONNECT_MS);
        }
      };
    };
    connect();
    const tick = setInterval(() => {
      setNow(Date.now() + offset);
      if (performance.now() - lastHeard > SILENCE_MS) {
        setConnected(false);
        connect();
      }
    }, 1_000);

    return () => {
      events?.close();
      clearTimeout(retry);
      clearInterval(tick);
    };
  }, [initial]);

  return { snapshot, now, connected };
}
