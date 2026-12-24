import { liveService } from "@/lib/live/service";

export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await liveService.current();
  return Response.json(snapshot, {
    status: snapshot.source.observedAt === null ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
