import { NextResponse } from "next/server";
import { getWheelDashboard } from "@/lib/wheel-data";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getWheelDashboard();
  if (!data) {
    return NextResponse.json({ error: "Wheel dashboard data unavailable" }, { status: 503 });
  }
  return NextResponse.json(data);
}
