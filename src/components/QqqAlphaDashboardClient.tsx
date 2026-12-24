"use client";

import { useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle } from "lucide-react";
import type { QqqAlphaDashboardState, QqqAlphaStrategy } from "@/lib/qqq-alpha-data";
import {
  DCA_SCHEDULES,
  fmtMoney,
  fmtSigned,
  investSimWeekly,
  longestUnderwaterWeekly,
  monthLabel,
  nextTradingCloseCheck,
  notableYearsQqq,
  rollingStatWeekly,
  upDownYearsQqq,
  type CurveKey,
  type ScheduleKey,
} from "@/lib/qqq-alpha-stats";

const PRESET_AMOUNTS = [10_000, 50_000, 100_000, 500_000];
const YEARLY_AMOUNTS = [3_000, 6_000, 12_000, 24_000];
type RangeKey = "max" | "10" | "5" | "3" | "1";
const RANGES: { value: RangeKey; label: string }[] = [
  { value: "max", label: "Max" },
  { value: "10", label: "10Y" },
  { value: "5", label: "5Y" },
  { value: "3", label: "3Y" },
  { value: "1", label: "1Y" },
];

// Same palette as /ira: blue for selected plan, orange for benchmark, traffic-light colors reserved for status.
const PLAN = "#6CB4FF";
const QQQ = "#F2A65A";
const GRID = "#1E2733";
const AXIS = "#A3AEBC";
const TOOLTIP = { backgroundColor: "#121821", borderColor: "#253041", borderRadius: "8px", fontSize: "13px" };

const COMPANY_NAMES: Record<string, string> = {
  AAPL: "Apple",
  GOOGL: "Alphabet",
  MSFT: "Microsoft",
  NVDA: "Nvidia",
  AMZN: "Amazon",
  SPCX: "SpaceX",
  AVGO: "Broadcom",
  META: "Meta Platforms",
  TSLA: "Tesla",
  COST: "Costco",
  NFLX: "Netflix",
  ASML: "ASML Holding",
  PEP: "PepsiCo",
  INTC: "Intel",
  CSCO: "Cisco",
  ORCL: "Oracle",
  QCOM: "Qualcomm",
  CMCSA: "Comcast",
  GILD: "Gilead Sciences",
  ADBE: "Adobe",
  PYPL: "PayPal",
  SGOV: "iShares 0–3M Treasury ETF",
  BIL: "SPDR 1–3M T-Bill ETF",
};

const PLAIN_META: Record<string, { name: string; code: string; best: string; curveKey: CurveKey }> = {
  big8_5050: {
    name: "Big Eight 50/50",
    code: "Big-8 50/50",
    best: "Steady all-rounder. Smooth in choppy sideways markets with the lowest turnover.",
    curveKey: "big8_5050",
  },
  big8_l1: {
    name: "Big Eight L1 Shield",
    code: "Big-8 L1",
    best: "Crash shield. Goes 100% T-bills in confirmed bears and re-enters early on EMA(20/200).",
    curveKey: "big8_l1",
  },
};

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

type LightKey = keyof typeof LIGHTS;

function trafficLight(targetInvested: number): LightKey {
  if (targetInvested >= 0.95) return "GREEN";
  if (targetInvested >= 0.5) return "YELLOW";
  return "RED";
}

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
      {label && <span className="text-[13px] text-desk-secondary">{label}</span>}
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

