"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  HelpCircle,
  Info,
  PiggyBank,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import type { IraDashboardState, IraStrategy } from "@/lib/ira-data";

const ADVISOR_FEE_PCT = 1.17;
const PRESET_AMOUNTS = [100_000, 250_000, 500_000, 800_000, 1_000_000];

function fmtUsd(val: number, decimals = 0): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  }).format(val);
}

function fmtCompactUsd(val: number): string {
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${Math.round(val / 1_000)}K`;
  return `$${Math.round(val)}`;
}

function getRegimeTheme(regime: "GREEN" | "YELLOW" | "RED") {
  if (regime === "GREEN") {
    return {
      border: "border-emerald-500/40",
      bg: "bg-emerald-500/10",
      badgeBg: "bg-emerald-500",
      text: "text-emerald-300",
      icon: CheckCircle2,
    };
  }
  if (regime === "YELLOW") {
    return {
      border: "border-amber-500/40",
      bg: "bg-amber-500/10",
      badgeBg: "bg-amber-500",
      text: "text-amber-300",
      icon: AlertTriangle,
    };
  }
  return {
    border: "border-rose-500/40",
    bg: "bg-rose-500/10",
    badgeBg: "bg-rose-500",
    text: "text-rose-300",
    icon: ShieldCheck,
  };
}

export function IraDashboardClient({ data }: { data: IraDashboardState }) {
  const [selectedId, setSelectedId] = useState<string>(data.strategies[0]?.id || "awc-7-rp");
  const [capital, setCapital] = useState<number>(800_000);
  const [capitalInput, setCapitalInput] = useState<string>("800000");
  const [horizon, setHorizon] = useState<"2006" | "2000">("2000");
  const [chartTab, setChartTab] = useState<"growth" | "drawdown" | "yearly">("growth");
  const [yearlyMode, setYearlyMode] = useState<"returns" | "alpha">("returns");
  const [logScale, setLogScale] = useState<boolean>(true);
  const [showZeroAllocs, setShowZeroAllocs] = useState<boolean>(false);

  const strategy: IraStrategy = useMemo(
    () => data.strategies.find((s) => s.id === selectedId) || data.strategies[0],
    [data.strategies, selectedId]
  );

  const metrics = horizon === "2000" ? strategy.metrics_2000 : strategy.metrics_2006;
  const spyBench = horizon === "2000" ? data.benchmarks.spy_2000 : data.benchmarks.spy_2006;
  const msBench = horizon === "2000" ? data.benchmarks.ms_2000 : data.benchmarks.ms_2006;
  const rawCurve = horizon === "2000" ? strategy.curve_2000 : strategy.curve_2006;

  const scaleFactor = capital / 800_000;
  const scaledEndUsd = metrics.end_value_usd * scaleFactor;
  const scaledSpyEndUsd = spyBench.end_value_usd * scaleFactor;
  const scaledMsEndUsd = msBench.end_value_usd * scaleFactor;

  const annualFeeDiy = (capital * strategy.live.weighted_er_pct) / 100;
  const annualFeeAdvisor = (capital * ADVISOR_FEE_PCT) / 100;
  const annualFeeSavings = Math.max(0, annualFeeAdvisor - annualFeeDiy);

  const activeAllocs = useMemo(
    () => strategy.live.allocations.filter((a) => a.weight_pct > 0),
    [strategy]
  );
  const displayedAllocs = showZeroAllocs ? strategy.live.allocations : activeAllocs;

  const shoppingList = useMemo(() => {
    let totalInvested = 0;
    const rows = displayedAllocs.map((a) => {
      const targetUsd = (capital * a.weight_pct) / 100;
      const shares = a.weight_pct > 0 && a.price > 0 ? targetUsd / a.price : 0;
      const actualUsd = targetUsd;
      totalInvested += actualUsd;
      return {
        ...a,
        targetUsd,
        shares,
        actualUsd,
        annualFeeUsd: (targetUsd * a.er_pct) / 100,
      };
    });
    return { rows, cashResidual: Math.max(0, capital - totalInvested) };
  }, [displayedAllocs, capital]);

  const chartData = useMemo(
    () =>
      rawCurve.map((pt) => ({
        date: pt.date,
        strategy: Math.round(pt.strategy_mult * capital),
        spy: Math.round(pt.spy_mult * capital),
        ms: Math.round(pt.ms_mult * capital),
        strategy_dd: pt.strategy_dd,
        spy_dd: pt.spy_dd,
      })),
    [rawCurve, capital]
  );

  const yearlyData = useMemo(() => {
    if (horizon === "2000") return strategy.yearly_returns;
    return strategy.yearly_returns.filter((y) => parseInt(y.year.replace("*", ""), 10) >= 2006);
  }, [strategy, horizon]);

  const beatSpyYears = useMemo(
    () => yearlyData.filter((y) => y.alpha > 0).length,
    [yearlyData]
  );

  const regimeTheme = getRegimeTheme(strategy.live.regime);
  const RegimeIcon = regimeTheme.icon;

  const handleCapitalChange = (val: string) => {
    setCapitalInput(val);
    const cleaned = Number(val.replace(/[^0-9.]/g, ""));
    if (!Number.isNaN(cleaned) && cleaned >= 1_000 && cleaned <= 100_000_000) {
      setCapital(cleaned);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-desk-accent">
            Long-Term Retirement Planner · Low-Cost 1x ETFs
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-desk-text sm:text-3xl">
            All-Weather IRA Strategy
          </h1>
          <p className="mt-1 text-sm text-desk-secondary">
            Simple, once-a-month ETF investing built to grow with the S&amp;P 500 while protecting against major crashes.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 self-start rounded-lg border border-desk-border bg-desk-card px-3 py-2 text-xs text-desk-secondary sm:self-auto">
          <Calendar className="h-3.5 w-3.5 text-desk-accent" />
          <span>
            Data as of <strong className="font-mono text-desk-text">{data.as_of_date}</strong> · Check monthly at month-end
          </span>
        </div>
      </div>

      {/* Step 1: Strategy Picker */}
      <section>
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-desk-tertiary">
            1. Choose Your Plan
          </h2>
          <span className="text-xs text-desk-secondary">All 4 plans use zero leverage and zero options</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {data.strategies.map((s) => {
            const active = s.id === strategy.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedId(s.id)}
                className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                  active
                    ? "border-desk-accent bg-desk-raised ring-1 ring-desk-accent/40"
                    : "border-desk-border bg-desk-card hover:border-desk-secondary/50 hover:bg-desk-raised/50"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-base font-bold text-desk-text">{s.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        active
                          ? "bg-desk-accent/20 text-desk-accent"
                          : "bg-desk-header text-desk-secondary"
                      }`}
                    >
                      {s.badge}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-desk-secondary">{s.tagline}</p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-desk-border/70 pt-2.5 font-mono text-xs">
                  <span className="text-emerald-400">
                    {horizon === "2000" ? s.metrics_2000.cagr_pct : s.metrics_2006.cagr_pct}%/yr
                  </span>
                  <span className="text-desk-secondary">
                    DD {horizon === "2000" ? s.metrics_2000.max_dd_pct : s.metrics_2006.max_dd_pct}%
                  </span>
                  <span className="text-desk-tertiary">{s.etf_count} ETFs</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2: Plain-English Traffic-Light Status Banner */}
      <section className={`rounded-xl border p-5 ${regimeTheme.border} ${regimeTheme.bg}`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${regimeTheme.badgeBg} text-slate-950`}>
              <RegimeIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold uppercase ${regimeTheme.badgeBg} text-slate-950`}>
                  {strategy.live.regime} LIGHT
                </span>
                <span className={`text-sm font-semibold ${regimeTheme.text}`}>
                  {strategy.live.copy.label}
                </span>
                {strategy.id.endsWith("-rp") && (
                  <span className="rounded-md border border-desk-border bg-desk-card/80 px-2 py-0.5 font-mono text-xs text-desk-secondary">
                    Downturn confirm streak: {strategy.live.red_streak}/2 months
                  </span>
                )}
              </div>
              <h3 className="mt-1.5 text-lg font-bold text-desk-text">{strategy.live.copy.headline}</h3>
              <p className="mt-0.5 text-sm text-desk-secondary">{strategy.live.copy.detail}</p>
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:grid-cols-3 lg:w-auto">
            <div className="rounded-lg border border-desk-border/80 bg-desk-card/90 px-3 py-2">
              <div className="text-[11px] text-desk-tertiary">S&amp;P 500 vs 200d Avg</div>
              <div className={`font-mono text-sm font-bold ${data.market.spy_vs_sma200_pct >= 0 ? "text-emerald-400" : "text-amber-300"}`}>
                {data.market.spy_vs_sma200_pct >= 0 ? "+" : ""}
                {data.market.spy_vs_sma200_pct.toFixed(2)}%
              </div>
            </div>
            <div className="rounded-lg border border-desk-border/80 bg-desk-card/90 px-3 py-2">
              <div className="text-[11px] text-desk-tertiary">10-Month Trend</div>
              <div className={`font-mono text-sm font-bold ${data.market.spy_10m_ret_pct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {data.market.spy_10m_ret_pct >= 0 ? "+" : ""}
                {data.market.spy_10m_ret_pct.toFixed(2)}%
              </div>
            </div>
            <div className="col-span-2 rounded-lg border border-desk-border/80 bg-desk-card/90 px-3 py-2 sm:col-span-1">
              <div className="text-[11px] text-desk-tertiary">Top Ranked ETF</div>
              <div className="font-mono text-sm font-bold text-desk-text">
                {strategy.live.ranked_factors[0]}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Step 3: Account Size + Pie Chart + Shopping List */}
      <section className="rounded-xl border border-desk-border bg-desk-card p-5">
        <div className="flex flex-col gap-4 border-b border-desk-border pb-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-base font-bold text-desk-text">
              2. Today&apos;s Exact Allocation &amp; Shopping List ({strategy.name})
            </h2>
            <p className="text-xs text-desk-secondary">
              Enter your account balance to see exact dollar amounts and fractional shares to hold (100% invested).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-desk-tertiary">
                $
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={capitalInput}
                onChange={(e) => handleCapitalChange(e.target.value)}
                aria-label="Account balance in dollars"
                className="w-36 rounded-lg border border-desk-border bg-desk-header py-1.5 pl-7 pr-3 font-mono text-sm font-semibold text-desk-text focus:border-desk-accent focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {PRESET_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setCapital(amt);
                    setCapitalInput(String(amt));
                  }}
                  className={`rounded-md px-2 py-1 font-mono text-xs transition-colors ${
                    capital === amt
                      ? "bg-desk-accent text-slate-950 font-bold"
                      : "bg-desk-header text-desk-secondary hover:text-desk-text"
                  }`}
                >
                  {fmtCompactUsd(amt)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Pie / Donut Chart */}
          <div className="flex flex-col items-center justify-center lg:col-span-5">
            <div className="relative h-64 w-full max-w-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={activeAllocs}
                    dataKey="weight_pct"
                    nameKey="ticker"
                    cx="50%"
                    cy="50%"
                    innerRadius={68}
                    outerRadius={105}
                    paddingAngle={2.5}
                    stroke="#0d1117"
                    strokeWidth={2}
                  >
                    {activeAllocs.map((entry) => (
                      <Cell key={entry.ticker} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#161b22",
                      borderColor: "#30363d",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                    formatter={(value: unknown, _name: unknown, props: { payload?: { name?: string; ticker?: string } }) => {
                      const pct = Number(value);
                      return [
                        `${pct.toFixed(0)}% (${fmtUsd((capital * pct) / 100)})`,
                        `${props.payload?.ticker} — ${props.payload?.name}`,
                      ];
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] uppercase tracking-wider text-desk-tertiary">Total</span>
                <span className="font-mono text-lg font-bold text-desk-text">{fmtCompactUsd(capital)}</span>
                <span className={`mt-0.5 text-[11px] font-semibold ${regimeTheme.text}`}>
                  {strategy.live.regime}
                </span>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              {activeAllocs.map((a) => (
                <div key={a.ticker} className="flex items-center gap-1.5 text-xs text-desk-secondary">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: a.color }} />
                  <span className="font-mono font-semibold text-desk-text">{a.ticker}</span>
                  <span>{a.weight_pct.toFixed(0)}%</span>
                </div>
              ))}
            </div>
          </div>

          {/* Shopping List Table */}
          <div className="flex flex-col justify-between lg:col-span-7">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-desk-border text-xs uppercase tracking-wider text-desk-tertiary">
                    <th className="pb-2 pr-3">ETF</th>
                    <th className="pb-2 pr-3">What It Owns</th>
                    <th className="pb-2 pr-3 text-right">Share %</th>
                    <th className="pb-2 pr-3 text-right">Target $</th>
                    <th className="pb-2 pr-3 text-right">Price</th>
                    <th className="pb-2 text-right">Est. Shares</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-desk-border/50">
                  {shoppingList.rows.map((row) => (
                    <tr key={row.ticker} className={row.weight_pct === 0 ? "opacity-45" : ""}>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                          <span className="font-mono font-bold text-desk-text">{row.ticker}</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="text-xs font-medium text-desk-text">{row.name}</div>
                        <div className="text-[11px] text-desk-tertiary">
                          {row.role} · {row.er_pct.toFixed(2)}% fee
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-xs font-semibold text-desk-text">
                        {row.weight_pct.toFixed(0)}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-xs text-desk-text">
                        {fmtUsd(row.targetUsd)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-xs text-desk-secondary">
                        {fmtUsd(row.price, 2)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-sm font-bold text-desk-accent">
                        {row.shares > 0
                          ? row.shares.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })
                          : "0.000"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-desk-secondary">
              <button
                type="button"
                onClick={() => setShowZeroAllocs((v) => !v)}
                className="text-desk-accent hover:underline"
              >
                {showZeroAllocs
                  ? "Hide inactive (0%) ETFs"
                  : `Show all ${strategy.etf_count} ETFs (including ${strategy.etf_count - activeAllocs.length} inactive)`}
              </button>
              <span className="font-mono text-[11px] text-desk-tertiary">
                Fractional shares shown · On whole-share brokers (e.g., Schwab), round down.
              </span>
            </div>

            {/* Fee Savings Banner */}
            <div className="mt-4 flex items-center gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs">
              <PiggyBank className="h-5 w-5 shrink-0 text-emerald-400" />
              <div className="text-desk-secondary">
                <strong className="text-emerald-300">
                  Estimated Fee Savings: {fmtUsd(annualFeeSavings)}/year
                </strong>{" "}
                — You pay <strong className="font-mono text-desk-text">{strategy.live.weighted_er_pct.toFixed(3)}%</strong> (
                {fmtUsd(annualFeeDiy)}/yr) in ETF fees vs.{" "}
                <span className="font-mono">{ADVISOR_FEE_PCT}%</span> ({fmtUsd(annualFeeAdvisor)}/yr) for a typical wealth-advisor account.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Step 4: Key Historical Metrics + Horizon Toggle */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-desk-tertiary">
            3. Historical Track Record (Includes 3 bps Trading Costs)
          </h2>
          <div className="inline-flex rounded-lg border border-desk-border bg-desk-card p-1 text-xs">
            <button
              type="button"
              onClick={() => setHorizon("2000")}
              className={`rounded-md px-3 py-1 font-medium transition-colors ${
                horizon === "2000" ? "bg-desk-raised text-desk-text" : "text-desk-secondary hover:text-desk-text"
              }`}
            >
              27 Years (2000–2026 · incl. Dot-Com)
            </button>
            <button
              type="button"
              onClick={() => setHorizon("2006")}
              className={`rounded-md px-3 py-1 font-medium transition-colors ${
                horizon === "2006" ? "bg-desk-raised text-desk-text" : "text-desk-secondary hover:text-desk-text"
              }`}
            >
              20 Years (2006–2026)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-desk-border bg-desk-card p-4">
            <div className="flex items-center justify-between text-xs text-desk-tertiary">
              <span>{fmtCompactUsd(capital)} Grew To</span>
              <TrendingUp className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-400">{fmtCompactUsd(scaledEndUsd)}</div>
            <div className="mt-1 text-xs text-desk-secondary">
              vs. S&amp;P 500: <span className="font-mono text-desk-text">{fmtCompactUsd(scaledSpyEndUsd)}</span> · Advisor:{" "}
              <span className="font-mono">{fmtCompactUsd(scaledMsEndUsd)}</span>
            </div>
          </div>

          <div className="rounded-xl border border-desk-border bg-desk-card p-4">
            <div className="text-xs text-desk-tertiary">Average Yearly Return</div>
            <div className="mt-1 font-mono text-2xl font-bold text-desk-text">{metrics.cagr_pct.toFixed(2)}%</div>
            <div className="mt-1 text-xs text-desk-secondary">
              vs. S&amp;P 500: <span className="font-mono text-desk-text">{spyBench.cagr_pct.toFixed(2)}%</span>{" "}
              <span className="text-emerald-400">
                (+{(metrics.cagr_pct - spyBench.cagr_pct).toFixed(2)}%/yr)
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-desk-border bg-desk-card p-4">
            <div className="flex items-center justify-between text-xs text-desk-tertiary">
              <span>Worst Drop (Max Drawdown)</span>
              <ShieldCheck className="h-4 w-4 text-sky-400" />
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-sky-400">{metrics.max_dd_pct.toFixed(1)}%</div>
            <div className="mt-1 text-xs text-desk-secondary">
              vs. S&amp;P 500: <span className="font-mono text-rose-400">{spyBench.max_dd_pct.toFixed(1)}%</span> (more than cut in half)
            </div>
          </div>

          <div className="rounded-xl border border-desk-border bg-desk-card p-4">
            <div className="text-xs text-desk-tertiary">Years Beating S&amp;P 500</div>
            <div className="mt-1 font-mono text-2xl font-bold text-desk-text">
              {beatSpyYears} / {yearlyData.length}
            </div>
            <div className="mt-1 text-xs text-desk-secondary">
              ~<span className="font-mono text-desk-text">{metrics.trades_per_year ?? 5}</span> trades/yr · 20Y MC Beat SPY:{" "}
              <span className="font-mono text-emerald-400">{strategy.mc_2006.beat_spy_pct}%</span>
            </div>
          </div>
        </div>

        {/* Interactive Charts Card */}
        <div className="rounded-xl border border-desk-border bg-desk-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg border border-desk-border bg-desk-header p-1 text-xs">
              {[
                { id: "growth", label: "Portfolio Growth" },
                { id: "drawdown", label: "Worst Drops (Drawdown)" },
                { id: "yearly", label: "Year-by-Year Results" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setChartTab(t.id as "growth" | "drawdown" | "yearly")}
                  className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                    chartTab === t.id ? "bg-desk-raised text-desk-text" : "text-desk-secondary hover:text-desk-text"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {chartTab === "growth" && (
              <button
                type="button"
                onClick={() => setLogScale((v) => !v)}
                className="rounded-md border border-desk-border bg-desk-header px-2.5 py-1 text-xs text-desk-secondary hover:text-desk-text"
              >
                Scale: <strong className="text-desk-text">{logScale ? "Log (Recommended)" : "Linear"}</strong>
              </button>
            )}

            {chartTab === "yearly" && (
              <div className="inline-flex rounded-md border border-desk-border bg-desk-header p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setYearlyMode("returns")}
                  className={`rounded px-2.5 py-1 ${yearlyMode === "returns" ? "bg-desk-raised text-desk-text" : "text-desk-secondary"}`}
                >
                  Annual Returns
                </button>
                <button
                  type="button"
                  onClick={() => setYearlyMode("alpha")}
                  className={`rounded px-2.5 py-1 ${yearlyMode === "alpha" ? "bg-desk-raised text-desk-text" : "text-desk-secondary"}`}
                >
                  Extra Return vs S&amp;P 500
                </button>
              </div>
            )}
          </div>

          <div className="h-[360px] w-full">
            {chartTab === "growth" && (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
                  <CartesianGrid stroke="#21262d" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={{ fill: "#8b949e", fontSize: 11 }} minTickGap={36} />
                  <YAxis
                    scale={logScale ? "log" : "auto"}
                    domain={logScale ? ["auto", "auto"] : [0, "auto"]}
                    tick={{ fill: "#8b949e", fontSize: 11 }}
                    tickFormatter={(v) => fmtCompactUsd(Number(v))}
                    width={62}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#161b22", borderColor: "#30363d", borderRadius: "8px", fontSize: "12px" }}
                    formatter={(v: unknown) => fmtUsd(Number(v))}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Line type="monotone" dataKey="strategy" name={strategy.name} stroke="#10b981" strokeWidth={2.6} dot={false} />
                  <Line type="monotone" dataKey="spy" name="100% S&P 500 (SPY)" stroke="#3b82f6" strokeWidth={1.8} strokeDasharray="5 4" dot={false} />
                  <Line type="monotone" dataKey="ms" name="Typical 1.11% Advisor" stroke="#f43f5e" strokeWidth={1.4} strokeDasharray="2 3" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}

            {chartTab === "drawdown" && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
                  <CartesianGrid stroke="#21262d" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={{ fill: "#8b949e", fontSize: 11 }} minTickGap={36} />
                  <YAxis domain={[-60, 0]} tick={{ fill: "#8b949e", fontSize: 11 }} tickFormatter={(v) => `${v}%`} width={48} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#161b22", borderColor: "#30363d", borderRadius: "8px", fontSize: "12px" }}
                    formatter={(v: unknown) => `${Number(v).toFixed(1)}%`}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <ReferenceLine y={-25} stroke="#eab308" strokeDasharray="4 4" label={{ value: "-25% Target", fill: "#eab308", fontSize: 10, position: "insideBottomRight" }} />
                  <Area type="monotone" dataKey="spy_dd" name="100% S&P 500 Drop" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.18} />
                  <Area type="monotone" dataKey="strategy_dd" name={`${strategy.name} Drop`} stroke="#10b981" fill="#10b981" fillOpacity={0.32} />
                </AreaChart>
              </ResponsiveContainer>
            )}

            {chartTab === "yearly" && yearlyMode === "returns" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearlyData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#21262d" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="year" tick={{ fill: "#8b949e", fontSize: 10 }} interval={0} angle={-35} textAnchor="end" height={44} />
                  <YAxis tick={{ fill: "#8b949e", fontSize: 11 }} tickFormatter={(v) => `${v}%`} width={48} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#161b22", borderColor: "#30363d", borderRadius: "8px", fontSize: "12px" }}
                    formatter={(v: unknown) => `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(2)}%`}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <ReferenceLine y={0} stroke="#6e7681" />
                  <Bar dataKey="strategy" name={strategy.name} fill="#10b981" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="spy" name="100% S&P 500 (SPY)" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}

            {chartTab === "yearly" && yearlyMode === "alpha" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearlyData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#21262d" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="year" tick={{ fill: "#8b949e", fontSize: 10 }} interval={0} angle={-35} textAnchor="end" height={44} />
                  <YAxis tick={{ fill: "#8b949e", fontSize: 11 }} tickFormatter={(v) => `${v}%`} width={48} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#161b22", borderColor: "#30363d", borderRadius: "8px", fontSize: "12px" }}
                    formatter={(v: unknown) => `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(2)}%`}
                  />
                  <ReferenceLine y={0} stroke="#6e7681" />
                  <Bar dataKey="alpha" name={`${strategy.name} minus S&P 500`} radius={[3, 3, 0, 0]}>
                    {yearlyData.map((entry) => (
                      <Cell key={entry.year} fill={entry.alpha >= 0 ? "#10b981" : "#f43f5e"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      {/* Step 5: Plain-English 3-Step Guide */}
      <section className="rounded-xl border border-desk-border bg-desk-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-desk-accent" />
          <h2 className="text-sm font-bold text-desk-text">How to Follow This Plan (No Trading Experience Needed)</h2>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs leading-relaxed text-desk-secondary">
          <div className="rounded-lg border border-desk-border/70 bg-desk-header/60 p-3.5">
            <div className="font-bold text-desk-text">Step 1: Check Once a Month</div>
            <p className="mt-1">
              Open this page on the <strong>last trading day of the month</strong> after 4:00 PM ET. Ignore daily market news and mid-month swings.
            </p>
          </div>
          <div className="rounded-lg border border-desk-border/70 bg-desk-header/60 p-3.5">
            <div className="font-bold text-desk-text">Step 2: Only Trade If It Moved &gt; 5%</div>
            <p className="mt-1">
              If the traffic light didn&apos;t change and your current ETFs are within <strong>5%</strong> of the pie chart above, <strong>do nothing</strong>. You will only trade about 5 times a year.
            </p>
          </div>
          <div className="rounded-lg border border-desk-border/70 bg-desk-header/60 p-3.5">
            <div className="font-bold text-desk-text">Step 3: Use Limit Orders Next Morning</div>
            <p className="mt-1">
              On the first trading day of the new month between <strong>9:35 and 10:00 AM ET</strong>, sell reduced ETFs first, then buy the exact target dollar amounts (or fractional shares; round down if your broker only supports whole ETF shares).
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-start gap-2 text-[11px] text-desk-tertiary">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            Honest note: No strategy beats the S&amp;P 500 every single year. In choppy sideways markets (like 2011 or 2015) or sharp rebound years (like 2019), this plan can lag the S&amp;P 500 by 3%–8% before pulling ahead during bear markets (like 2000–2002, 2008, and 2022). Historical results use exact underlying Vanguard/index total-return proxies prior to newer ETF launch dates and include 3 bps round-trip trading costs.
          </p>
        </div>
      </section>
    </div>
  );
}
