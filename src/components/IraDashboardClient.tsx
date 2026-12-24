"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle } from "lucide-react";
import type { IraDashboardState, IraStrategy } from "@/lib/ira-data";
import {
  dollarCostAverage,
  fmtMoney,
  fmtSigned,
  longestUnderwater,
  monthLabel,
  nextMonthEndCheck,
  notableYears,
  rollingStat,
  upDownYears,
} from "@/lib/ira-stats";

const ADVISOR_FEE_PCT = 1.17;
const PRESET_AMOUNTS = [10_000, 50_000, 100_000, 500_000];
const DCA_AMOUNTS = [250, 500, 1000];
const DCA_SCHEDULES: { every: number; label: string }[] = [
  { every: 1, label: "Every month" },
  { every: 2, label: "Every 2 months" },
  { every: 3, label: "Every 3 months" },
];

// One color per series everywhere on the page; green, yellow and red are kept for the traffic light.
const PLAN = "#6CB4FF";
const SPY = "#F2A65A";
const GRID = "#1E2733";
const AXIS = "#A3AEBC";
const TOOLTIP = { backgroundColor: "#121821", borderColor: "#253041", borderRadius: "8px", fontSize: "13px" };

/** Plain names for the strategy codes; the code is always shown beside the name. */
const PLAIN_NAMES: Record<string, { name: string; best: string }> = {
  "awc-7-rp": { name: "Steady Core", best: "Best for beginners. Fewest trades." },
  "awm-9-rp": { name: "Growth Tilt", best: "Highest growth. More in tech during good markets." },
  "awm-9": { name: "Growth Tilt, fast exit", best: "Moves to defense after one bad month." },
  "awc-7": { name: "Classic Core", best: "The original. Defends after one bad month." },
};

function plain(s: IraStrategy) {
  return PLAIN_NAMES[s.id] || { name: s.full_name || s.name, best: s.tagline };
}

function fmtUsd(val: number, decimals = 0): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  }).format(val);
}

const LIGHTS = {
  GREEN: { dot: "bg-emerald-400", text: "text-emerald-300", border: "border-emerald-500/50", word: "green" },
  YELLOW: { dot: "bg-amber-400", text: "text-amber-300", border: "border-amber-500/50", word: "yellow" },
  RED: { dot: "bg-rose-400", text: "text-rose-300", border: "border-rose-500/50", word: "red" },
} as const;

