import { getWheelDashboard } from "@/lib/wheel-data";
import { WheelDeskClient } from "@/components/WheelDeskClient";

export const dynamic = "force-dynamic";

export default async function WheelPage() {
  const data = await getWheelDashboard();

  if (!data || data.tickers.length === 0) {
    return (
      <div className="rounded-xl border border-desk-border bg-desk-card p-8 text-center text-sm text-desk-secondary">
        Unable to load <code>dashboard_state.json</code> from <code>amitra123456/wheel-strategy</code>.
      </div>
    );
  }

  return <WheelDeskClient data={data} />;
}