function PairBars({ plan, qqq, planLabel, qqqLabel }: { plan: number; qqq: number; planLabel: string; qqqLabel: string }) {
  const max = Math.max(Math.abs(plan), Math.abs(qqq), 0.0001);
  const signed = plan < 0 || qqq < 0;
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
      {row(qqq, QQQ, qqqLabel)}
    </div>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-card border border-desk-border bg-desk-card p-4 sm:p-6 ${className}`}>{children}</div>;
}

export function QqqAlphaDashboardClient({ data }: { data: QqqAlphaDashboardState }) {
  // Showcase strictly the 2 Big-8 strategies (Weather removed): Big Eight 50/50 and Big Eight L1 Shield.
  const plans = useMemo(() => {
    const wanted = ["big8_5050", "big8_l1"];
    const found = wanted
      .map((id) => data.strategies.find((s) => s.id === id))
      .filter((s): s is QqqAlphaStrategy => Boolean(s));
    return found.length > 0 ? found : data.strategies.slice(0, 2);
  }, [data.strategies]);

  const [selectedId, setSelectedId] = useState<string>(plans[0]?.id || "big8_5050");
  const [capital, setCapital] = useState<number>(100_000);
  const [capitalInput, setCapitalInput] = useState<string>("100,000");
  const [initial, setInitial] = useState<number>(100_000);
  const [initialInput, setInitialInput] = useState<string>("100,000");
  const [range, setRange] = useState<RangeKey>("max");
  const [recurring, setRecurring] = useState<"none" | "add">("none");
  const [dcaAmount, setDcaAmount] = useState<number>(24_000);
  const [dcaInput, setDcaInput] = useState<string>("24,000");
  const [dcaEvery, setDcaEvery] = useState<ScheduleKey>("m1");
  const [clock, setClock] = useState<{ daysOld: number; nextCheck: string } | null>(null);

  useEffect(() => {
    const now = new Date();
    setClock({ daysOld: tradingDaysOld(data.as_of_date, now), nextCheck: nextTradingCloseCheck(now) });
  }, [data.as_of_date]);

  const strategy = useMemo(() => plans.find((s) => s.id === selectedId) || plans[0], [plans, selectedId]);
  const meta = PLAIN_META[strategy.id] || {
    name: strategy.name,
    code: strategy.short_name,
    best: strategy.tagline,
    curveKey: "big8_5050" as CurveKey,
  };
  const curveKey = meta.curveKey;

  const fullCurve = data.curves.common_2011_weekly;
  const curve = useMemo(() => {
    if (range === "max") return fullCurve;
    const weeks = Math.round(Number(range) * 52);
    return fullCurve.slice(Math.max(0, fullCurve.length - 1 - weeks));
  }, [fullCurve, range]);

  const firstPt = curve[0];
  const lastPt = curve[curve.length - 1];
  const startYear = firstPt?.date.slice(0, 4) || "2011";
  const feedMetrics = range === "max" ? strategy.metrics : null;
  const feedQqq = range === "max" ? data.benchmarks.qqq_2011 : null;
  const tradesPerYear = strategy.metrics.trades_per_yr ?? (strategy.id === "big8_5050" ? 3.5 : 7.5);
  const is5050 = strategy.id === "big8_5050";
  const isL1 = strategy.id === "big8_l1";

  const yearly = useMemo(() => {
    const from = Number(startYear) + (firstPt && firstPt.date.slice(5, 7) !== "01" && range !== "max" ? 1 : 0);
    return strategy.calendar_years.filter((y) => y.year >= from);
  }, [strategy, startYear, firstPt, range]);

  const stats = useMemo(
    () => ({
      roll5: rollingStatWeekly(curve, curveKey, 5),
      roll10: rollingStatWeekly(curve, curveKey, 10),
      planWait: longestUnderwaterWeekly(curve, curveKey),
      qqqWait: longestUnderwaterWeekly(curve, "qqq"),
      rows: notableYearsQqq(yearly),
      upDown: upDownYearsQqq(yearly),
    }),
    [curve, curveKey, yearly],
  );

  const schedule = DCA_SCHEDULES.find((s) => s.key === dcaEvery) || DCA_SCHEDULES[4];
  const adding = recurring === "add" && dcaAmount > 0;
  const perDeposit = dcaAmount / schedule.perYear;
  const perDepositText = fmtUsd(perDeposit, Number.isInteger(perDeposit) ? 0 : 2);
  const sim = useMemo(
    () => investSimWeekly(curve, curveKey, initial, adding ? perDeposit : 0, schedule),
    [curve, curveKey, initial, adding, perDeposit, schedule],
  );

  const live = strategy.live;
  const lightKey = trafficLight(live.target_invested);
  const light = LIGHTS[lightKey];
  const holdings = live.holdings || [];
  const isStock = (role: string) => role === "STOCK";
  const stockHoldings = holdings.filter((h) => isStock(h.role));
  const cashHolding = holdings.find((h) => !isStock(h.role));
  const stockPct = Math.round(live.invested_after_orders * 100);
  const cashPct = Math.max(0, 100 - stockPct);
  const cashSym = cashHolding?.symbol || "SGOV";

  const planEnd = sim?.plan.end ?? 0;
  const qqqEnd = sim?.qqq.end ?? 0;
  const planReturn = !adding && feedMetrics ? feedMetrics.cagr_pct : sim?.plan.returnPct ?? 0;
  const qqqReturn = !adding && feedQqq ? feedQqq.cagr_pct : sim?.qqq.returnPct ?? 0;
  const planDrop = feedMetrics ? Math.abs(feedMetrics.max_dd_pct) : Math.abs(sim?.plan.dropPct ?? 0);
  const qqqDrop = feedQqq ? Math.abs(feedQqq.max_dd_pct) : Math.abs(sim?.qqq.dropPct ?? 0);
  const yearsAhead = yearly.filter((y) => y.diff_vs_qqq > 0).length;

  // Headline promise: always full 2011 -> latest window scaled to hold-list balance.
  const heroM = strategy.metrics;
  const heroQqq = data.benchmarks.qqq_2011;
  const heroStart = fullCurve[0]?.date.slice(0, 4) || "2011";
  const heroPlanEnd = (fullCurve[fullCurve.length - 1]?.[curveKey] || 1) * capital;
  const heroQqqEnd = (fullCurve[fullCurve.length - 1]?.qqq || 1) * capital;
  const heroPlanDrop = Math.abs(heroM.max_dd_pct);
  const heroQqqDrop = Math.abs(heroQqq.max_dd_pct);
  const stale = clock !== null && clock.daysOld >= 2;

  // Monte Carlo source: big8_5050.monte_carlo for 50/50, big8_l1.l1_mc for L1 Shield.
  const mcRoot50 = data.strategies.find((s) => s.id === "big8_5050")?.monte_carlo;
  const mcDist50 = mcRoot50?.bootstrap_5y_10k?.["50/50 Big-8 1.0x"]?.end_100k;
  const l1Mc = data.strategies.find((s) => s.id === "big8_l1")?.l1_mc;

  const mcP5 = isL1 && l1Mc ? l1Mc.end_p5 / 100_000 : mcDist50 ? mcDist50.p5 / 100_000 : 1.3;
  const mcP50 = isL1 && l1Mc ? l1Mc.end_p50 / 100_000 : mcDist50 ? mcDist50.p50 / 100_000 : 2.52;
  const mcP90 = isL1 && l1Mc ? l1Mc.end_p90 / 100_000 : mcDist50 ? mcDist50.p90 / 100_000 : 4.13;
  const mcMax = mcP90 * 1.15;
  const mcBeat10Y = isL1 && l1Mc ? l1Mc.rolling_10y_beat_qqq_pct : mcRoot50?.rolling_windows?.["10Y"]?.["50/50 Big-8 1.0x"]?.pct_gt_qqq;
  const mcCrashMdd = isL1 && l1Mc ? l1Mc.crash_med_mdd : mcRoot50?.nightmare_dotcom_gfc?.["50/50 Big-8 1.0x"]?.med_mdd;
  const mcQqqCrashMdd = isL1 && l1Mc ? l1Mc.qqq_crash_med_mdd : mcRoot50?.nightmare_dotcom_gfc?.["QQQ B&H"]?.med_mdd;

  const handleCapitalChange = (val: string) => {
    setCapitalInput(val);
    const cleaned = Number(val.replace(/[^0-9.]/g, ""));
    if (!Number.isNaN(cleaned) && cleaned >= 1_000 && cleaned <= 100_000_000) setCapital(cleaned);
  };
  const handleInitialChange = (val: string) => {
    setInitialInput(val);
    const cleaned = Number(val.replace(/[^0-9.]/g, ""));
    if (!Number.isNaN(cleaned) && cleaned >= 0 && cleaned <= 100_000_000) setInitial(cleaned);
  };
  const handleDcaChange = (val: string) => {
    setDcaInput(val);
    const cleaned = Number(val.replace(/[^0-9.]/g, ""));
    if (!Number.isNaN(cleaned) && cleaned >= 0 && cleaned <= 1_000_000) setDcaAmount(cleaned);
  };

  const playbook: { key: LightKey; hold: string; when: string }[] = is5050
    ? [
        {
          key: "GREEN",
          hold: "95–100% Big-8 stocks (minimal or no SGOV)",
          when: "Calm volatility (Vol21 ≤ ~20%) AND EMA50/200 trend is Bull",
        },
        {
          key: "YELLOW",
          hold: lightKey === "YELLOW" ? `${stockPct}% Big-8 stocks, ${cashPct}% ${cashSym}` : "50–94% Big-8 stocks, rest in SGOV",
          when: "Higher volatility in a Bull trend, or calm volatility in a Bear trend",
        },
        {
          key: "RED",
          hold: "Below 50% Big-8 stocks, majority parked in SGOV T-bills",
          when: "Bear trend (EMA50 < EMA200 × 0.975) AND elevated volatility",
        },
      ]
    : [
        {
          key: "GREEN",
          hold: "95–100% Big-8 stocks (no leverage)",
          when: "BULL or RECOVERY state AND calm volatility (Vol21 ≤ ~20%)",
        },
        {
          key: "YELLOW",
          hold: lightKey === "YELLOW" ? `${stockPct}% Big-8 stocks, ${cashPct}% ${cashSym}` : "50–94% Big-8 stocks, rest in SGOV",
          when: "BULL or RECOVERY (EMA20 > EMA200) with elevated volatility",
        },
        {
          key: "RED",
          hold: "0% Big-8 stocks — 100% parked in SGOV T-bills",
          when: "Confirmed BEAR (EMA50 < EMA200 × 0.975) until EMA20 > EMA200",
        },
      ];

  const liveDetail = is5050
    ? `Weather sleeve sets ${Math.round((live.weather_target ?? 0.67) * 100)}% (from ${live.qqq_realised_vol_pct.toFixed(1)}% QQQ 21-day vol). Trend sleeve is ${(live.primary_state ?? 1) === 1 ? "ON (100%)" : "OFF (0%)"} with regime ${live.regime_4bucket || "BULL_PULLBACK"} (EMA50 $${(live.ema_fast ?? data.market.ema50).toFixed(2)} vs EMA200 $${(live.ema_slow ?? data.market.ema200).toFixed(2)}).`
    : `State: ${live.state_label || "BULL"}. Weather sleeve sets ${Math.round((live.weather_target ?? 0.7) * 100)}% (from ${live.qqq_realised_vol_pct.toFixed(1)}% Vol21). EMA20 $${(live.ema_rec_fast ?? 0).toFixed(2)} · EMA50 $${(live.ema_fast ?? data.market.ema50).toFixed(2)} · EMA200 $${(live.ema_slow ?? data.market.ema200).toFixed(2)}. Exits to 0% if EMA50 < $${(live.flip_to_bear_ema50 ?? 0).toFixed(2)}.`;

  return (
    <div className="space-y-7 pb-12">
      {/* Promise: two numbers against QQQ */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex flex-col justify-center gap-4 lg:col-span-6">
          <p className="text-[13px] font-semibold uppercase tracking-widest text-desk-accent">QQQ Alpha · Big Eight</p>
          <h1 className="text-3xl font-bold leading-[1.1] tracking-tight text-desk-text sm:text-[44px]">
            Outgrow QQQ. Cushion the crashes.
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-desk-secondary sm:text-[17px]">
            The 8 largest Nasdaq-100 companies, updated quarterly from SEC filings. Zero leverage — idle cash rests in{" "}
            {cashSym} T-bills.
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
          <div className="text-[13px] text-desk-secondary">Growth per year since {heroStart}</div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-4xl font-bold tabular-nums sm:text-[44px]" style={{ color: PLAN }}>
              {heroM.cagr_pct.toFixed(2)}%
            </span>
            <span className="text-[13px] text-desk-secondary">{meta.name}</span>
          </div>
          <div className="h-3 rounded-full bg-desk-bg">
            <div className="h-3 rounded-full" style={{ width: "100%", backgroundColor: PLAN }} />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-bold tabular-nums" style={{ color: QQQ }}>
              {heroQqq.cagr_pct.toFixed(2)}%
            </span>
            <span className="text-[13px] text-desk-secondary">QQQ</span>
          </div>
          <div className="h-3 rounded-full bg-desk-bg">
            <div
              className="h-3 rounded-full"
              style={{ width: `${Math.min(100, (heroQqq.cagr_pct / heroM.cagr_pct) * 100)}%`, backgroundColor: QQQ }}
            />
          </div>
          <p className="text-[13px] text-desk-secondary">
            {fmtUsd(capital)} became {fmtMoney(heroPlanEnd)}, against {fmtMoney(heroQqqEnd)} in QQQ.
          </p>
        </Card>

        <Card className="space-y-3.5 lg:col-span-3">
          <div className="text-[13px] text-desk-secondary">Worst drop from a high</div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-4xl font-bold tabular-nums sm:text-[44px]" style={{ color: PLAN }}>
              −{heroPlanDrop.toFixed(1)}%
            </span>
            <span className="text-[13px] text-desk-secondary">{meta.name}</span>
          </div>
          <div className="h-3 rounded-full bg-desk-bg">
            <div className="h-3 rounded-full" style={{ width: `${Math.min(100, (heroPlanDrop / heroQqqDrop) * 100)}%`, backgroundColor: PLAN }} />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-bold tabular-nums" style={{ color: QQQ }}>
              −{heroQqqDrop.toFixed(1)}%
            </span>
            <span className="text-[13px] text-desk-secondary">QQQ</span>
          </div>
          <div className="h-3 rounded-full bg-desk-bg">
            <div className="h-3 rounded-full" style={{ width: "100%", backgroundColor: QQQ }} />
          </div>
          <p className="text-[13px] text-desk-secondary">
            On {fmtUsd(capital)}, that is a {fmtUsd((capital * heroPlanDrop) / 100)} dip instead of {fmtUsd((capital * heroQqqDrop) / 100)}.
          </p>
        </Card>
      </section>

      {/* Plan picker: 2 Big-8 strategies */}
      <section className="space-y-3">
        <p className="text-sm text-desk-secondary">
          {plans.length} versions of the Big Eight plan. Pick one and every number on this page follows. Not sure? Start with
          Big Eight 50/50.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {plans.map((s) => {
            const active = s.id === strategy.id;
            const m = s.metrics;
            const n = PLAIN_META[s.id] || { name: s.name, code: s.short_name, best: s.tagline };
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedId(s.id)}
                className={`flex flex-col gap-2.5 rounded-card border-2 p-4 text-left transition-colors sm:p-5 ${
                  active ? "border-desk-accent bg-desk-raised" : "border-desk-border bg-desk-card hover:bg-desk-raised/60"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[16px] font-bold leading-tight text-desk-text sm:text-[18px]">{n.name}</div>
                    <div className="mt-0.5 font-mono text-[13px] text-desk-secondary">{n.code} · no leverage</div>
                  </div>
                  {active && (
                    <span className="hidden rounded-full bg-desk-accent px-2.5 py-0.5 text-xs font-bold text-slate-950 sm:inline">Selected</span>
                  )}
                </div>
                <p className="min-h-[40px] text-sm leading-snug text-desk-secondary">{n.best}</p>
                <div className="mt-auto flex gap-5 border-t border-desk-border pt-2.5">
                  {[
                    { v: `${m.cagr_pct.toFixed(2)}%`, l: "growth / yr", c: PLAN },
                    { v: `−${Math.abs(m.max_dd_pct).toFixed(1)}%`, l: "worst drop" },
                    { v: "8+1", l: "holdings" },
                    { v: (m.trades_per_yr ?? 0).toFixed(1), l: "trades / yr" },
                  ].map((x) => (
                    <div key={x.l}>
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

      {/* Today's traffic light */}
      <section className={`grid grid-cols-1 gap-6 rounded-card border bg-desk-card p-4 sm:p-6 lg:grid-cols-2 ${light.border}`}>
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex gap-1.5 rounded-full border border-desk-border bg-desk-bg px-2.5 py-2">
              {(["GREEN", "YELLOW", "RED"] as const).map((k) => (
                <span key={k} className={`h-3.5 w-3.5 rounded-full ${lightKey === k ? LIGHTS[k].dot : "bg-desk-borderStrong"}`} />
              ))}
            </span>
            <span className={`text-[13px] font-bold uppercase tracking-widest ${light.text}`}>
              Signal ({live.bar_as_of_date}): {light.word} light
            </span>
          </div>
          <h2 className="text-2xl font-bold leading-tight text-desk-text sm:text-[28px]">
            Hold {stockPct}% in Big-8 stocks{cashPct > 0 ? ` and ${cashPct}% in ${cashSym} T-bills` : ""}.
          </h2>
          <p className="text-[15px] leading-relaxed text-desk-secondary">{liveDetail}</p>
          <div className="flex flex-wrap gap-2.5 text-sm">
            <span className="rounded-control bg-desk-raised px-3.5 py-2.5 text-desk-secondary">
              QQQ 21-day vol: <strong className="text-desk-text">{live.qqq_realised_vol_pct.toFixed(1)}%</strong>
            </span>
            <span className="rounded-control bg-desk-raised px-3.5 py-2.5 text-desk-secondary">
              Next check: <strong className="text-desk-text">{clock ? `${clock.nextCheck}, after 4:05 PM ET` : "next close, after 4:05 PM ET"}</strong>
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
            const current = lightKey === row.key;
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
              <strong className="text-desk-text">{meta.name}</strong> · line-up from{" "}
              <span className="font-mono">{live.lineup_quarter || data.market.latest_lineup_quarter || "latest quarter"}</span> · enter your
              balance to get dollar amounts and shares.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="qqq-alpha-balance" className="text-[13px] text-desk-secondary">
              Your balance
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-base text-desk-secondary">$</span>
              <input
                id="qqq-alpha-balance"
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
          <div className="flex h-9 overflow-hidden rounded-control text-[11px] font-bold text-slate-950 sm:text-xs">
            {stockHoldings.map((h, i) => (
              <div
                key={h.symbol}
                title={`${h.symbol} ${h.target_weight_pct.toFixed(2)}%`}
                className="flex items-center overflow-hidden whitespace-nowrap pl-2"
                style={{
                  width: `${h.target_weight_pct}%`,
                  backgroundColor: i % 2 === 0 ? "#6CB4FF" : "#9CCBFF",
                }}
              >
                {h.target_weight_pct >= 6 ? h.symbol : ""}
              </div>
            ))}
            {cashHolding && cashHolding.target_weight_pct > 0 && (
              <div
                title={`${cashHolding.symbol} ${cashHolding.target_weight_pct.toFixed(2)}%`}
                className="flex items-center overflow-hidden whitespace-nowrap pl-2"
                style={{ width: `${cashHolding.target_weight_pct}%`, backgroundColor: "#F5CB82" }}
              >
                {cashHolding.symbol} {cashHolding.target_weight_pct.toFixed(0)}%
              </div>
            )}
          </div>
          <div className="mt-1.5 flex text-[13px] text-desk-secondary">
            {stockPct > 0 && <span style={{ width: `${stockPct}%` }}>Big-8 stocks {stockPct}%</span>}
            {cashPct > 0 && <span>{cashSym} {cashPct}%</span>}
          </div>
        </div>

        {/* Table from tablet up, stacked rows on phones */}
        <div className="hidden sm:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-desk-border text-xs uppercase tracking-wider text-desk-secondary">
                <th scope="col" className="pb-2.5 pr-3 font-semibold">Ticker</th>
                <th scope="col" className="pb-2.5 pr-3 font-semibold">What it is</th>
                <th scope="col" className="pb-2.5 pr-3 text-right font-semibold">Share</th>
                <th scope="col" className="pb-2.5 pr-3 text-right font-semibold">Dollars</th>
                <th scope="col" className="pb-2.5 text-right font-semibold">Shares</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-desk-border">
              {holdings.map((row) => {
                const usd = (capital * row.target_weight_pct) / 100;
                const price = row.spot_price ?? 0;
                const desc =
                  row.role === "STOCK"
                    ? `${COMPANY_NAMES[row.symbol] || row.symbol} · ${row.basket_weight_pct?.toFixed(1) ?? "—"}% of Big-8 basket`
                    : `${COMPANY_NAMES[row.symbol] || "T-bill ETF"} · Safe cash sleeve`;
                return (
                  <tr key={row.symbol}>
                    <th scope="row" className="py-3 pr-3 font-mono font-bold text-desk-text">{row.symbol}</th>
                    <td className="py-3 pr-3 text-desk-text">{desc}</td>
                    <td className="py-3 pr-3 text-right font-mono tabular-nums text-desk-text">{row.target_weight_pct.toFixed(2)}%</td>
                    <td className="py-3 pr-3 text-right font-mono font-bold tabular-nums text-desk-text">{fmtUsd(usd)}</td>
                    <td className="py-3 text-right font-mono tabular-nums text-desk-secondary">
                      {(price > 0 ? usd / price : 0).toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-desk-border sm:hidden">
          {holdings.map((row) => {
            const usd = (capital * row.target_weight_pct) / 100;
            const price = row.spot_price ?? 0;
            return (
              <div key={row.symbol} className="flex justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="font-mono font-bold text-desk-text">
                    {row.symbol} <span className="font-medium text-desk-secondary">{row.target_weight_pct.toFixed(1)}%</span>
                  </div>
                  <div className="text-[13px] text-desk-secondary">{COMPANY_NAMES[row.symbol] || row.symbol}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-[17px] font-bold tabular-nums text-desk-text">{fmtUsd(usd)}</div>
                  <div className="font-mono text-[13px] tabular-nums text-desk-secondary">
                    {(price > 0 ? usd / price : 0).toFixed(3)} sh
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-sm text-desk-secondary">
          Market-cap weighted at quarter open and drifting naturally between quarters — no mid-quarter equal-weighting. Zero margin,
          zero leverage, zero options. Fractional shares shown; round down if your broker requires whole shares.
        </p>
      </Card>

      {/* More proof, for the dates chosen above */}
      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-bold text-desk-text sm:text-[26px]">The proof, in simulated history</h2>
          <p className="mt-1 text-sm text-desk-secondary">
            Try a one-time amount, regular deposits (weekly to semi-annual), or both. The tables below follow the plan and dates you pick here.
          </p>
        </div>

        <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-3.5 lg:col-span-8">
            <div>
              <h3 className="text-2xl font-bold leading-tight tracking-tight text-desk-text sm:text-[30px]">
                {adding ? `${fmtUsd(initial)} + ${fmtUsd(dcaAmount)} a year` : `Growth of ${fmtUsd(initial)}`}{" "}
                <span className="text-desk-secondary">→</span> <span style={{ color: PLAN }}>{fmtMoney(planEnd)}</span>
              </h3>
              <p className="mt-2 text-sm text-desk-secondary">
                {firstPt ? monthLabel(firstPt.date) : ""} to {lastPt ? monthLabel(lastPt.date) : ""} · {meta.name} · QQQ ends at{" "}
                {fmtMoney(qqqEnd)}
                {adding ? ` · paid as ${perDepositText} ${schedule.phrase}` : ""}
              </p>
            </div>
            <Toggle label="Dates" value={range} onChange={setRange} options={RANGES} />
            <div className="rounded-card border border-desk-border bg-desk-card p-3 sm:p-4">
              <div className="h-[300px] w-full sm:h-[400px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={sim?.series ?? []} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: AXIS, fontSize: 12 }}
                      minTickGap={48}
                      tickFormatter={(v) => (curve.length <= 160 ? monthLabel(String(v)) : String(v).slice(0, 4))}
                    />
                    <YAxis domain={[0, "auto"]} tick={{ fill: AXIS, fontSize: 12 }} tickFormatter={(v) => fmtMoney(Number(v))} width={64} />
                    <Tooltip contentStyle={TOOLTIP} formatter={(v: unknown) => fmtUsd(Number(v))} labelFormatter={(l) => String(l)} />
                    <Line type="monotone" dataKey="invested" name="Money you put in" stroke={AXIS} strokeWidth={1.5} strokeDasharray="5 4" dot={false} />
                    <Line type="monotone" dataKey="qqq" name="QQQ" stroke={QQQ} strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="plan" name={meta.name} stroke={PLAN} strokeWidth={2.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-sm">
              {[
                { c: PLAN, l: meta.name, v: fmtMoney(planEnd), dash: false },
                { c: QQQ, l: "QQQ", v: fmtMoney(qqqEnd), dash: false },
                { c: AXIS, l: "Money you put in", v: fmtUsd(sim?.invested ?? initial), dash: true },
              ].map((x) => (
                <span key={x.l} className="inline-flex items-center gap-2 rounded-control border border-desk-border bg-desk-card px-3 py-2 text-desk-text">
                  <span
                    aria-hidden="true"
                    className="inline-block w-4"
                    style={x.dash ? { borderTop: `2px dashed ${x.c}` } : { height: 3, backgroundColor: x.c }}
                  />
                  {x.l} <strong className="font-mono tabular-nums">{x.v}</strong>
                </span>
              ))}
            </div>
            <p className="text-[13px] leading-relaxed text-desk-secondary">
              Weekly points sampled from the daily next-open backtest (10 bps trading cost, prior-day 3-month T-bill cash, dividends
              reinvested, point-in-time SEC share counts). Simulated results are not a promise of future returns.
            </p>
          </div>

          <aside className="space-y-5 rounded-card border border-desk-border bg-desk-card p-4 sm:p-6 lg:col-span-4">
            <div>
              <h3 className="text-xl font-bold text-desk-text">Try your own numbers</h3>
              <p className={`mt-1 inline-flex items-center gap-1.5 text-[13px] ${stale ? "text-amber-300" : "text-desk-secondary"}`}>
                {stale && <AlertTriangle className="h-3.5 w-3.5" />}
                Data as of {data.as_of_date}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { v: fmtMoney(planEnd), l: "Ending value", c: PLAN },
                { v: fmtSigned(planReturn), l: "A year" },
                { v: `−${planDrop.toFixed(1)}%`, l: "Deepest drop" },
              ].map((x) => (
                <div key={x.l} className="rounded-control bg-desk-bg px-2.5 py-3">
                  <div className="font-mono text-lg font-bold tabular-nums text-desk-text" style={x.c ? { color: x.c } : undefined}>
                    {x.v}
                  </div>
                  <div className="mt-0.5 text-xs text-desk-secondary">{x.l}</div>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-desk-secondary">Plan</div>
              <div className="grid grid-cols-2 gap-2">
                {plans.map((s) => {
                  const active = s.id === strategy.id;
                  const n = PLAIN_META[s.id] || { name: s.name, code: s.short_name };
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedId(s.id)}
                      className={`min-h-[56px] rounded-control border-2 px-3 py-2 text-left transition-colors ${
                        active ? "border-desk-accent bg-desk-raised" : "border-desk-border hover:bg-desk-raised/60"
                      }`}
                    >
                      <span className="block text-[14px] font-bold text-desk-text">{n.name}</span>
                      <span className="block font-mono text-xs text-desk-secondary">{n.code}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[13px] text-desk-secondary">{meta.best}</p>
            </div>

            <div className="space-y-2">
              <label htmlFor="qqq-alpha-initial" className="block text-xs font-semibold uppercase tracking-wider text-desk-secondary">
                One-time investment
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-base text-desk-secondary">$</span>
                <input
                  id="qqq-alpha-initial"
                  type="text"
                  inputMode="numeric"
                  value={initialInput}
                  onChange={(e) => handleInitialChange(e.target.value)}
                  className="min-h-[44px] w-full rounded-control border border-desk-borderStrong bg-desk-bg pl-7 pr-3 font-mono text-base font-semibold text-desk-text focus:border-desk-accent focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, ...PRESET_AMOUNTS].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    aria-pressed={initial === amt}
                    onClick={() => {
                      setInitial(amt);
                      setInitialInput(amt.toLocaleString("en-US"));
                    }}
                    className={`min-h-[40px] rounded-control border px-3 font-mono text-sm transition-colors ${
                      initial === amt
                        ? "border-desk-accent bg-desk-raised font-semibold text-desk-text"
                        : "border-desk-borderStrong text-desk-secondary hover:text-desk-text"
                    }`}
                  >
                    {amt === 0 ? "$0" : fmtMoney(amt)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-desk-secondary">Yearly contribution</div>
              <Toggle
                label=""
                value={recurring}
                onChange={setRecurring}
                options={[
                  { value: "none", label: "Nothing" },
                  { value: "add", label: "Add every year" },
                ]}
              />
              {recurring === "add" && (
                <div className="space-y-2">
                  <label htmlFor="qqq-alpha-recurring" className="block text-[13px] text-desk-secondary">
                    Amount a year
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-base text-desk-secondary">$</span>
                    <input
                      id="qqq-alpha-recurring"
                      type="text"
                      inputMode="numeric"
                      value={dcaInput}
                      onChange={(e) => handleDcaChange(e.target.value)}
                      className="min-h-[44px] w-full rounded-control border border-desk-borderStrong bg-desk-bg pl-7 pr-3 font-mono text-base font-semibold text-desk-text focus:border-desk-accent focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {YEARLY_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        aria-pressed={dcaAmount === amt}
                        onClick={() => {
                          setDcaAmount(amt);
                          setDcaInput(amt.toLocaleString("en-US"));
                        }}
                        className={`min-h-[40px] rounded-control border px-3 font-mono text-sm transition-colors ${
                          dcaAmount === amt
                            ? "border-desk-accent bg-desk-raised font-semibold text-desk-text"
                            : "border-desk-borderStrong text-desk-secondary hover:text-desk-text"
                        }`}
                      >
                        ${amt.toLocaleString("en-US")}
                      </button>
                    ))}
                  </div>
                  <Toggle
                    label="Deposit every"
                    value={dcaEvery}
                    onChange={setDcaEvery}
                    options={DCA_SCHEDULES.map((s) => ({ value: s.key, label: s.label }))}
                  />
                  <p className="text-[13px] leading-relaxed text-desk-text">
                    {fmtUsd(dcaAmount)} a year = <strong className="font-mono">{perDepositText}</strong> {schedule.phrase} (
                    {Number.isInteger(schedule.perYear) ? schedule.perYear : schedule.perYear.toFixed(1)} deposits a year).
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-desk-secondary">Compare with</div>
              <span className="inline-flex min-h-[40px] items-center rounded-control border bg-desk-raised px-3 text-sm text-desk-text" style={{ borderColor: QQQ }}>
                QQQ (Nasdaq-100)
              </span>
              <p className="text-xs text-desk-secondary">QQQ receives the exact same deposits on the same dates.</p>
            </div>
          </aside>
        </section>

        {/* Result tiles */}
        {sim && (
          <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {[
              { v: fmtUsd(initial), l: "Starting value" },
              { v: fmtUsd(sim.invested - initial), l: adding ? `Total added in ${sim.deposits} deposits` : "Total added" },
              { v: fmtMoney(Math.max(0, planEnd - sim.invested)), l: "Total growth", c: PLAN },
            ].map((x) => (
              <div key={x.l} className="rounded-card border border-desk-border bg-desk-card p-4">
                <div className="font-mono text-xl font-bold tabular-nums text-desk-text sm:text-[22px]" style={x.c ? { color: x.c } : undefined}>
                  {x.v}
                </div>
                <div className="mt-1 text-[13px] text-desk-secondary">{x.l}</div>
              </div>
            ))}
            {[
              {
                a: fmtSigned(planReturn),
                b: fmtSigned(qqqReturn),
                l: adding ? "Return a year on your money, plan vs QQQ" : "Growth a year, plan vs QQQ",
              },
              {
                a: `−${planDrop.toFixed(1)}%`,
                b: `−${qqqDrop.toFixed(1)}%`,
                l: feedMetrics ? "Deepest drop from a high, plan vs QQQ" : "Deepest weekly drop, plan vs QQQ",
              },
              {
                a: sim.plan.lowPct === null ? "—" : fmtSigned(sim.plan.lowPct, 0),
                b: sim.qqq.lowPct === null ? "—" : fmtSigned(sim.qqq.lowPct, 0),
                l: "Lowest point against money put in, after year one",
              },
            ].map((x) => (
              <div key={x.l} className="rounded-card border border-desk-border bg-desk-card p-4">
                <div className="font-mono text-xl font-bold tabular-nums sm:text-[22px]">
                  <span style={{ color: PLAN }}>{x.a}</span> <span className="text-sm font-normal text-desk-secondary">vs</span>{" "}
                  <span style={{ color: QQQ }}>{x.b}</span>
                </div>
                <div className="mt-1 text-[13px] text-desk-secondary">{x.l}</div>
              </div>
            ))}
            <div className="rounded-card border border-desk-border bg-desk-card p-4">
              <div className="font-mono text-xl font-bold tabular-nums text-desk-text sm:text-[22px]">
                {yearsAhead} of {yearly.length}
              </div>
              <div className="mt-1 text-[13px] text-desk-secondary">Calendar years ahead of QQQ</div>
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <Card className="space-y-3 lg:col-span-3">
            <h3 className="text-lg font-semibold text-desk-text">The bad years, and the years it lagged</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-desk-border text-xs uppercase tracking-wider text-desk-secondary">
                    <th scope="col" className="pb-2.5 pr-3 font-semibold">Year</th>
                    <th scope="col" className="pb-2.5 pr-3 text-right font-semibold">{meta.name}</th>
                    <th scope="col" className="pb-2.5 pr-3 text-right font-semibold">QQQ</th>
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
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-desk-text">{fmtSigned(r.qqq)}</td>
                      <td className="py-2.5 text-right font-mono font-bold tabular-nums" style={{ color: r.diff >= 0 ? PLAN : QQQ }}>
                        {fmtSigned(r.diff, 1, "")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-desk-secondary">
              In QQQ&apos;s {stats.upDown.downYears} losing years the plan averaged {fmtSigned(stats.upDown.planDown)} against{" "}
              {fmtSigned(stats.upDown.qqqDown)}. In its {stats.upDown.upYears} winning years: {fmtSigned(stats.upDown.planUp)} against{" "}
              {fmtSigned(stats.upDown.qqqUp)}.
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
                  qqq={stats.roll5.qqqWorst}
                  planLabel={`${fmtSigned(stats.roll5.planWorst)} plan`}
                  qqqLabel={`${fmtSigned(stats.roll5.qqqWorst)} QQQ`}
                />
              </>
            )}
            {stats.roll10 && (
              <>
                <div className="text-[13px] text-desk-secondary">Worst 10 years</div>
                <PairBars
                  plan={stats.roll10.planWorst}
                  qqq={stats.roll10.qqqWorst}
                  planLabel={`${fmtSigned(stats.roll10.planWorst)} plan`}
                  qqqLabel={`${fmtSigned(stats.roll10.qqqWorst)} QQQ`}
                />
              </>
            )}
            {stats.roll5 && (
              <p className="text-sm leading-relaxed text-desk-text">
                {stats.roll5.planLosing === 0
                  ? "The plan never lost money over any 5 years."
                  : `The plan lost money in ${stats.roll5.planLosing} of ${stats.roll5.windows} five-year stretches.`}{" "}
                QQQ lost money in {stats.roll5.qqqLosing} of {stats.roll5.windows}.
              </p>
            )}
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <Card className="space-y-3.5 lg:col-span-2">
            <h3 className="text-lg font-semibold text-desk-text">Longest wait to get back to even</h3>
            <PairBars
              plan={stats.planWait.months}
              qqq={stats.qqqWait.months}
              planLabel={`${stats.planWait.months} months plan`}
              qqqLabel={`${stats.qqqWait.months} months QQQ`}
            />
            <p className="text-sm text-desk-secondary">
              Plan: {stats.planWait.from ? monthLabel(stats.planWait.from) : "—"} to{" "}
              {stats.planWait.to ? monthLabel(stats.planWait.to) : "now"}. QQQ:{" "}
              {stats.qqqWait.from ? monthLabel(stats.qqqWait.from) : "—"} to{" "}
              {stats.qqqWait.to ? monthLabel(stats.qqqWait.to) : "now"}.
            </p>
          </Card>

          <Card className="space-y-3.5 lg:col-span-3">
            <h3 className="text-lg font-semibold text-desk-text">What 5 years could look like for {fmtUsd(capital)}</h3>
            <div className="px-6 pb-8 pt-9">
              <div className="relative h-3 rounded-full bg-desk-bg">
                <div
                  className="absolute h-3 rounded-full bg-[#25405E]"
                  style={{ left: `${(mcP5 / mcMax) * 100}%`, width: `${((mcP90 - mcP5) / mcMax) * 100}%` }}
                />
                <div className="absolute top-[-5px] h-[22px] w-1 rounded-sm" style={{ left: `${(mcP50 / mcMax) * 100}%`, backgroundColor: PLAN }} />
                <span className="absolute top-5 -translate-x-1/2 font-mono text-sm text-desk-text" style={{ left: `${(mcP5 / mcMax) * 100}%` }}>
                  {fmtMoney(mcP5 * capital)}
                </span>
                <span className="absolute top-[-30px] -translate-x-1/2 font-mono text-base font-bold" style={{ left: `${(mcP50 / mcMax) * 100}%`, color: PLAN }}>
                  {fmtMoney(mcP50 * capital)}
                </span>
                <span className="absolute top-5 -translate-x-1/2 font-mono text-sm text-desk-text" style={{ left: `${(mcP90 / mcMax) * 100}%` }}>
                  {fmtMoney(mcP90 * capital)}
                </span>
              </div>
            </div>
            <div className="flex justify-between text-sm text-desk-secondary">
              <span>Poor run (1 in 20)</span>
              <span>Typical</span>
              <span>Strong run (1 in 10)</span>
            </div>
            <p className="text-sm leading-relaxed text-desk-text">
              From 10,000 paired bootstrap paths.
              {mcBeat10Y !== undefined ? ` Beat QQQ in ${mcBeat10Y.toFixed(0)}% of rolling 10-year windows.` : ""}
              {mcCrashMdd !== undefined && mcQqqCrashMdd !== undefined
                ? ` In an injected Dot-Com + 2008 crash stress test, median worst drop was ${mcCrashMdd.toFixed(1)}% vs ${mcQqqCrashMdd.toFixed(1)}% for QQQ.`
                : ""}
              {isL1 && l1Mc ? ` Beat Big Eight 50/50 in ${l1Mc.crash_beat_5050_pct.toFixed(0)}% of crash paths.` : ""}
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
              t: "Check after the close",
              d: "Open this page after 4:05 PM ET using the completed daily close. No intraday guessing.",
            },
            {
              t: "Trade only past the deadband",
              d: `Rebalance at the next open only if the trend state flips OR equity target shifts by 8+ points. Expect about ${tradesPerYear.toFixed(1)} trades a year.`,
            },
            {
              t: "Refresh Top 8 quarterly",
              d: "At quarter-end (Mar, Jun, Sep, Dec), update the Nasdaq-100 Top 8 from point-in-time SEC share counts and hold cap-weighted until next quarter.",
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
          <strong className="text-desk-text">What to expect.</strong> The plan trailed QQQ in {stats.upDown.trailed} of{" "}
          {stats.upDown.total} calendar years
          {stats.upDown.worstLag ? `, by as much as ${Math.abs(stats.upDown.worstLag.diff).toFixed(1)} points in ${stats.upDown.worstLag.year}` : ""}.
          The history starts in 2011 and does not include a 2000–2002 collapse of the top 8 stocks. Simulated results are not a promise of
          future returns.
        </p>
      </Card>
    </div>
  );
}
