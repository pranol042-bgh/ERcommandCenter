import { NextRequest, NextResponse } from "next/server";
import { fetchErSnapshot } from "@/lib/data/er-snapshot.repository";
import { isValidIsoDate } from "@/lib/format";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date") ?? undefined;
  const site = searchParams.get("site") ?? undefined;

  if (date && !isValidIsoDate(date)) {
    return NextResponse.json(
      { error: "invalid_request", message: `Invalid date: ${date}` },
      { status: 400 }
    );
  }

  try {
    const snapshot = await fetchErSnapshot({ date, site });
    if (!snapshot) {
      return NextResponse.json(
        { error: "not_found", message: `No ER snapshot available for ${date ?? "latest"}` },
        { status: 404 }
      );
    }
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "data_source_unavailable", message: "Unable to load ER snapshot" },
      { status: 503 }
    );
  }
}
