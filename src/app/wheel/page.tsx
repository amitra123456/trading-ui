import { Header } from "@/components/Header";
import { WheelEquityChart } from "@/components/WheelEquityChart";
import { getWheelDashboard, WheelTickerState } from "@/lib/wheel-data";

export const dynamic = "force-dynamic";

function regimeBadgeClasses(regime: number): string {
  switch (regime) {
    case 1:
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case 2:
      return "bg-sky-500/15 text-sky-300 border-sky-500/30";
    case 3:
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    default:
      return "bg-rose-500/15 text-rose-300 border-rose-500/30";
  }
}

function TickerCard({ t }: { t: WheelTickerState }) {
  const fc = t.forecast_summary;
  const isUp = t.day_chg_pct >= 0;

  return (
    <div className="rounded-xl border border-desk-border bg-desk-card p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="text-xl font-bold tracking-tight text-desk-text">{t.symbol}</span>
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${regimeBadgeClasses(t.regime)}`}>
              R{t.regime} · {t.regime_label.replace(/^Regime \d+[A-B]?:\s*/, "")}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-desk-secondary">
            {t.sector} · <span className="font-mono text-desk-tertiary">{t.ma_engine}</span>
          </p>
        </div>

        <div className="text-right">
          <div className="font-mono text-xl font-bold text-desk-text">${t.spot.toFixed(2)}</div>
          <div className={`font-mono text-xs font-semibold ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
            {isUp ? "+" : ""}
            {t.day_chg_pct.toFixed(2)}% · HV20 {t.hv20_pct.toFixed(1)}%
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-lg border border-desk-border/70 bg-desk-raised/40 p-3 text-xs">
        <div>
          <div className="uppercase tracking-wider text-[10px] text-desk-tertiary">Active Call (10 DTE)</div>
          <div className="mt-1 font-mono font-semibold text-desk-text">{t.active_call_label}</div>
          <div className="mt-0.5 text-[11px] text-desk-secondary">{t.active_tranche}</div>
        </div>
        <div>
          <div className="uppercase tracking-wider text-[10px] text-desk-tertiary">Earnings Blackout</div>
          <div className={`mt-1 font-mono font-semibold ${t.earnings.in_blackout ? "text-amber-300" : "text-emerald-300"}`}>
            {t.earnings.in_blackout ? "⏸️ BLACKOUT ACTIVE" : `Clear (T-${t.earnings.days_to_earnings}d)`}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-desk-secondary">Next: {t.earnings.next_date}</div>
        </div>
      </div>

      <div className="text-xs">
        <span className="uppercase tracking-wider text-[10px] text-desk-tertiary">Cash Re-Entry: </span>
        <span className="text-desk-text">{t.cash_reentry_rule}</span>
      </div>

      <div className="flex flex-wrap gap-2 font-mono text-[11px] text-desk-secondary">
        {Object.entries(t.ma_levels).map(([k, v]) => (
          <span key={k} className="rounded border border-desk-border bg-desk-bg px-2 py-0.5">
            {k}: ${v.toFixed(2)}
          </span>
        ))}
      </div>

      {t.equity_curve && t.equity_metrics && (
        <WheelEquityChart symbol={t.symbol} curve={t.equity_curve} metrics={t.equity_metrics} />
      )}

      {fc && (
        <div className="rounded-lg border border-desk-border/70 bg-desk-bg/60 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="uppercase tracking-wider text-[10px] text-desk-tertiary">
              10-Day ML + TimesFM Cone ({fc.day10_date})
            </span>
            <span className="font-mono text-[11px] text-emerald-300">ProbUp {fc.prob_up_pct.toFixed(1)}%</span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between font-mono">
            <span className="text-sm font-bold text-desk-text">
              ${fc.day10_hybrid.toFixed(2)}{" "}
              <span className={fc.day10_ret_pct >= 0 ? "text-emerald-400 text-xs" : "text-rose-400 text-xs"}>
                ({fc.day10_ret_pct >= 0 ? "+" : ""}
                {fc.day10_ret_pct.toFixed(2)}%)
              </span>
            </span>
            <span className="text-[11px] text-desk-secondary">
              50%: ${fc.cone_50_low.toFixed(0)}–${fc.cone_50_high.toFixed(0)} · 80%: ${fc.cone_80_low.toFixed(0)}–${fc.cone_80_high.toFixed(0)}
            </span>
          </div>
        </div>
      )}

      <div className="mt-auto flex items-center justify-between border-t border-desk-border/60 pt-2.5 text-[11px] text-desk-tertiary">
        <span>{t.cadence}</span>
        <a
          href={`https://github.com/amitra123456/wheel-strategy/blob/main/${t.manual_path}`}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-sky-400 hover:underline"
        >
          Strategy Manual ↗
        </a>
      </div>
    </div>
  );
}

export default async function WheelPage() {
  const data = await getWheelDashboard();

  return (
    <div className="min-h-screen bg-desk-bg text-desk-text">
      <Header />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-desk-text">Adaptive Wheel Strategy Desk</h1>
            <p className="mt-1 text-sm text-desk-secondary">
              Live feed from{" "}
              <a
                href="https://github.com/amitra123456/wheel-strategy"
                target="_blank"
                rel="noreferrer"
                className="text-sky-400 hover:underline"
              >
                amitra123456/wheel-strategy
              </a>{" "}
              · Real Alpaca-validated regime deltas · Dynamic 0–14d Pre-Earnings Blackout
            </p>
          </div>
          {data && (
            <div className="font-mono text-xs text-desk-tertiary">
              Updated: <span className="text-desk-secondary">{data.generated_at_utc}</span> · {data.ticker_count} Tickers
            </div>
          )}
        </div>

        {!data || data.tickers.length === 0 ? (
          <div className="rounded-xl border border-desk-border bg-desk-card p-8 text-center text-sm text-desk-secondary">
            Unable to load <code>dashboard_state.json</code> from <code>amitra123456/wheel-strategy</code>. If the repo
            is private, configure <code>GITHUB_TOKEN</code> in Vercel environment variables.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {data.tickers.map((t) => (
              <TickerCard key={t.symbol} t={t} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
