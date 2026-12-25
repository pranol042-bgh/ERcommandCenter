import type { CaseCommand, CaseDetail, CommandResult } from "@/types/er-ops";

export type SendResult = CommandResult | { ok: false; reason: "signed_out" | "failed" };

const caseUrl = (id: string) => `/api/er-incharge/cases/${encodeURIComponent(id)}`;

export async function sendCommand(caseId: string, command: CaseCommand): Promise<SendResult> {
  try {
    const response = await fetch(caseUrl(caseId), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(command),
    });
    if (response.status === 401) return { ok: false, reason: "signed_out" };
    const result = (await response.json()) as CommandResult | null;
    return result ?? { ok: false, reason: "failed" };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function fetchDetail(caseId: string, signal: AbortSignal): Promise<CaseDetail | null> {
  const response = await fetch(caseUrl(caseId), { signal });
  return response.ok ? ((await response.json()) as CaseDetail) : null;
}

export async function signIn(name: string, pin: string): Promise<string> {
  try {
    const response = await fetch("/api/er-incharge/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, pin }),
    });
    return ((await response.json()) as { result: string }).result;
  } catch {
    return "failed";
  }
}

export async function signOut(): Promise<void> {
  await fetch("/api/er-incharge/session", { method: "DELETE" });
}