function tradingDaysOld(asOf: string, now: Date): number {
  const start = new Date(`${asOf}T12:00:00Z`);
  if (Number.isNaN(start.getTime())) return 0;
  const et = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const end = new Date(Date.UTC(et.getFullYear(), et.getMonth(), et.getDate(), 12));
  const closed = et.getHours() >= 17;
  let n = 0;
  const d = new Date(start);
  d.setUTCDate(d.getUTCDate() + 1);
  while (d <= end) {
    const dow = d.getUTCDay();
    const isToday = d.getTime() === end.getTime();
    if (dow !== 0 && dow !== 6 && (!isToday || closed)) n += 1;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return n;
}

function Toggle<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="text-[13px] text-desk-secondary">{label}</span>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-[44px] rounded-control border px-3.5 text-sm transition-colors ${
            o.value === value
              ? "border-desk-accent bg-desk-raised font-semibold text-desk-text"
              : "border-desk-borderStrong text-desk-secondary hover:text-desk-text"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Two bars on a shared scale: the plan in blue, the S&P 500 in orange. */
function PairBars({ plan, spy, planLabel, spyLabel }: { plan: number; spy: number; planLabel: string; spyLabel: string }) {
  const max = Math.max(Math.abs(plan), Math.abs(spy), 0.0001);
  const signed = plan < 0 || spy < 0;
  const row = (v: number, color: string, label: string) => {
    const w = (Math.abs(v) / max) * (signed ? 50 : 100);
    const left = signed ? (v >= 0 ? 50 : 50 - w) : 0;
    return (
      <div className="flex items-center gap-3">
        <div className="relative h-3 flex-1 rounded-full bg-desk-bg">
          {signed && <span className="absolute left-1/2 top-[-3px] h-[18px] w-px bg-desk-borderStrong" />}
          <div className="absolute h-3 rounded-full" style={{ left: `${left}%`, width: `${Math.max(w, 1)}%`, backgroundColor: color }} />
        </div>
        <span className="w-36 shrink-0 font-mono text-sm font-bold tabular-nums" style={{ color }}>
          {label}
        </span>
      </div>
    );
  };
  return (
    <div className="space-y-2">
      {row(plan, PLAN, planLabel)}
      {row(spy, SPY, spyLabel)}
    </div>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-card border border-desk-border bg-desk-card p-4 sm:p-6 ${className}`}>{children}</div>;
}

export function IraDashboardClient({ data }: { data: IraDashboardState }) {
  // Only the RP (2-month confirm) versions are offered; fall back to the full list if the feed has none.
  const plans = useMemo(() => {
    const rp = data.strategies.filter((s) => s.id.endsWith("-rp"));
    return rp.length > 0 ? rp : data.strategies;
  }, [data.strategies]);
  const [selectedId, setSelectedId] = useState<string>(plans[0]?.id || "awc-7-rp");
  const [capital, setCapital] = useState<number>(100_000);
  const [capitalInput, setCapitalInput] = useState<string>("100,000");
  const [horizon, setHorizon] = useState<"2000" | "2006">("2000");
  const [chartTab, setChartTab] = useState<"growth" | "drawdown" | "yearly">("growth");
  const [logScale, setLogScale] = useState(false);
  const [showZeroAllocs, setShowZeroAllocs] = useState(false);
  const [dcaAmount, setDcaAmount] = useState<number>(500);
  const [dcaEvery, setDcaEvery] = useState<number>(1);
  // Clock-dependent text is filled in after mount so server and browser never disagree.
  const [clock, setClock] = useState<{ daysOld: number; nextCheck: string } | null>(null);

  useEffect(() => {
    const now = new Date();
    setClock({ daysOld: tradingDaysOld(data.as_of_date, now), nextCheck: nextMonthEndCheck(now) });
  }, [data.as_of_date]);

  const strategy: IraStrategy = useMemo(
    () => plans.find((s) => s.id === selectedId) || plans[0],
    [plans, selectedId],
  );
  const names = plain(strategy);

  const metrics = horizon === "2000" ? strategy.metrics_2000 : strategy.metrics_2006;
  const spyBench = horizon === "2000" ? data.benchmarks.spy_2000 : data.benchmarks.spy_2006;
  const curve = horizon === "2000" ? strategy.curve_2000 : strategy.curve_2006;
  const firstPt = curve[0];
  const lastPt = curve[curve.length - 1];
  const startYear = firstPt?.date.slice(0, 4) || horizon;

  const yearly = useMemo(() => {
    if (horizon === "2000") return strategy.yearly_returns;
    return strategy.yearly_returns.filter((y) => parseInt(y.year.replace("*", ""), 10) >= 2006);
  }, [strategy, horizon]);

  const stats = useMemo(() => {
    return {
      roll5: rollingStat(curve, 60),
      roll10: rollingStat(curve, 120),
      planWait: longestUnderwater(curve, "strategy_mult"),
      spyWait: longestUnderwater(curve, "spy_mult"),
      rows: notableYears(yearly),
      upDown: upDownYears(yearly),
    };
  }, [curve, yearly]);

  const dca = useMemo(() => dollarCostAverage(curve, dcaAmount, dcaEvery), [curve, dcaAmount, dcaEvery]);

  const chartData = useMemo(
    () =>
      curve.map((pt) => ({
        date: pt.date,
        strategy: Math.round(pt.strategy_mult * capital),
        spy: Math.round(pt.spy_mult * capital),
        strategy_dd: pt.strategy_dd,
        spy_dd: pt.spy_dd,
      })),
    [curve, capital],
  );

  const allocations = strategy.live.allocations;
  const activeAllocs = allocations.filter((a) => a.weight_pct > 0);
  const idleAllocs = allocations.filter((a) => a.weight_pct === 0);
  const shownAllocs = showZeroAllocs ? allocations : activeAllocs;
  const isStock = (role: string) => /stock/i.test(role);
  const stockPct = Math.round(activeAllocs.filter((a) => isStock(a.role)).reduce((s, a) => s + a.weight_pct, 0));
  const safePct = Math.max(0, 100 - stockPct);

  const annualFeeDiy = (capital * strategy.live.weighted_er_pct) / 100;
  const annualFeeAdvisor = (capital * ADVISOR_FEE_PCT) / 100;

  const light = LIGHTS[strategy.live.regime] || LIGHTS.YELLOW;
  const isRp = strategy.id.endsWith("-rp");
  const planEnd = (lastPt?.strategy_mult || 1) * capital;
  const spyEnd = (lastPt?.spy_mult || 1) * capital;
  const planDrop = Math.abs(metrics.max_dd_pct);
  const spyDrop = Math.abs(spyBench.max_dd_pct);
  const stale = clock !== null && clock.daysOld >= 2;
  const spyVs200 = data.market.spy_vs_sma200_pct;

  const handleCapitalChange = (val: string) => {
    setCapitalInput(val);
    const cleaned = Number(val.replace(/[^0-9.]/g, ""));
    if (!Number.isNaN(cleaned) && cleaned >= 1_000 && cleaned <= 100_000_000) setCapital(cleaned);
  };

  const playbook: { key: "GREEN" | "YELLOW" | "RED"; hold: string; when: string }[] = [
    {
      key: "GREEN",
      hold: `100% stocks: ${strategy.green_split.replace("#1", "the top-ranked fund").replace("#2", "the second-ranked fund")}`,
      when: "No caution or downturn signal",
    },
    {
      key: "YELLOW",
      hold: strategy.live.regime === "YELLOW" ? `${stockPct}% stocks, ${safePct}% safe assets` : "Part stocks, part safe assets",
      when: "S&P 500 below its 200-day average, or volatility elevated",
    },
    {
      key: "RED",
      hold: `Stocks cut to a floor of ${strategy.red_floor}; the rest in defensive funds such as ${strategy.defensive_bond}`,
      when: `${strategy.red_rule}${isRp ? ` (now ${strategy.live.red_streak} of 2)` : ""}`,
    },
  ];

  const mc = strategy.mc_2006;
  const mcMax = mc.p90_m * 1.15;

  return (
    <div className="space-y-7 pb-12">
      {/* Promise: two numbers against the S&P 500 */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex flex-col justify-center gap-4 lg:col-span-6">
          <p className="text-[13px] font-semibold uppercase tracking-widest text-desk-accent">All-Weather IRA Plan</p>
          <h1 className="text-3xl font-bold leading-[1.1] tracking-tight text-desk-text sm:text-[44px]">
            Grow with the S&amp;P 500. Fall about half as far.
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-desk-secondary sm:text-[17px]">
            {strategy.etf_count} low-cost index funds, checked once a month. A traffic light tells you how much to keep in
            stocks and how much in safe assets.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
            <span className="rounded-full border border-amber-500/60 px-3 py-1 font-semibold text-amber-300">
              Simulated history, not live results
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${
                stale ? "border-amber-500/60 text-amber-300" : "border-desk-border text-desk-secondary"
              }`}
            >
              {stale && <AlertTriangle className="h-3.5 w-3.5" />}
              Data as of {data.as_of_date}
              {clock && clock.daysOld >= 2 && <strong>· {clock.daysOld} trading days old</strong>}
            </span>
          </div>
        </div>

        <Card className="space-y-3.5 lg:col-span-3">
          <div className="text-[13px] text-desk-secondary">Growth per year since {startYear}</div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-4xl font-bold tabular-nums sm:text-[44px]" style={{ color: PLAN }}>
              {metrics.cagr_pct.toFixed(2)}%
            </span>
            <span className="text-[13px] text-desk-secondary">{names.name}</span>
          </div>
          <div className="h-3 rounded-full bg-desk-bg">
            <div className="h-3 rounded-full" style={{ width: "100%", backgroundColor: PLAN }} />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-bold tabular-nums" style={{ color: SPY }}>
              {spyBench.cagr_pct.toFixed(2)}%
            </span>
            <span className="text-[13px] text-desk-secondary">S&amp;P 500</span>
          </div>
          <div className="h-3 rounded-full bg-desk-bg">
            <div
              className="h-3 rounded-full"
              style={{ width: `${Math.min(100, (spyBench.cagr_pct / metrics.cagr_pct) * 100)}%`, backgroundColor: SPY }}
            />
          </div>
          <p className="text-[13px] text-desk-secondary">
            {fmtUsd(capital)} became {fmtMoney(planEnd)}, against {fmtMoney(spyEnd)} in the S&amp;P 500.
          </p>
        </Card>

        <Card className="space-y-3.5 lg:col-span-3">
          <div className="text-[13px] text-desk-secondary">Worst drop from a high</div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-4xl font-bold tabular-nums sm:text-[44px]" style={{ color: PLAN }}>
              −{planDrop.toFixed(1)}%
            </span>
            <span className="text-[13px] text-desk-secondary">{names.name}</span>
          </div>
          <div className="h-3 rounded-full bg-desk-bg">
            <div className="h-3 rounded-full" style={{ width: `${Math.min(100, (planDrop / spyDrop) * 100)}%`, backgroundColor: PLAN }} />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-bold tabular-nums" style={{ color: SPY }}>
              −{spyDrop.toFixed(1)}%
            </span>
            <span className="text-[13px] text-desk-secondary">S&amp;P 500</span>
          </div>
          <div className="h-3 rounded-full bg-desk-bg">
            <div className="h-3 rounded-full" style={{ width: "100%", backgroundColor: SPY }} />
          </div>
          <p className="text-[13px] text-desk-secondary">
            On {fmtUsd(capital)}, that is a {fmtUsd((capital * planDrop) / 100)} dip instead of {fmtUsd((capital * spyDrop) / 100)}.
          </p>
        </Card>
      </section>

      {/* Plan picker: every number on the page follows the selection */}
      <section className="space-y-3">
        <p className="text-sm text-desk-secondary">
          {plans.length} versions of the plan. Pick one and every number on this page follows. Not sure? Start with the
          first.
        </p>
        <div className={`grid grid-cols-2 gap-3 ${plans.length > 2 ? "xl:grid-cols-4" : ""}`}>
          {plans.map((s) => {
            const active = s.id === strategy.id;
            const m = horizon === "2000" ? s.metrics_2000 : s.metrics_2006;
            const n = plain(s);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedId(s.id)}
                className={`flex flex-col gap-2.5 rounded-card border-2 p-3 text-left transition-colors sm:p-4 ${
                  active ? "border-desk-accent bg-desk-raised" : "border-desk-border bg-desk-card hover:bg-desk-raised/60"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[15px] font-bold leading-tight text-desk-text sm:text-[17px]">{n.name}</div>
                    <div className="mt-0.5 font-mono text-[13px] text-desk-secondary">{s.name}</div>
                  </div>
                  {active && (
                    <span className="hidden rounded-full bg-desk-accent px-2.5 py-0.5 text-xs font-bold text-slate-950 sm:inline">Selected</span>
                  )}
                </div>
                <p className="hidden min-h-[40px] text-sm leading-snug text-desk-secondary sm:block">{n.best}</p>
                <div className="mt-auto flex gap-4 border-t border-desk-border pt-2.5">
                  {[
                    { v: `${m.cagr_pct.toFixed(2)}%`, l: "growth / yr", c: PLAN },
                    { v: `−${Math.abs(m.max_dd_pct).toFixed(1)}%`, l: "worst drop" },
                    { v: String(s.etf_count), l: "funds" },
                    { v: (m.trades_per_year ?? 5).toFixed(1), l: "trades / yr" },
                  ].map((x, i) => (
                    <div key={x.l} className={i > 1 ? "hidden sm:block" : ""}>
                      <div className="font-mono text-base font-bold tabular-nums text-desk-text" style={x.c ? { color: x.c } : undefined}>
                        {x.v}
                      </div>
                      <div className="text-xs text-desk-secondary">{x.l}</div>
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* This month's traffic light */}
      <section className={`grid grid-cols-1 gap-6 rounded-card border bg-desk-card p-4 sm:p-6 lg:grid-cols-2 ${light.border}`}>
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex gap-1.5 rounded-full border border-desk-border bg-desk-bg px-2.5 py-2">
              {(["GREEN", "YELLOW", "RED"] as const).map((k) => (
                <span key={k} className={`h-3.5 w-3.5 rounded-full ${strategy.live.regime === k ? LIGHTS[k].dot : "bg-desk-borderStrong"}`} />
              ))}
            </span>
            <span className={`text-[13px] font-bold uppercase tracking-widest ${light.text}`}>This month: {light.word} light</span>
          </div>
          <h2 className="text-2xl font-bold leading-tight text-desk-text sm:text-[28px]">
            Hold {stockPct}% in stocks{safePct > 0 ? ` and ${safePct}% in safe assets` : ""}.
          </h2>
          <p className="text-[15px] leading-relaxed text-desk-secondary">{strategy.live.copy.detail}</p>
          <div className="flex flex-wrap gap-2.5 text-sm">
            <span className="rounded-control bg-desk-raised px-3.5 py-2.5 text-desk-secondary">
              S&amp;P 500 is{" "}
              <strong className="text-desk-text">
                {Math.abs(spyVs200).toFixed(2)}% {spyVs200 >= 0 ? "above" : "below"}
              </strong>{" "}
              its 200-day average
            </span>
            <span className="rounded-control bg-desk-raised px-3.5 py-2.5 text-desk-secondary">
              Next check: <strong className="text-desk-text">{clock ? `${clock.nextCheck}, after 4:00 PM ET` : "month-end, after 4:00 PM ET"}</strong>
            </span>
          </div>
        </div>
        <div className="divide-y divide-desk-border text-sm">
          <div className="grid grid-cols-[84px_1fr] gap-3 pb-2.5 text-xs font-semibold uppercase tracking-wider text-desk-secondary sm:grid-cols-[96px_1fr_1fr]">
            <span>Light</span>
            <span>What you hold</span>
            <span className="hidden sm:block">When it applies</span>
          </div>
          {playbook.map((row) => {
            const current = strategy.live.regime === row.key;
            return (
              <div
                key={row.key}
                className={`grid grid-cols-[84px_1fr] gap-3 py-3 sm:grid-cols-[96px_1fr_1fr] ${current ? "-mx-2 rounded-control bg-desk-raised px-2" : ""}`}
              >
                <span className={`font-bold capitalize ${LIGHTS[row.key].text}`}>
                  {LIGHTS[row.key].word}
                  {current && <span className="block text-xs font-semibold">now</span>}
                </span>
                <span className="text-desk-text">
                  {row.hold}
                  <span className="mt-1 block text-desk-secondary sm:hidden">{row.when}</span>
                </span>
                <span className="hidden text-desk-secondary sm:block">{row.when}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* What to hold today */}
      <Card className="space-y-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="text-xl font-bold text-desk-text sm:text-[22px]">What to hold today</h2>
            <p className="mt-1 text-sm text-desk-secondary">
              <strong className="text-desk-text">{names.name}</strong> <span className="font-mono">{strategy.name}</span> · enter your
              balance to get dollar amounts and shares.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="ira-balance" className="text-[13px] text-desk-secondary">
              Your balance
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-base text-desk-secondary">$</span>
              <input
                id="ira-balance"
                type="text"
                inputMode="numeric"
                value={capitalInput}
                onChange={(e) => handleCapitalChange(e.target.value)}
                className="min-h-[44px] w-36 rounded-control border border-desk-borderStrong bg-desk-bg pl-7 pr-3 font-mono text-base font-semibold text-desk-text focus:border-desk-accent focus:outline-none"
              />
            </div>
            {PRESET_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                aria-pressed={capital === amt}
                onClick={() => {
                  setCapital(amt);
                  setCapitalInput(amt.toLocaleString("en-US"));
                }}
                className={`min-h-[44px] rounded-control border px-3.5 font-mono text-sm transition-colors ${
                  capital === amt
                    ? "border-desk-accent bg-desk-raised font-semibold text-desk-text"
                    : "border-desk-borderStrong text-desk-secondary hover:text-desk-text"
                }`}
              >
                {fmtMoney(amt)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex h-9 overflow-hidden rounded-control text-[13px] font-bold text-slate-950">
            {activeAllocs.map((a, i) => (
              <div
                key={a.ticker}
                className="flex items-center overflow-hidden whitespace-nowrap pl-3"
                style={{
                  width: `${a.weight_pct}%`,
                  backgroundColor: isStock(a.role) ? (i % 2 === 0 ? "#6CB4FF" : "#9CCBFF") : i % 2 === 0 ? "#F5CB82" : "#F2B24C",
                }}
              >
                {a.ticker} {a.weight_pct.toFixed(0)}%
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex text-[13px] text-desk-secondary">
            {stockPct > 0 && <span style={{ width: `${stockPct}%` }}>Stocks {stockPct}%</span>}
            {safePct > 0 && <span>Safe assets {safePct}%</span>}
          </div>
        </div>

        {/* Table from tablet up, stacked rows on phones */}
        <div className="hidden sm:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-desk-border text-xs uppercase tracking-wider text-desk-secondary">
                <th scope="col" className="pb-2.5 pr-3 font-semibold">Fund</th>
                <th scope="col" className="pb-2.5 pr-3 font-semibold">What it is</th>
                <th scope="col" className="pb-2.5 pr-3 text-right font-semibold">Share</th>
                <th scope="col" className="pb-2.5 pr-3 text-right font-semibold">Dollars</th>
                <th scope="col" className="pb-2.5 text-right font-semibold">Shares</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-desk-border">
              {shownAllocs.map((row) => {
                const usd = (capital * row.weight_pct) / 100;
                return (
                  <tr key={row.ticker} className={row.weight_pct === 0 ? "opacity-50" : ""}>
                    <th scope="row" className="py-3 pr-3 font-mono font-bold text-desk-text">{row.ticker}</th>
                    <td className="py-3 pr-3 text-desk-text">
                      {row.name} <span className="text-desk-secondary">· {row.role} · {row.er_pct.toFixed(2)}% fee</span>
                    </td>
                    <td className="py-3 pr-3 text-right font-mono tabular-nums text-desk-text">{row.weight_pct.toFixed(0)}%</td>
                    <td className="py-3 pr-3 text-right font-mono font-bold tabular-nums text-desk-text">{fmtUsd(usd)}</td>
                    <td className="py-3 text-right font-mono tabular-nums text-desk-secondary">
                      {(row.price > 0 ? usd / row.price : 0).toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-desk-border sm:hidden">
          {shownAllocs.map((row) => {
            const usd = (capital * row.weight_pct) / 100;
            return (
              <div key={row.ticker} className={`flex justify-between gap-3 py-3 ${row.weight_pct === 0 ? "opacity-50" : ""}`}>
                <div className="min-w-0">
                  <div className="font-mono font-bold text-desk-text">
                    {row.ticker} <span className="font-medium text-desk-secondary">{row.weight_pct.toFixed(0)}%</span>
                  </div>
                  <div className="text-[13px] text-desk-secondary">{row.name}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-[17px] font-bold tabular-nums text-desk-text">{fmtUsd(usd)}</div>
                  <div className="font-mono text-[13px] tabular-nums text-desk-secondary">
                    {(row.price > 0 ? usd / row.price : 0).toFixed(3)} sh
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-1.5 text-sm text-desk-secondary">
          <p>
            Fund fees total about {fmtUsd(annualFeeDiy)} a year on {fmtUsd(capital)}, against about {fmtUsd(annualFeeAdvisor)} for a
            typical {ADVISOR_FEE_PCT}% advisor account. Fractional shares shown; round down if your broker needs whole shares.
          </p>
          {idleAllocs.length > 0 && (
            <p>
              Also in {names.name}, at 0% this month:{" "}
              <span className="font-mono text-desk-text">{idleAllocs.map((a) => a.ticker).join(", ")}</span>.{" "}
              <button type="button" onClick={() => setShowZeroAllocs((v) => !v)} className="min-h-[32px] text-desk-accent hover:underline">
                {showZeroAllocs ? "Hide them" : "Show them in the list"}
              </button>
            </p>
          )}
        </div>
      </Card>

      {/* Proof */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-desk-text sm:text-[26px]">The proof, in simulated history</h2>
            <p className="mt-1 text-sm text-desk-secondary">
              Shown for {names.name} <span className="font-mono">{strategy.name}</span>. Month-end data with trading costs. Earlier
              years use index stand-ins for funds that did not exist yet.
            </p>
          </div>
          <Toggle
            label="Start"
            value={horizon}
            onChange={setHorizon}
            options={[
              { value: "2000", label: "In 2000" },
              { value: "2006", label: "In 2006" },
            ]}
          />
        </div>

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Toggle
              label="Chart"
              value={chartTab}
              onChange={setChartTab}
              options={[
                { value: "growth", label: `How ${fmtMoney(capital)} grew` },
                { value: "drawdown", label: "Drops from a high" },
                { value: "yearly", label: "Year by year" },
              ]}
            />
            {chartTab === "growth" && (
              <button
                type="button"
                aria-pressed={logScale}
                onClick={() => setLogScale((v) => !v)}
                title="A log scale makes equal percentage moves look equal"
                className="min-h-[44px] rounded-control border border-desk-borderStrong px-3.5 text-sm text-desk-secondary hover:text-desk-text"
              >
                {logScale ? "Switch to dollar scale" : "Switch to percentage (log) scale"}
              </button>
            )}
          </div>

          <div className="h-[300px] w-full sm:h-[360px]">
            {chartTab === "growth" && (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: AXIS, fontSize: 12 }} minTickGap={48} tickFormatter={(v) => String(v).slice(0, 4)} />
                  <YAxis
                    scale={logScale ? "log" : "auto"}
                    domain={logScale ? ["auto", "auto"] : [0, "auto"]}
                    tick={{ fill: AXIS, fontSize: 12 }}
                    tickFormatter={(v) => fmtMoney(Number(v))}
                    width={64}
                  />
                  <Tooltip contentStyle={TOOLTIP} formatter={(v: unknown) => fmtUsd(Number(v))} labelFormatter={(l) => monthLabel(String(l))} />
                  <Legend wrapperStyle={{ fontSize: "13px" }} />
                  <Line type="monotone" dataKey="spy" name={`S&P 500 · ${fmtMoney(spyEnd)}`} stroke={SPY} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="strategy" name={`${names.name} · ${fmtMoney(planEnd)}`} stroke={PLAN} strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
            {chartTab === "drawdown" && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: AXIS, fontSize: 12 }} minTickGap={48} tickFormatter={(v) => String(v).slice(0, 4)} />
                  <YAxis domain={[-60, 0]} tick={{ fill: AXIS, fontSize: 12 }} tickFormatter={(v) => `${v}%`} width={48} />
                  <Tooltip contentStyle={TOOLTIP} formatter={(v: unknown) => `${Number(v).toFixed(1)}%`} labelFormatter={(l) => monthLabel(String(l))} />
                  <Legend wrapperStyle={{ fontSize: "13px" }} />
                  <Area type="monotone" dataKey="spy_dd" name="S&P 500" stroke={SPY} fill={SPY} fillOpacity={0.18} />
                  <Area type="monotone" dataKey="strategy_dd" name={names.name} stroke={PLAN} fill={PLAN} fillOpacity={0.3} />
                </AreaChart>
              </ResponsiveContainer>
            )}
            {chartTab === "yearly" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="year" tick={{ fill: AXIS, fontSize: 11 }} interval="preserveStartEnd" minTickGap={12} />
                  <YAxis tick={{ fill: AXIS, fontSize: 12 }} tickFormatter={(v) => `${v}%`} width={48} />
                  <Tooltip contentStyle={TOOLTIP} formatter={(v: unknown) => fmtSigned(Number(v), 2)} />
                  <Legend wrapperStyle={{ fontSize: "13px" }} />
                  <ReferenceLine y={0} stroke={AXIS} />
                  <Bar dataKey="strategy" name={names.name} fill={PLAN} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="spy" name="S&P 500" fill={SPY} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
          {yearly.some((y) => y.year.includes("*")) && chartTab === "yearly" && (
            <p className="text-[13px] text-desk-secondary">* Partial year.</p>
          )}
        </Card>

        {/* Regular investing */}
        {dca && (
          <Card className="space-y-4">
            <div>
              <h3 className="text-lg font-semibold text-desk-text">If you invest a fixed amount on a schedule</h3>
              <p className="mt-1 text-sm text-desk-secondary">
                Same deposit every time since {monthLabel(firstPt.date)}, into {names.name} or into the S&amp;P 500.
              </p>
            </div>
            <div className="flex flex-wrap gap-x-7 gap-y-3">
              <Toggle
                label="Each deposit"
                value={dcaAmount}
                onChange={setDcaAmount}
                options={DCA_AMOUNTS.map((a) => ({ value: a, label: `$${a.toLocaleString("en-US")}` }))}
              />
              <Toggle
                label="How often"
                value={dcaEvery}
                onChange={setDcaEvery}
                options={DCA_SCHEDULES.map((s) => ({ value: s.every, label: s.label }))}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-control bg-desk-bg p-4">
                <div className="text-[13px] text-desk-secondary">You put in</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-desk-text">{fmtUsd(dca.invested)}</div>
                <div className="mt-1 text-[13px] text-desk-secondary">
                  {dca.deposits} deposits of ${dcaAmount.toLocaleString("en-US")}
                </div>
              </div>
              <div className="rounded-control bg-desk-bg p-4">
                <div className="text-[13px] text-desk-secondary">Worth today in {names.name}</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums" style={{ color: PLAN }}>{fmtMoney(dca.planValue)}</div>
                <div className="mt-1 text-[13px] text-desk-secondary">{dca.planReturn.toFixed(1)}% a year</div>
              </div>
              <div className="rounded-control bg-desk-bg p-4">
                <div className="text-[13px] text-desk-secondary">Worth today in the S&amp;P 500</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums" style={{ color: SPY }}>{fmtMoney(dca.spyValue)}</div>
                <div className="mt-1 text-[13px] text-desk-secondary">{dca.spyReturn.toFixed(1)}% a year</div>
              </div>
              <div className="rounded-control bg-desk-bg p-4">
                <div className="text-[13px] text-desk-secondary">Lowest point against money put in</div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums">
                  <span style={{ color: PLAN }}>{fmtSigned(dca.planLow, 0)}</span>{" "}
                  <span className="text-sm font-normal text-desk-secondary">vs</span>{" "}
                  <span style={{ color: SPY }}>{fmtSigned(dca.spyLow, 0)}</span>
                </div>
                <div className="mt-1 text-[13px] text-desk-secondary">
                  Plan in {monthLabel(dca.planLowAt)}, S&amp;P 500 in {monthLabel(dca.spyLowAt)}, after the first year
                </div>
              </div>
            </div>
            <div className="h-[260px] w-full sm:h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dca.series} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: AXIS, fontSize: 12 }} minTickGap={48} tickFormatter={(v) => String(v).slice(0, 4)} />
                  <YAxis tick={{ fill: AXIS, fontSize: 12 }} tickFormatter={(v) => fmtMoney(Number(v))} width={64} />
                  <Tooltip contentStyle={TOOLTIP} formatter={(v: unknown) => fmtUsd(Number(v))} labelFormatter={(l) => monthLabel(String(l))} />
                  <Legend wrapperStyle={{ fontSize: "13px" }} />
                  <Line type="monotone" dataKey="invested" name="Money you put in" stroke={AXIS} strokeWidth={1.5} strokeDasharray="5 4" dot={false} />
                  <Line type="monotone" dataKey="spy" name="S&P 500" stroke={SPY} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="plan" name={names.name} stroke={PLAN} strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="text-sm text-desk-secondary">
              Return per year counts each deposit from the month it went in. Deposits are placed at month-end prices, so a
              two-week schedule is not shown; in this history, how often you invest moves the result far less than the amount
              and sticking with it.
            </p>
          </Card>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <Card className="space-y-3 lg:col-span-3">
            <h3 className="text-lg font-semibold text-desk-text">The bad years, and the years it lagged</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-desk-border text-xs uppercase tracking-wider text-desk-secondary">
                    <th scope="col" className="pb-2.5 pr-3 font-semibold">Year</th>
                    <th scope="col" className="pb-2.5 pr-3 text-right font-semibold">{names.name}</th>
                    <th scope="col" className="pb-2.5 pr-3 text-right font-semibold">S&amp;P 500</th>
                    <th scope="col" className="pb-2.5 text-right font-semibold">Difference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-desk-border">
                  {stats.rows.map((r) => (
                    <tr key={r.year}>
                      <th scope="row" className="py-2.5 pr-3 font-medium text-desk-text">
                        {r.year}
                        {r.note && <span className="hidden text-desk-secondary sm:inline"> · {r.note}</span>}
                      </th>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-desk-text">{fmtSigned(r.plan)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-desk-text">{fmtSigned(r.spy)}</td>
                      <td className="py-2.5 text-right font-mono font-bold tabular-nums" style={{ color: r.diff >= 0 ? PLAN : SPY }}>
                        {fmtSigned(r.diff, 1, "")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-desk-secondary">
              In the S&amp;P 500&apos;s {stats.upDown.downYears} losing years the plan averaged {fmtSigned(stats.upDown.planDown)} against{" "}
              {fmtSigned(stats.upDown.spyDown)}. In its {stats.upDown.upYears} winning years: {fmtSigned(stats.upDown.planUp)} against{" "}
              {fmtSigned(stats.upDown.spyUp)}.
            </p>
          </Card>

          <Card className="space-y-3.5 lg:col-span-2">
            <h3 className="text-lg font-semibold text-desk-text">If you started at a bad time</h3>
            <p className="text-sm text-desk-secondary">The worst 5-year and 10-year stretches since {startYear}, as growth per year.</p>
            {stats.roll5 && (
              <>
                <div className="text-[13px] text-desk-secondary">Worst 5 years</div>
                <PairBars
                  plan={stats.roll5.planWorst}
                  spy={stats.roll5.spyWorst}
                  planLabel={`${fmtSigned(stats.roll5.planWorst)} plan`}
                  spyLabel={`${fmtSigned(stats.roll5.spyWorst)} S&P`}
                />
              </>
            )}
            {stats.roll10 && (
              <>
                <div className="text-[13px] text-desk-secondary">Worst 10 years</div>
                <PairBars
                  plan={stats.roll10.planWorst}
                  spy={stats.roll10.spyWorst}
                  planLabel={`${fmtSigned(stats.roll10.planWorst)} plan`}
                  spyLabel={`${fmtSigned(stats.roll10.spyWorst)} S&P`}
                />
              </>
            )}
            {stats.roll5 && (
              <p className="text-sm leading-relaxed text-desk-text">
                {stats.roll5.planLosing === 0
                  ? "The plan never lost money over any 5 years."
                  : `The plan lost money in ${stats.roll5.planLosing} of ${stats.roll5.windows} five-year stretches.`}{" "}
                The S&amp;P 500 lost money in {stats.roll5.spyLosing} of {stats.roll5.windows}.
              </p>
            )}
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <Card className="space-y-3.5 lg:col-span-2">
            <h3 className="text-lg font-semibold text-desk-text">Longest wait to get back to even</h3>
            <PairBars
              plan={stats.planWait.months}
              spy={stats.spyWait.months}
              planLabel={`${stats.planWait.months} months plan`}
              spyLabel={`${stats.spyWait.months} months S&P`}
            />
            <p className="text-sm text-desk-secondary">
              Plan: {monthLabel(stats.planWait.from)} to {stats.planWait.to ? monthLabel(stats.planWait.to) : "now"}. S&amp;P 500:{" "}
              {monthLabel(stats.spyWait.from)} to {stats.spyWait.to ? monthLabel(stats.spyWait.to) : "now"}.
            </p>
          </Card>

          <Card className="space-y-3.5 lg:col-span-3">
            <h3 className="text-lg font-semibold text-desk-text">What 20 years could look like for {fmtUsd(capital)}</h3>
            <div className="px-6 pb-8 pt-9">
            <div className="relative h-3 rounded-full bg-desk-bg">
              <div
                className="absolute h-3 rounded-full bg-[#25405E]"
                style={{ left: `${(mc.p5_m / mcMax) * 100}%`, width: `${((mc.p90_m - mc.p5_m) / mcMax) * 100}%` }}
              />
              <div className="absolute top-[-5px] h-[22px] w-1 rounded-sm" style={{ left: `${(mc.p50_m / mcMax) * 100}%`, backgroundColor: PLAN }} />
              <span className="absolute top-5 -translate-x-1/2 font-mono text-sm text-desk-text" style={{ left: `${(mc.p5_m / mcMax) * 100}%` }}>
                {fmtMoney(mc.p5_m * capital)}
              </span>
              <span className="absolute top-[-30px] -translate-x-1/2 font-mono text-base font-bold" style={{ left: `${(mc.p50_m / mcMax) * 100}%`, color: PLAN }}>
                {fmtMoney(mc.p50_m * capital)}
              </span>
              <span className="absolute top-5 -translate-x-1/2 font-mono text-sm text-desk-text" style={{ left: `${(mc.p90_m / mcMax) * 100}%` }}>
                {fmtMoney(mc.p90_m * capital)}
              </span>
            </div>
            </div>
            <div className="flex justify-between text-sm text-desk-secondary">
              <span>Poor run (1 in 20)</span>
              <span>Typical</span>
              <span>Strong run (1 in 10)</span>
            </div>
            <p className="text-sm leading-relaxed text-desk-text">
              Across reshuffled versions of the last 20 years, the plan finished ahead of the S&amp;P 500 in {mc.beat_spy_pct.toFixed(0)}% of
              them.
            </p>
          </Card>
        </div>
      </section>

      {/* How to follow */}
      <Card className="space-y-4">
        <h2 className="text-xl font-bold text-desk-text sm:text-[22px]">How to follow it</h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            {
              t: "Check once a month",
              d: "Open this page on the last trading day of the month, after 4:00 PM ET. Skip the daily news.",
            },
            {
              t: "Trade only if it moved",
              d: `If the light is the same and your funds are within 5 points of the targets, do nothing. Expect about ${Math.round(
                metrics.trades_per_year ?? 5,
              )} trades a year.`,
            },
            {
              t: "Place orders the next morning",
              d: "Between 9:35 and 10:00 AM ET, sell what shrank, then buy the target dollar amounts with limit orders.",
            },
          ].map((s, i) => (
            <div key={s.t}>
              <div className="font-mono font-bold text-desk-accent">{i + 1}</div>
              <h3 className="mt-1.5 text-base font-semibold text-desk-text">{s.t}</h3>
              <p className="mt-1 text-sm leading-relaxed text-desk-secondary">{s.d}</p>
            </div>
          ))}
        </div>
        <p className="border-t border-desk-border pt-4 text-sm leading-relaxed text-desk-secondary">
          <strong className="text-desk-text">What to expect.</strong> The plan trailed the S&amp;P 500 in {stats.upDown.trailed} of{" "}
          {stats.upDown.total} years
          {stats.upDown.worstLag ? `, by as much as ${Math.abs(stats.upDown.worstLag.diff).toFixed(1)} points in ${stats.upDown.worstLag.year}` : ""}.
          {stats.roll10 ? ` It beat it over ${Math.round((stats.roll10.planBeats / stats.roll10.windows) * 100)}% of 10-year stretches.` : ""} Its
          steady advantage is the smaller fall, not a higher return every year. Simulated results are not a promise of future returns.
        </p>
      </Card>
    </div>
  );
}
