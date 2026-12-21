import { getUmblDashboard, type CrossModelSummary } from "@/lib/umbl-data";
import { getWheelDashboard } from "@/lib/wheel-data";
import { getIraDashboard } from "@/lib/ira-data";
import { getSnapshot } from "@/lib/server-data";
import { UmblTriageClient } from "@/components/UmblTriageClient";

export const dynamic = "force-dynamic";

export default async function UmblRsPage() {
  const [umblRes, wheelRes, iraRes, snapRes] = await Promise.allSettled([
    getUmblDashboard(),
    getWheelDashboard(),
    getIraDashboard(),
    getSnapshot(),
  ]);

  const umbl = umblRes.status === "fulfilled" ? umblRes.value : null;
  const wheel = wheelRes.status === "fulfilled" ? wheelRes.value : null;
  const ira = iraRes.status === "fulfilled" ? iraRes.value : null;
  const snap = snapRes.status === "fulfilled" ? snapRes.value : null;

  if (!umbl || Object.keys(umbl.symbols).length === 0) {
    return (
      <div className="rounded-xl border border-desk-border bg-desk-card p-8 text-center text-sm text-desk-secondary">
        Unable to load <code>umb_l_dc_live.json</code> for UMBL-RS Action Triage Board.
      </div>
    );
  }

  const crossModels: CrossModelSummary = {
    wheelByTicker: {},
    cspByTicker: {},
    cspHeldBackByTicker: {},
    cspAsOfEt: snap?.run?.as_of_et || "",
    cspSetupCount: snap?.setups?.length || 0,
    iraAsOfDate: ira?.as_of_date || "",
    iraStrategies: [],
  };

  if (wheel?.tickers) {
    for (const t of wheel.tickers) {
      const state = t.positions?.state || "CASH";
      const directive =
        state === "SHARES" ? t.directives?.if_in_shares : t.directives?.if_in_cash;
      crossModels.wheelByTicker[t.symbol] = {
        regime: t.regime,
        regimeLabel: t.regime_label,
        state,
        directiveHeadline: directive?.headline || t.active_call_label,
        daysToEarnings: t.earnings?.days_to_earnings ?? 0,
        inBlackout: Boolean(t.earnings?.in_blackout),
      };
    }
  }

  if (snap?.setups) {
    for (const s of snap.setups) {
      crossModels.cspByTicker[s.ticker] = {
        strike: s.strike,
        expiry: s.expiry,
        dte: s.dte,
        rocAnnualPct: s.roc_annual_pct,
        score: s.score,
      };
    }
  }

  if (snap?.held_back) {
    for (const hb of snap.held_back) {
      crossModels.cspHeldBackByTicker[hb.ticker] = hb.reason;
    }
  }

  if (ira?.strategies) {
    crossModels.iraStrategies = ira.strategies.map((st) => ({
      id: st.id,
      name: st.name,
      regime: st.live.regime,
      label: st.live.copy.label,
      headline: st.live.copy.headline,
    }));
  }

  return <UmblTriageClient data={umbl} crossModels={crossModels} />;
}
