import { currentIncharge } from "@/lib/incharge/session";
import { readJson } from "@/lib/incharge/request";
import { liveService } from "@/lib/live/service";
import { caseCommandSchema, type CommandResult } from "@/types/er-ops";

interface Context {
  params: Promise<{ id: string }>;
}

const NO_STORE = { "Cache-Control": "no-store" };
const STATUS = { gone: 404, unknown_bed: 400, occupied: 409 } as const;

/** Full name, HN and history of one patient. */
export async function GET(_request: Request, context: Context) {
  if (!(await currentIncharge())) return Response.json(null, { status: 401, headers: NO_STORE });
  const { id } = await context.params;
  const detail = await liveService.caseDetail(id);
  return Response.json(detail, { status: detail ? 200 : 404, headers: NO_STORE });
}

export async function POST(request: Request, context: Context) {
  const by = await currentIncharge();
  if (!by) return Response.json(null, { status: 401 });
  const command = caseCommandSchema.safeParse(await readJson(request));
  if (!command.success) return Response.json(null, { status: 400 });
  const { id } = await context.params;
  let result: CommandResult;
  try {
    result = await liveService.command(id, command.data, by);
  } catch (error) {
    console.error("[er-incharge] could not save:", error instanceof Error ? error.message : error);
    return Response.json(null, { status: 500 });
  }
  return Response.json(result, { status: result.ok ? 200 : STATUS[result.reason] });
}
