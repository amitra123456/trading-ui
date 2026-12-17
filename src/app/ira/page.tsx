import { getIraDashboard } from "@/lib/ira-data";
import { IraDashboardClient } from "@/components/IraDashboardClient";

export const dynamic = "force-dynamic";

export default async function IraPage() {
  const data = await getIraDashboard();

  if (!data || data.strategies.length === 0) {
    return (
      <div className="rounded-xl border border-desk-border bg-desk-card p-8 text-center text-sm text-desk-secondary">
        Unable to load <code>dashboard_state.json</code> from <code>amitra123456/awm-9</code>.
      </div>
    );
  }

  return <IraDashboardClient data={data} />;
}
