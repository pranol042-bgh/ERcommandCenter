"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signIn } from "./api";
import { Button } from "./Button";

const ERRORS: Record<string, string> = {
  invalid: "กรอกชื่ออย่างน้อย 2 ตัวอักษร",
  wrong_pin: "PIN ไม่ถูกต้อง",
  locked: "ใส่ PIN ผิดหลายครั้ง รอ 5 นาทีแล้วลองใหม่",
  disabled: "หน้านี้ยังเปิดใช้ไม่ได้ ติดต่อ IT",
  failed: "เชื่อมต่อระบบไม่ได้ ลองใหม่อีกครั้ง",
};

const FIELD =
  "mt-1 block h-12 w-full rounded-md border border-live-line bg-live-page px-3 text-lg focus-visible:outline-2 focus-visible:outline-live-accent";

export function SignIn({ needsPin }: { needsPin: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const result = await signIn(String(form.get("name") ?? ""), String(form.get("pin") ?? ""));
    setBusy(false);
    if (result === "ok") router.refresh();
    else setError(ERRORS[result] ?? ERRORS.failed);
  }

  return (
    <main lang="th" className="grid min-h-dvh place-items-center bg-live-page p-6 font-live text-live-ink">
      <form onSubmit={submit} className="w-full max-w-sm rounded-lg bg-live-card p-6">
        <h1 className="text-2xl font-bold">เข้าเวร Incharge</h1>
        <p className="mt-1 text-live-soft">ชื่อนี้จะบันทึกคู่กับทุกการย้ายเตียงและทุกแผนที่สั่ง</p>
        <label className="mt-5 block font-semibold">
          ชื่อ incharge เวรนี้
          <input name="name" required minLength={2} maxLength={40} autoComplete="off" className={FIELD} />
        </label>
        {needsPin ? (
          <label className="mt-4 block font-semibold">
            PIN
            <input name="pin" type="password" required autoComplete="off" className={FIELD} />
          </label>
        ) : null}
        {error ? (
          <p role="alert" className="mt-3 font-semibold text-live-missed">
            {error}
          </p>
        ) : null}
        <Button type="submit" tone="primary" disabled={busy} className="mt-5 w-full">
          เข้าใช้งาน
        </Button>
      </form>
    </main>
  );
}
