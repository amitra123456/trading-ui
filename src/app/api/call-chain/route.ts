import { NextResponse } from "next/server";
import { readRepoJson } from "@/lib/server-data";

export const dynamic = "force-dynamic";

/** Real Alpaca live 2-week Covered Call chain snapshots (10Δ, 20Δ, 30Δ). */
export async function GET() {
  const data = await readRepoJson("data/call_chains_latest.json");
  if (!data) {
    return NextResponse.json({ error: "2-week call chain snapshot not found" }, { status: 404 });
  }
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
