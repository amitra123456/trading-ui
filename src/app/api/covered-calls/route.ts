import { NextResponse } from "next/server";
import { readRepoJson } from "@/lib/server-data";

export const dynamic = "force-dynamic";

/** Verified Covered Call walk-forward audit report (IRA vs Taxable). */
export async function GET() {
  const data = await readRepoJson("research/covered_call_opt/cc_audit_report.json");
  if (!data) {
    return NextResponse.json({ error: "Covered call audit report not found" }, { status: 404 });
  }
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
