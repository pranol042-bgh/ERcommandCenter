import { z } from "zod";
import { signIn, signOut } from "@/lib/incharge/session";
import { readJson } from "@/lib/incharge/request";

const bodySchema = z.object({
  name: z.string().trim().min(2).max(40),
  pin: z.string().max(100).default(""),
});

const STATUS = { ok: 200, wrong_pin: 401, locked: 429, disabled: 503 } as const;

export async function POST(request: Request) {
  const body = bodySchema.safeParse(await readJson(request));
  if (!body.success) return Response.json({ result: "invalid" }, { status: 400 });
  const secure =
    new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  const result = await signIn(body.data.name, body.data.pin, secure);
  return Response.json({ result }, { status: STATUS[result] });
}

export async function DELETE() {
  await signOut();
  return new Response(null, { status: 204 });
}
