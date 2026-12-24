import { liveService } from "@/lib/live/service";
import type { LiveSnapshot } from "@/types/er-live";

export const dynamic = "force-dynamic";

/** Server-Sent Events: pushes a full snapshot after every poll. */
export async function GET(request: Request) {
  if (liveService.isClosing) {
    return new Response(null, { status: 503, headers: { Connection: "close" } });
  }

  const encoder = new TextEncoder();
  let stop = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const write = (text: string) => {
        if (open) controller.enqueue(encoder.encode(text));
      };
      const send = (snapshot: LiveSnapshot) => write(`data: ${JSON.stringify(snapshot)}\n\n`);

      const unsubscribe = liveService.subscribe({
        onSnapshot: send,
        onShutdown: () => {
          stop();
          controller.close();
        },
      });
      stop = () => {
        open = false;
        unsubscribe();
      };
      request.signal.addEventListener("abort", stop, { once: true });

      write("retry: 3000\n\n");
      send(await liveService.current());
    },
    cancel() {
      stop();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      // Without this nginx buffers the stream and the board stops updating.
      "X-Accel-Buffering": "no",
    },
  });
}
