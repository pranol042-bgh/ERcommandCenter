import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getLiveSource } from "@/lib/live/sources";

const COOKIE = "er_incharge";
const SESSION_HOURS = 12;
const MIN_PIN_LENGTH = 6;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 5 * 60_000;

export type ConsoleAccess =
  | { status: "ready"; pin: string | null }
  | { status: "disabled"; reason: string };

/** With real patients the console stays shut until it is properly set up. */
export function consoleAccess(): ConsoleAccess {
  const pin = process.env.ER_INCHARGE_PIN || null;
  if (pin && pin.length < MIN_PIN_LENGTH) {
    return { status: "disabled", reason: `ER_INCHARGE_PIN ต้องยาวอย่างน้อย ${MIN_PIN_LENGTH} ตัว` };
  }
  if (!getLiveSource().simulated) {
    if (!pin) return { status: "disabled", reason: "ยังไม่ได้ตั้ง ER_INCHARGE_PIN" };
    if (!process.env.ER_DATA_DIR) {
      return { status: "disabled", reason: "ยังไม่ได้ตั้ง ER_DATA_DIR สำหรับเก็บข้อมูลเตียง" };
    }
  }
  return { status: "ready", pin };
}

// Shared by the page and the API routes, which Next.js may load separately. A
// restart changes the key, so everyone signs in again.
const store = globalThis as typeof globalThis & {
  __erInchargeAuth?: { key: Buffer; failures: number[] };
};
const auth = (store.__erInchargeAuth ??= { key: randomBytes(32), failures: [] });

const sign = (payload: string) => createHmac("sha256", auth.key).update(payload).digest();
const digest = (text: string) => createHash("sha256").update(text).digest();

export type SignInResult = "ok" | "wrong_pin" | "locked" | "disabled";

export async function signIn(name: string, pin: string, secure: boolean): Promise<SignInResult> {
  const access = consoleAccess();
  if (access.status === "disabled") return "disabled";
  if (access.pin !== null) {
    const now = Date.now();
    auth.failures = auth.failures.filter((at) => now - at < FAILURE_WINDOW_MS);
    if (auth.failures.length >= MAX_FAILURES) return "locked";
    if (!timingSafeEqual(digest(pin), digest(access.pin))) {
      auth.failures.push(now);
      return "wrong_pin";
    }
  }
  const expires = Date.now() + SESSION_HOURS * 60 * 60_000;
  const payload = Buffer.from(JSON.stringify({ name, expires })).toString("base64url");
  (await cookies()).set(COOKIE, `${payload}.${sign(payload).toString("base64url")}`, {
    httpOnly: true,
    sameSite: "strict",
    secure,
    path: "/",
    maxAge: SESSION_HOURS * 60 * 60,
  });
  return "ok";
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

/** Name of the signed-in charge nurse, or null. */
export async function currentIncharge(): Promise<string | null> {
  if (consoleAccess().status === "disabled") return null;
  const [payload, signature] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  if (!payload || !signature) return null;
  const given = Buffer.from(signature, "base64url");
  const expected = sign(payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
    name: string;
    expires: number;
  };
  return session.expires > Date.now() ? session.name : null;
}
