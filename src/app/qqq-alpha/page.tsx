import { getQqqAlphaDashboard } from "@/lib/qqq-alpha-data";
import { QqqAlphaDashboardClient } from "@/components/QqqAlphaDashboardClient";

export const dynamic = "force-dynamic";

export default async function QqqAlphaPage() {
  const data = await getQqqAlphaDashboard();

  if (!data || data.strategies.length === 0) {
    return (
      <div className="rounded-xl border border-desk-border bg-desk-card p-8 text-center text-sm text-desk-secondary">
        Unable to load <code>dashboard_state.json</code> from <code>amitra123456/qqq_alpha_engine</code>.
      </div>
    );
  }

  return <QqqAlphaDashboardClient data={data} />;
}
