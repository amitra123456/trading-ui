import { NextResponse } from "next/server";
import { getUmblDashboard } from "@/lib/umbl-data";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getUmblDashboard();
  if (!data) {
    return NextResponse.json({ error: "UMBL-RS dashboard data unavailable" }, { status: 503 });
  }
  return NextResponse.json(data);
}
