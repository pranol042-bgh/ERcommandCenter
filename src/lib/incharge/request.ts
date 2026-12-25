/**
 * Requires a JSON content type, which a form on another site cannot send. This
 * backs up the session cookie being SameSite=Strict.
 */
export async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  try {
    return await request.json();
  } catch {
    return null;
  }
}
