"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Lock,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  CrossModelSummary,
  UmblDashboardState,
  UmblSymbolState,
} from "@/lib/umbl-data";

const TICKER_NAMES: Record<string, string> = {
  SPY: "S&P 500 ETF",
  QQQ: "Nasdaq-100 ETF",
  IWM: "Russell 2000 ETF",
  DIA: "Dow Jones ETF",
  GOOG: "Alphabet Inc.",
  NVDA: "NVIDIA Corp.",
  MSFT: "Microsoft Corp.",
  AMZN: "Amazon.com Inc.",
  JPM: "JPMorgan Chase",
  ISRG: "Intuitive Surgical",
  AAPL: "Apple Inc.",
  META: "Meta Platforms",
};

const INDEX_SYMBOLS = new Set(["SPY", "QQQ", "IWM", "DIA"]);

type ActionBucket = "buy" | "hold" | "wait";
type FilterMode = "all" | "stocks" | "indexes";

interface SymbolEntry {
  sym: string;
  name: string;
  isIndex: boolean;
  data: UmblSymbolState;
  bucket: ActionBucket;
}

const GLOSSARY = [
  {
    code: "U",
    name: "Trend Compass",
    threshold: "Bull ≥ 52% · Exit < 42%",
    desc: "Measures medium-term upward momentum using trend, price position, volatility, and credit health (zero slow 200-day moving average).",
    color: "text-sky-400",
  },
  {
    code: "M",
    name: "Crash Speedometer",
    threshold: "Warn ≥ 70% · Emergency ≥ 85%",
    desc: "Tracks how fast downside panic is accelerating. A falling dM (negative) means selling pressure is cooling off.",
    color: "text-rose-400",
  },
  {
    code: "B",
    name: "Bottom Detector (Gated)",
    threshold: "Reversal ≥ 40% (needs -10% or -1.25σ dip)",
    desc: "Spots washed-out capitulation bounces. Automatically locked to 0% near highs so it never fires fake bottom alerts.",
    color: "text-emerald-400",
  },
  {
    code: "L",
    name: "Liquidation Counter",
    threshold: "0–40 Calm · 60 Block · 80+ Crash",
    desc: "Counts 5 institutional panic signals (20 pts each): discretionary vs staples, junk bonds, utilities, Treasuries, and heavy down-volume.",
    color: "text-amber-400",
  },
  {
    code: "RS",
    name: "Red Swan (Early Top)",
    threshold: "Alert ≥ 70 + ≥ 4/5 pillars near highs",
    desc: "Leading fragility radar watching breadth, yields, credit/semis, defensive rotation, and VIX spikes before indexes break.",
    color: "text-purple-400",
  },
  {
    code: "DC",
    name: "Dead-Cat Anti-Trap Gate",
    threshold: "OK = Safe to trust a bounce",
    desc: "4-part filter: crash speed slowing (dM ≤ 0), L < 60, credit 3D ≥ -0.2%, and candle upper wick ≤ 0.35.",
    color: "text-desk-accent",
  },
  {
    code: "SEC",
    name: "Secular Layer (Mitigation 1 / 2)",
    threshold: "SPY 50M & 200W MA (≥ 60% = BULL)",
    desc: "Anchored universally to SPY. When Secular Bull is intact, Mitigation 1 trims exposure instead of panic-selling to 0% cash; if broken, Mitigation 2 allows full defense.",
    color: "text-emerald-400",
  },
  {
    code: "HRD",
    name: "Re-Entry Hurdles",
    threshold: "Close > 50D & EMA20 OR 61.8% Retrace",
    desc: "Patience rule inspired by Ciovacco: caps step-ups at 50% until price reclaims its 10W/50D moving average + EMA20 or recovers 61.8% of the recent drop.",
    color: "text-sky-400",
  },
  {
    code: "PROB",
    name: "63D Empirical Odds",
    threshold: "Causal expanding base-rate table",
    desc: "Real historical frequency of a -5%, -10%, or -20% drop over the next 3 months given the current (Secular × Regime) state, lagged 63 days with zero lookahead.",
    color: "text-amber-400",
  },
  {
    code: "GLB",
    name: "Global Breadth (Display-Only)",
    threshold: "10 major global ETFs > 50D SMA",
    desc: "Shows whether global equities are broadly washed out or healthy. Informational context only — excluded from trading rules after backtests showed zero extra alpha.",
    color: "text-desk-secondary",
  },
];

function classifyBucket(regime: string): ActionBucket {
  const r = regime.toUpperCase();
  if (r.includes("GREEN REVERSAL") || r.includes("CYAN BULL")) return "buy";
  if (r.includes("NEUTRAL") || r.includes("BUFFER")) return "hold";
  return "wait";
}

function getBucketMeta(bucket: ActionBucket) {
  if (bucket === "buy") {
    return {
      title: "Buy / Re-Enter Now",
      desc: "Green Reversal or Cyan Bull confirmed",
      dotClass: "bg-emerald-400",
      badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
      topBorderClass: "border-t-emerald-400",
      textClass: "text-emerald-300",
      shortLabel: "Buy / Bull",
    };
  }
  if (bucket === "hold") {
    return {
      title: "Hold Core / Half-Size",
      desc: "Neutral buffer (42–52% U or 45–70% M)",
      dotClass: "bg-amber-400",
      badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/35",
      topBorderClass: "border-t-amber-400",
      textClass: "text-amber-300",
      shortLabel: "Hold 50%",
    };
  }
  return {
    title: "Defensive / Wait in Cash",
    desc: "U < 42%, M ≥ 70%, or L ≥ 80",
    dotClass: "bg-rose-400",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/35",
    topBorderClass: "border-t-rose-400",
    textClass: "text-rose-300",
    shortLabel: "Wait / Cash",
  };
}

function getMacroWeather(vix: number, rsPillars: number, macroLPillars: number) {
  if (macroLPillars >= 3 || vix >= 30 || rsPillars >= 4) {
    return {
      headline: "Storm Warning — Defensive Conditions Active",
      detail: `Elevated macro stress detected (VIX ${vix.toFixed(2)}, ${rsPillars}/5 Red Swan pillars, ${macroLPillars}/4 liquidation alarms). Prioritize capital preservation.`,
      tone: "text-rose-300",
      iconBg: "bg-rose-500/15 border-rose-500/30 text-rose-300",
      Icon: ShieldAlert,
    };
  }
  if (macroLPillars >= 1 || vix >= 22 || rsPillars >= 3) {
    return {
      headline: "Choppy Weather — Caution & Selective Entries",
      detail: `Partial macro stress active (VIX ${vix.toFixed(2)}, ${rsPillars}/5 Red Swan pillars, ${macroLPillars}/4 liquidation alarms). Stick to confirmed bases and tight risk.`,
      tone: "text-amber-300",
      iconBg: "bg-amber-500/15 border-amber-500/30 text-amber-300",
      Icon: AlertTriangle,
    };
  }
  return {
    headline: "Storm Clearing — Macro Stress Calm",
    detail: `Volatility is calm (VIX ${vix.toFixed(2)}), Red Swan has only ${rsPillars}/5 stressed pillar${rsPillars === 1 ? "" : "s"}, and ${macroLPillars}/4 macro liquidation alarms are firing.`,
    tone: "text-emerald-300",
    iconBg: "bg-emerald-500/15 border-emerald-500/30 text-emerald-300",
    Icon: ShieldCheck,
  };
}

function shortDriver(badge: string): string {
  if (badge === "INDEX") return "INDEX";
  if (badge.startsWith("MACRO")) return "MARKET";
  return "STOCK-ONLY";
}

function shortStructure(badge: string): string {
  if (badge.startsWith("BASE")) return "BASE";
  if (badge.startsWith("HOLD")) return "HOLD";
  if (badge.startsWith("BOUNCE")) return "BOUNCE";
  return "FLUSH";
}

function structureBadgeClass(badge: string): string {
  if (badge.startsWith("BASE")) return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
  if (badge.startsWith("HOLD")) return "bg-sky-500/15 text-sky-300 border-sky-500/30";
  if (badge.startsWith("BOUNCE")) return "bg-amber-500/15 text-amber-300 border-amber-500/30";
  return "bg-rose-500/15 text-rose-300 border-rose-500/30";
}

function driverPlain(s: UmblSymbolState): string {
  if (s.driver_badge === "INDEX") return "Broad market benchmark itself — feeds Layer-1 macro rules for individual stocks.";
  const idio = `${s.idio21_pct >= 0 ? "+" : ""}${s.idio21_pct.toFixed(1)}%`;
  if (s.driver_badge.startsWith("MACRO")) {
    return `Moved largely in line with the broader market (${idio} beta-adjusted 21D residual vs SPY).`;
  }
  return `Experiencing stock-specific selling (${idio} worse than beta-adjusted SPY over 21 days). Watch relative strength closely.`;
}

function structurePlain(s: UmblSymbolState): string {
  if (s.structure_badge.startsWith("BASE")) return "Washout low has held 2+ sessions and relative strength vs SPY is turning up (stronger floor).";
  if (s.structure_badge.startsWith("HOLD")) return "Washout low has held 2+ sessions, though relative strength vs SPY hasn't turned positive yet.";
  if (s.structure_badge.startsWith("BOUNCE")) return "Early Day 0–1 rebound with relative strength turning up; wait for the low to hold another session.";
  return "Fresh Day 0–1 flush with no 2-day base yet — higher knife-catching risk.";
}

function buildPlainSummary(sym: string, s: UmblSymbolState): string {
  const reg = s.regime.toUpperCase();
  const vsEma20 = s.close >= s.ema20 ? "above" : "below";
  if (reg.includes("CYAN BULL")) {
    const dipNote = !s.b_gate_open
      ? ` Only ${Math.abs(s.dd63_pct).toFixed(1)}% off its 63D high (Bottom Detector locked off).`
      : "";
    return `${sym} is in a confirmed uptrend (U ${s.u_zeroma_v2_ema3.toFixed(1)}% ≥ 52%) with low crash risk (M ${s.m_ema5.toFixed(1)}%) and price ${vsEma20} EMA20.${dipNote}`;
  }
  if (reg.includes("GREEN REVERSAL")) {
    return `${sym} is triggering a confirmed bottom reversal (B ${s.model_b.toFixed(1)}% ≥ 40% with Dead-Cat Gate OK) after a ${s.dd63_pct.toFixed(1)}% pullback. Price is ${vsEma20} EMA20.`;
  }
  if (reg.includes("RED CASCADE")) {
    return `${sym} is in an active emergency waterfall (M ${s.m_ema5.toFixed(1)}%, L ${s.model_l}/100). Stay defensive / in cash until liquidation clears and DC opens.`;
  }
  if (reg.includes("NEUTRAL")) {
    const bNote = !s.b_gate_open
      ? `Near highs (${s.dd63_pct.toFixed(1)}%) so Bottom Detector is locked off.`
      : `Bottom Detector is ${s.model_b.toFixed(1)}% (${s.dc_cleared ? "DC OK" : "DC closed"}).`;
    return `${sym} is in the 50% core neutral buffer (U ${s.u_zeroma_v2_ema3.toFixed(1)}%, M ${s.m_ema5.toFixed(1)}%) with price ${vsEma20} EMA20. ${bNote}`;
  }
  if (s.green_active && s.model_b >= 40 && !s.dc_cleared) {
    return `${sym}'s Bottom Detector is ready (${s.model_b.toFixed(1)}%), but the Dead-Cat Gate is still CLOSED today. Hold off on adding until DC flips to OK.`;
  }
  const activeNote = s.green_active ? " Prior Green Reversal remains active on the tracker." : "";
  return `${sym} is still below the 42% trend line (U ${s.u_zeroma_v2_ema3.toFixed(1)}%), keeping it defensive even as crash speed cools (dM ${s.dm_ema5.toFixed(1)}).${activeNote}`;
}

function buildNextTrigger(s: UmblSymbolState): string {
  const reg = s.regime.toUpperCase();
  if (reg.includes("CYAN BULL")) {
    return `Stays Bull while U ≥ 42% and M < 70%. Drops to Neutral if U slips below 52% or M rises ≥ 45%.`;
  }
  if (reg.includes("GREEN REVERSAL")) {
    return `Watch Trend Compass U (${s.u_zeroma_v2_ema3.toFixed(1)}%) climb past 52% for full Bull. Guard against closing below the 3-day washout low.`;
  }
  if (reg.includes("NEUTRAL")) {
    const toBull = Math.max(0, 52 - s.u_zeroma_v2_ema3).toFixed(1);
    const toRev = !s.b_gate_open
      ? "Bottom Detector unlocks only after a ≥ 10% (or -1.25σ) dip."
      : `Or flips Green Reversal if B rises +${Math.max(0, 40 - s.model_b).toFixed(1)} pts (≥ 40%) with DC OK.`;
    return `Flips Full Bull if U rises +${toBull} pts (≥ 52%). ${toRev}`;
  }
  if (s.b_gate_open && s.model_b >= 40 && !s.dc_cleared) {
    return `Flips directly to Green Reversal as soon as Dead-Cat Gate opens (DC → OK) while B stays ≥ 40%.`;
  }
  const toNeutral = Math.max(0, 42 - s.u_zeroma_v2_ema3).toFixed(1);
  const toRev = !s.b_gate_open
    ? "Bottom Detector stays locked near highs."
    : `or B climbs +${Math.max(0, 40 - s.model_b).toFixed(1)} pts (≥ 40%) with DC OK.`;
  return `Needs U to rise +${toNeutral} pts to exit Defensive (≥ 42%), ${toRev}`;
}

function GaugeBar({
  label,
  value,
  subText,
  barColorClass,
  hint,
}: {
  label: string;
  value: number;
  subText: string;
  barColorClass: string;
  hint: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-desk-text">{label}</span>
        <span className="font-mono tabular-nums text-desk-secondary">{subText}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full border border-desk-border bg-desk-bg">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="text-[11px] text-desk-tertiary">{hint}</div>
    </div>
  );
}

export function UmblTriageClient({
  data,
  crossModels,
}: {
  data: UmblDashboardState;
  crossModels: CrossModelSummary;
}) {
  const entries = useMemo<SymbolEntry[]>(() => {
    return Object.entries(data.symbols).map(([sym, s]) => ({
      sym,
      name: TICKER_NAMES[sym] || sym,
      isIndex: INDEX_SYMBOLS.has(sym.toUpperCase()),
      data: s,
      bucket: classifyBucket(s.regime),
    }));
  }, [data.symbols]);

  const [filter, setFilter] = useState<FilterMode>("all");
  const [selectedSym, setSelectedSym] = useState<string>(() => {
    const firstBuy = entries.find((e) => e.bucket === "buy");
    if (firstBuy) return firstBuy.sym;
    const goog = entries.find((e) => e.sym === "GOOG");
    return goog ? goog.sym : entries[0]?.sym || "SPY";
  });
  const [showMacroDetails, setShowMacroDetails] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setGlossaryOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filteredEntries = useMemo(() => {
    if (filter === "stocks") return entries.filter((e) => !e.isIndex);
    if (filter === "indexes") return entries.filter((e) => e.isIndex);
    return entries;
  }, [entries, filter]);

  const selected = useMemo(() => {
    return (
      filteredEntries.find((e) => e.sym === selectedSym) ||
      entries.find((e) => e.sym === selectedSym) ||
      filteredEntries[0] ||
      entries[0]
    );
  }, [filteredEntries, entries, selectedSym]);

  const buckets = useMemo(() => {
    const map: Record<ActionBucket, SymbolEntry[]> = { buy: [], hold: [], wait: [] };
    for (const e of filteredEntries) {
      map[e.bucket].push(e);
    }
    return map;
  }, [filteredEntries]);

  const firstSym = entries[0]?.data;
  const macro = data.macro;
  const vix = macro?.vix ?? 0;
  const vix3m = macro?.vix3m ?? 0;
  const vixRatio = macro?.vix_ratio ?? 0;
  const cred3d = macro?.hyg_lqd_3d_pct ?? 0;
  const rsEma5 = macro?.rs_ema5 ?? firstSym?.frag_ema5 ?? 0;
  const rsPillars = macro?.rs_pillars ?? firstSym?.frag_pillars ?? 0;
  const macroLPillars = macro?.macro_l_pillars ?? 0;
  const weather = getMacroWeather(vix, rsPillars, macroLPillars);
  const WeatherIcon = weather.Icon;

  const selMeta = selected ? getBucketMeta(selected.bucket) : getBucketMeta("wait");
  const wheelCheck = selected ? crossModels.wheelByTicker[selected.sym] : undefined;
  const cspCheck = selected ? crossModels.cspByTicker[selected.sym] : undefined;
  const cspHeldBack = selected ? crossModels.cspHeldBackByTicker[selected.sym] : undefined;

  if (!selected) {
    return (
      <div className="rounded-card border border-desk-border bg-desk-card p-8 text-center text-sm text-desk-secondary">
        No UMBL-RS symbols available in the live snapshot.
      </div>
    );
  }

  return (
    <div className="space-y-5 min-w-0">
      {/* Top Hero & Controls */}
      <section className="rounded-card border border-desk-border bg-desk-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className={`shrink-0 flex h-11 w-11 items-center justify-center rounded-xl border ${weather.iconBg}`}>
              <WeatherIcon className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-desk-text">
                  UMBL-RS Action Triage Board
                </h1>
                <span className="rounded-full border border-desk-border bg-desk-bg px-2.5 py-0.5 font-mono text-xs text-desk-secondary">
                  As of {data.as_of_date}
                </span>
                {typeof macro?.secular_score_pct === "number" && (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                      macro.secular_bull
                        ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                        : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    Secular: {macro.secular_score_pct.toFixed(0)}% {macro.secular_bull ? "BULL · Mit 1" : "BEAR · Mit 2"}
                  </span>
                )}
              </div>
              <p className={`text-sm font-semibold mt-0.5 ${weather.tone}`}>{weather.headline}</p>
              <p className="text-xs text-desk-secondary mt-0.5">{weather.detail}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-control border border-desk-border bg-desk-bg p-1">
              {(
                [
                  { k: "all", label: `All (${entries.length})` },
                  { k: "stocks", label: `Stocks (${entries.filter((e) => !e.isIndex).length})` },
                  { k: "indexes", label: `Indexes (${entries.filter((e) => e.isIndex).length})` },
                ] as { k: FilterMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.k}
                  type="button"
                  onClick={() => setFilter(opt.k)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    filter === opt.k
                      ? "bg-desk-raised text-desk-text border border-desk-borderStrong"
                      : "text-desk-secondary hover:text-desk-text border border-transparent"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setGlossaryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-control border border-desk-border bg-desk-raised px-3 py-2 text-xs font-semibold text-desk-text hover:border-desk-accent transition-colors whitespace-nowrap"
            >
              <HelpCircle className="h-3.5 w-3.5 text-desk-accent" />
              What Do The Letters Mean?
            </button>
          </div>
        </div>

        {/* Compact Macro Pulse Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-desk-border pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-desk-tertiary">
              <Activity className="h-3.5 w-3.5 text-desk-accent" />
              Macro Pulse
            </span>
            {macro && (
              <>
                <span className="font-mono text-desk-secondary">
                  VIX <strong className="text-desk-text">{vix.toFixed(2)}</strong>
                  <span className="text-desk-tertiary"> / 3M {vix3m.toFixed(2)}</span>{" "}
                  <span className={vixRatio < 0.9 ? "text-emerald-300" : vixRatio >= 1.0 ? "text-rose-300" : "text-amber-300"}>
                    ({vixRatio.toFixed(2)})
                  </span>
                </span>
                <span className="font-mono text-desk-secondary">
                  HYG/LQD 3D{" "}
                  <strong className={cred3d >= 0 ? "text-emerald-300" : cred3d < -0.2 ? "text-rose-300" : "text-amber-300"}>
                    {cred3d >= 0 ? "+" : ""}
                    {cred3d.toFixed(2)}%
                  </strong>
                </span>
              </>
            )}
            <span className="font-mono text-desk-secondary">
              RS{" "}
              <strong className={rsPillars >= 4 && rsEma5 >= 70 ? "text-rose-300" : "text-emerald-300"}>
                {rsEma5.toFixed(1)} ({rsPillars}/5)
              </strong>
            </span>
            {macro && (
              <span className="font-mono text-desk-secondary">
                Macro L{" "}
                <strong className={macroLPillars >= 3 ? "text-rose-300" : macroLPillars >= 1 ? "text-amber-300" : "text-emerald-300"}>
                  {macroLPillars}/4
                </strong>
              </span>
            )}
            {typeof macro?.global_breadth_count === "number" && (
              <span
                title="Display-only global breadth across 10 major ETFs above their 50D SMA"
                className="font-mono text-desk-secondary"
              >
                Global{" "}
                <strong
                  className={
                    macro.global_breadth_count <= 2
                      ? "text-amber-300"
                      : macro.global_breadth_count >= 6
                      ? "text-emerald-300"
                      : "text-desk-text"
                  }
                >
                  {macro.global_breadth_count}/10
                </strong>
                {typeof macro.global_breadth_3d_ago_count === "number" && (
                  <span className="text-desk-tertiary"> (3d: {macro.global_breadth_3d_ago_count})</span>
                )}
              </span>
            )}
            {typeof macro?.xlk_rsp_ratio === "number" && (
              <span
                title="Display-only Tech vs Equal-Weight S&P 500 leadership ratio vs 50D SMA"
                className="font-mono text-desk-secondary"
              >
                XLK/RSP{" "}
                <strong className={macro.xlk_rsp_above_sma50 ? "text-emerald-300" : "text-amber-300"}>
                  {macro.xlk_rsp_ratio.toFixed(3)}
                </strong>{" "}
                <span className="text-desk-tertiary">
                  ({macro.xlk_rsp_above_sma50 ? ">50D" : "<50D"})
                </span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-300">
              {buckets.buy.length} Buy / Bull
            </span>
            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-semibold text-amber-300">
              {buckets.hold.length} Hold 50%
            </span>
            <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 font-semibold text-rose-300">
              {buckets.wait.length} Wait / Cash
            </span>
            {macro && (
              <button
                type="button"
                onClick={() => setShowMacroDetails((v) => !v)}
                className="inline-flex items-center gap-1 rounded-control border border-desk-border bg-desk-bg px-2.5 py-1 text-xs font-medium text-desk-accent hover:border-desk-accent transition-colors"
              >
                {showMacroDetails ? "Hide Pillars" : "RS & L Pillars"}
                {showMacroDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>
        </div>

        {/* Expandable RS (5 Pillars), Macro L (4 Alarms) & Secular / Global Breadth Detail */}
        {macro && showMacroDetails && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 rounded-lg border border-desk-border bg-desk-bg p-3 text-xs">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-desk-text">Red Swan (RS) — 5 Fragility Pillars</span>
                <span className="text-desk-tertiary">z ≥ +0.50</span>
              </div>
              <div className="space-y-1.5">
                {macro.rs_pillar_details.map((p) => (
                  <div
                    key={p.code}
                    className="flex items-center justify-between gap-2 rounded border border-desk-border bg-desk-card px-2.5 py-1.5"
                  >
                    <span className="text-desk-secondary truncate">
                      <strong className="font-mono text-desk-text">{p.code}</strong> · {p.label}
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono font-semibold ${
                        p.stressed ? "bg-rose-500/20 text-rose-300" : "bg-emerald-500/15 text-emerald-300"
                      }`}
                    >
                      {p.z >= 0 ? "+" : ""}
                      {p.z.toFixed(2)} {p.stressed ? "ON" : "OFF"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-desk-text">Model L — 4 Macro Alarms</span>
                <span className="text-desk-tertiary">20 pts each</span>
              </div>
              <div className="space-y-1.5">
                {macro.macro_l_details.map((item) => (
                  <div
                    key={item.code}
                    className="flex items-center justify-between gap-2 rounded border border-desk-border bg-desk-card px-2.5 py-1.5"
                  >
                    <span className="text-desk-secondary truncate">
                      <strong className="font-mono text-desk-text">{item.code}</strong> · {item.label}
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono font-semibold ${
                        item.active ? "bg-rose-500/20 text-rose-300" : "bg-emerald-500/15 text-emerald-300"
                      }`}
                    >
                      {item.active ? "ALARM" : "CLEAR"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-desk-text">Secular &amp; Global Breadth</span>
                <span className="text-desk-tertiary">Display-only GLB</span>
              </div>
              {typeof macro.spy_ma50m === "number" && typeof macro.spy_ma200w === "number" && (
                <div className="rounded border border-desk-border bg-desk-card p-2 space-y-1 font-mono text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-desk-tertiary">SPY 50-Mo MA</span>
                    <span className="text-desk-text">${macro.spy_ma50m.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-desk-tertiary">SPY 200-Wk MA</span>
                    <span className={macro.spy_ma200w_rising ? "text-emerald-300" : "text-rose-300"}>
                      ${macro.spy_ma200w.toFixed(2)} ({macro.spy_ma200w_rising ? "Rising" : "Falling"})
                    </span>
                  </div>
                  {typeof macro.xlk_rsp_ratio === "number" && typeof macro.xlk_rsp_sma50 === "number" && (
                    <div className="flex justify-between border-t border-desk-border pt-1">
                      <span className="text-desk-tertiary">XLK/RSP vs 50D</span>
                      <span className={macro.xlk_rsp_above_sma50 ? "text-emerald-300" : "text-amber-300"}>
                        {macro.xlk_rsp_ratio.toFixed(4)} / {macro.xlk_rsp_sma50.toFixed(4)}
                      </span>
                    </div>
                  )}
                </div>
              )}
              {macro.global_breadth_etfs && macro.global_breadth_etfs.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {macro.global_breadth_etfs.map((etf) => (
                    <span
                      key={etf.ticker}
                      title={`${etf.region}: ${etf.above_sma50 ? "Above" : "Below"} 50D SMA`}
                      className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                        etf.above_sma50
                          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                          : "border-desk-border bg-desk-card text-desk-tertiary"
                      }`}
                    >
                      {etf.ticker} {etf.above_sma50 ? "↑" : "↓"}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Main 3-Column Triage Board + Right Detail Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8 grid grid-cols-1 md:grid-cols-3 gap-3 min-w-0">
          {(["buy", "hold", "wait"] as ActionBucket[]).map((bucketKey) => {
            const meta = getBucketMeta(bucketKey);
            const items = buckets[bucketKey];
            return (
              <section
                key={bucketKey}
                className="rounded-card border border-desk-border bg-desk-card p-3 space-y-3 min-w-0"
              >
                <div className="flex items-center justify-between gap-2 border-b border-desk-border pb-2.5">
                  <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-desk-text">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`} />
                      <span className="truncate">{meta.title}</span>
                    </h2>
                    <p className="text-[11px] text-desk-tertiary mt-0.5">{meta.desc}</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-desk-border bg-desk-bg px-2 py-0.5 font-mono text-xs font-bold text-desk-text">
                    {items.length}
                  </span>
                </div>

                {items.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-desk-border bg-desk-bg/60 px-3 py-6 text-center text-xs text-desk-tertiary">
                    No tickers in this bucket today.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {items.map((item) => {
                      const s = item.data;
                      const isSelected = selected.sym === item.sym;
                      const ret1 = s.ret1d_pct;
                      return (
                        <button
                          key={item.sym}
                          type="button"
                          onClick={() => setSelectedSym(item.sym)}
                          className={`w-full rounded-lg border p-3 text-left transition-colors space-y-2 ${
                            isSelected
                              ? "border-desk-accent bg-desk-raised ring-1 ring-desk-accent/40"
                              : "border-desk-border bg-desk-bg hover:border-desk-borderStrong hover:bg-desk-raised/60"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-sm font-bold text-desk-text">{item.sym}</span>
                                {s.green_active && bucketKey !== "buy" && (
                                  <span
                                    title="Prior Green Reversal remains active on tracker"
                                    className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300"
                                  >
                                    GRN ACT
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[11px] text-desk-tertiary">{item.name}</div>
                            </div>
                            <div className="shrink-0 text-right font-mono">
                              <div className="text-xs font-bold text-desk-text">${s.close.toFixed(2)}</div>
                              {typeof ret1 === "number" && (
                                <div
                                  className={`flex items-center justify-end gap-0.5 text-[11px] ${
                                    ret1 >= 0 ? "text-emerald-300" : "text-rose-300"
                                  }`}
                                >
                                  {ret1 >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                                  {ret1 >= 0 ? "+" : ""}
                                  {ret1.toFixed(2)}%
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded border border-desk-border bg-desk-card px-1.5 py-0.5 font-mono text-desk-secondary">
                              DD {s.dd63_pct.toFixed(1)}%
                            </span>
                            {s.b_gate_open ? (
                              <span
                                className={`rounded border px-1.5 py-0.5 font-mono ${
                                  s.model_b >= 40
                                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                                    : "border-desk-border bg-desk-card text-desk-secondary"
                                }`}
                              >
                                B {s.model_b.toFixed(1)}%
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 font-mono text-amber-300">
                                <Lock className="h-2.5 w-2.5" />
                                B BLK
                              </span>
                            )}
                            <span className={`rounded border px-1.5 py-0.5 font-semibold ${structureBadgeClass(s.structure_badge)}`}>
                              {shortStructure(s.structure_badge)}
                            </span>
                            <span className="rounded border border-desk-border bg-desk-card px-1.5 py-0.5 text-desk-tertiary">
                              {shortDriver(s.driver_badge)}
                            </span>
                            {typeof s.target_alloc_pct === "number" && (
                              <span
                                className={`rounded border px-1.5 py-0.5 font-mono font-bold ${
                                  s.target_alloc_pct >= 75
                                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                                    : s.target_alloc_pct >= 45
                                    ? "border-sky-500/35 bg-sky-500/10 text-sky-300"
                                    : "border-rose-500/35 bg-rose-500/10 text-rose-300"
                                }`}
                              >
                                Target {s.target_alloc_pct}%
                              </span>
                            )}
                            {typeof s.hurdle_cleared === "boolean" && (
                              <span
                                className={`rounded border px-1.5 py-0.5 font-mono font-semibold ${
                                  s.hurdle_cleared
                                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                    : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                                }`}
                              >
                                {s.hurdle_cleared ? "HRD ✓" : "HRD WAIT"}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {/* Sticky Detail Inspector */}
        <aside
          className={`xl:col-span-4 xl:sticky xl:top-20 rounded-card border border-desk-border border-t-4 ${selMeta.topBorderClass} bg-desk-card p-4 space-y-4 min-w-0`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-xl font-bold text-desk-text">{selected.sym}</h2>
                <span className="text-xs text-desk-secondary truncate">{selected.name}</span>
              </div>
              <div className="mt-0.5 font-mono text-xs text-desk-secondary">
                ${selected.data.close.toFixed(2)}
                {typeof selected.data.ret1d_pct === "number" && (
                  <span className={selected.data.ret1d_pct >= 0 ? " text-emerald-300" : " text-rose-300"}>
                    {" "}
                    ({selected.data.ret1d_pct >= 0 ? "+" : ""}
                    {selected.data.ret1d_pct.toFixed(2)}%)
                  </span>
                )}{" "}
                · EMA20 ${selected.data.ema20.toFixed(2)}
              </div>
              <div className="font-mono text-[11px] text-desk-tertiary mt-0.5">
                63D Dip: {selected.data.dd63_pct.toFixed(1)}% ({selected.data.dd63_sigma.toFixed(2)}σ)
              </div>
            </div>
            <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold whitespace-nowrap ${selMeta.badgeClass}`}>
              {selMeta.shortLabel}
            </span>
          </div>

          {/* Plain-English What To Do Today + 1+2+4 Target Allocation */}
          <div className="rounded-lg border border-desk-border bg-desk-bg p-3 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-desk-tertiary">
              What To Do Today
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-desk-text">
              {buildPlainSummary(selected.sym, selected.data)}
            </p>
            {typeof selected.data.target_alloc_pct === "number" && (
              <div className="rounded border border-desk-border bg-desk-card p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-desk-text">1+2+4 Target Allocation</span>
                  <span className="font-mono font-bold text-desk-accent">
                    {selected.data.target_alloc_pct}% Equity
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full border border-desk-border bg-desk-bg">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      selected.data.target_alloc_pct >= 75
                        ? "bg-emerald-400"
                        : selected.data.target_alloc_pct >= 45
                        ? "bg-sky-400"
                        : "bg-rose-400"
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, selected.data.target_alloc_pct))}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-desk-tertiary">
                  <span>{selected.data.allocation_label}</span>
                  <span>
                    {selected.data.secular_bull
                      ? "Mitigation 1 (Secular Bull: trim, don't 0%)"
                      : "Mitigation 2 (Secular Bear: full defense)"}
                  </span>
                </div>
              </div>
            )}
            <div className={`text-xs font-semibold ${selMeta.textClass}`}>
              Base Posture: {selected.data.posture}
            </div>
          </div>

          {/* All 6 Visual Gauges */}
          <div className="rounded-lg border border-desk-border bg-desk-bg p-3 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-desk-tertiary">
              All 6 UMBL-RS Gauges
            </div>
            <GaugeBar
              label="U · Trend Compass"
              value={selected.data.u_zeroma_v2_ema3}
              subText={`${selected.data.u_zeroma_v2_ema3.toFixed(1)}%`}
              barColorClass={
                selected.data.u_zeroma_v2_ema3 >= 52
                  ? "bg-emerald-400"
                  : selected.data.u_zeroma_v2_ema3 < 42
                  ? "bg-rose-400"
                  : "bg-amber-400"
              }
              hint="< 42% Defensive · ≥ 52% Bull"
            />
            <GaugeBar
              label="M · Crash Speedometer"
              value={selected.data.m_ema5}
              subText={`${selected.data.m_ema5.toFixed(1)}% (dM ${selected.data.dm_ema5 >= 0 ? "+" : ""}${selected.data.dm_ema5.toFixed(1)})`}
              barColorClass={selected.data.m_ema5 >= 70 ? "bg-rose-400" : selected.data.m_ema5 >= 45 ? "bg-amber-400" : "bg-sky-400"}
              hint="≥ 70% Warn · ≥ 85% Emergency · Negative dM = cooling"
            />
            <GaugeBar
              label={selected.data.b_gate_open ? "B · Bottom Detector (Gated)" : "B · Bottom Detector (LOCKED)"}
              value={selected.data.model_b}
              subText={
                selected.data.b_gate_open
                  ? `${selected.data.model_b.toFixed(1)}%`
                  : `0.0% (raw ${selected.data.model_b_raw.toFixed(1)}%)`
              }
              barColorClass={
                !selected.data.b_gate_open
                  ? "bg-amber-400/50"
                  : selected.data.model_b >= 40
                  ? "bg-emerald-400"
                  : "bg-desk-tertiary"
              }
              hint={
                selected.data.b_gate_open
                  ? "≥ 40% + DC OK triggers Green Reversal"
                  : "Locked near highs — unlocks at -10% or -1.25σ dip"
              }
            />
            <GaugeBar
              label="L · Liquidation Counter"
              value={selected.data.model_l}
              subText={`${selected.data.model_l} / 100`}
              barColorClass={
                selected.data.model_l >= 80
                  ? "bg-rose-500"
                  : selected.data.model_l >= 60
                  ? "bg-amber-400"
                  : selected.data.model_l >= 20
                  ? "bg-sky-400"
                  : "bg-emerald-400"
              }
              hint="0–40 Calm · 60 Block · 80+ Crash"
            />
            <GaugeBar
              label="RS · Red Swan Radar"
              value={rsEma5}
              subText={`${rsEma5.toFixed(1)} (${rsPillars}/5)`}
              barColorClass={rsPillars >= 4 && rsEma5 >= 70 ? "bg-rose-400" : "bg-purple-400"}
              hint="Alert ≥ 70 with ≥ 4/5 stressed pillars near highs"
            />
            <div className="flex items-center justify-between border-t border-desk-border pt-2.5 text-xs">
              <span className="font-medium text-desk-text">DC · Dead-Cat Anti-Trap Gate</span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono font-bold ${
                  selected.data.dc_cleared
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                    : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                }`}
              >
                {selected.data.dc_cleared ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" /> OK (OPEN)
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5" /> CLOSED (WAIT)
                  </>
                )}
              </span>
            </div>
          </div>

          {/* Two Non-Scored Context Cards */}
          <div className="grid grid-cols-1 gap-2 text-xs">
            <div className="rounded-lg border border-desk-border bg-desk-bg p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-desk-text">Driver Badge</span>
                <span className="font-mono text-desk-accent">{selected.data.driver_badge}</span>
              </div>
              <p className="text-desk-secondary mt-1">{driverPlain(selected.data)}</p>
            </div>
            <div className="rounded-lg border border-desk-border bg-desk-bg p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-desk-text">Structure Badge</span>
                <span className={`rounded border px-1.5 py-0.5 font-mono font-semibold ${structureBadgeClass(selected.data.structure_badge)}`}>
                  {selected.data.structure_badge}
                </span>
              </div>
              <p className="text-desk-secondary mt-1">{structurePlain(selected.data)}</p>
            </div>
          </div>

          {/* #2 HRD: Re-Entry Hurdles Checklist */}
          {typeof selected.data.hurdle_cleared === "boolean" && (
            <div className="rounded-lg border border-desk-border bg-desk-bg p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-desk-text">Re-Entry Hurdles (#2 HRD)</span>
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                    selected.data.hurdle_cleared
                      ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                      : "border-amber-500/35 bg-amber-500/10 text-amber-300"
                  }`}
                >
                  {selected.data.hurdle_cleared ? "CLEARED" : selected.data.hurdle_capped ? "CAPPED @ 50%" : "PENDING"}
                </span>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2 rounded border border-desk-border bg-desk-card px-2.5 py-1.5">
                  <span className="text-desk-secondary">
                    10W/50D Reclaim (&gt; ${selected.data.sma50?.toFixed(2) ?? "—"} &amp; EMA20 ${selected.data.ema20.toFixed(2)})
                  </span>
                  <span className={`shrink-0 font-mono font-bold ${selected.data.hurdle_wk_ma_ok ? "text-emerald-300" : "text-desk-tertiary"}`}>
                    {selected.data.hurdle_wk_ma_ok ? "YES" : "NO"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded border border-desk-border bg-desk-card px-2.5 py-1.5">
                  <span className="text-desk-secondary">
                    61.8% Drop Retracement ({selected.data.hurdle_fib_retrace_pct?.toFixed(1) ?? "—"}%)
                  </span>
                  <span className={`shrink-0 font-mono font-bold ${selected.data.hurdle_fib618_ok ? "text-emerald-300" : "text-desk-tertiary"}`}>
                    {selected.data.hurdle_fib618_ok ? "YES" : "NO"}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-desk-tertiary">
                Either hurdle unlocks step-ups above 50% equity.
              </p>
            </div>
          )}

          {/* #4 PROB: Causal 63-Day Historical Odds */}
          {typeof selected.data.prob_dd10_63d_pct === "number" && (
            <div className="rounded-lg border border-desk-border bg-desk-bg p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-desk-text">63D Historical Odds (#4 PROB)</span>
                <span className="font-mono text-[11px] text-desk-tertiary">
                  N={selected.data.hist_state_n ?? 0} days
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
                <div className="rounded border border-desk-border bg-desk-card px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-desk-tertiary">-5% Dip</span>
                  <span className="font-bold text-desk-text">{selected.data.prob_dd5_63d_pct?.toFixed(1)}%</span>
                </div>
                <div className="rounded border border-desk-border bg-desk-card px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-desk-tertiary">-10% Drop</span>
                  <span className={`font-bold ${(selected.data.prob_dd10_63d_pct ?? 0) >= 35 ? "text-rose-300" : (selected.data.prob_dd10_63d_pct ?? 0) >= 22 ? "text-amber-300" : "text-emerald-300"}`}>
                    {selected.data.prob_dd10_63d_pct?.toFixed(1)}%
                  </span>
                </div>
                <div className="rounded border border-desk-border bg-desk-card px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-desk-tertiary">-20% Crash</span>
                  <span className={`font-bold ${(selected.data.prob_dd20_63d_pct ?? 0) >= 20 ? "text-rose-300" : "text-desk-secondary"}`}>
                    {selected.data.prob_dd20_63d_pct?.toFixed(1)}%
                  </span>
                </div>
                <div className="rounded border border-desk-border bg-desk-card px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-desk-tertiary">Avg 3M Ret</span>
                  <span className={`font-bold ${(selected.data.hist_avg_ret63d_pct ?? 0) >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                    {(selected.data.hist_avg_ret63d_pct ?? 0) >= 0 ? "+" : ""}
                    {selected.data.hist_avg_ret63d_pct?.toFixed(2)}%
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-desk-tertiary">
                Strictly causal base rates for this Secular × Regime state (lagged 63 trading days).
              </p>
            </div>
          )}

          {/* Dynamic Next Trigger */}
          <div className="rounded-lg border border-desk-border bg-desk-bg p-3 text-xs space-y-1">
            <div className="font-semibold text-desk-text">What Would Change This Decision?</div>
            <p className="text-desk-secondary leading-relaxed">{buildNextTrigger(selected.data)}</p>
          </div>

          {/* Live All Other Models Cross-Check */}
          <div className="rounded-lg border border-desk-border bg-desk-bg p-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-desk-text">All Other Models (Live)</span>
              <span className="text-[11px] text-desk-tertiary">Cross-Check</span>
            </div>

            {/* Adaptive Wheel */}
            <div className="rounded border border-desk-border bg-desk-card p-2.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <Link href="/wheel" className="font-semibold text-desk-accent hover:underline">
                  Adaptive Wheel &rarr;
                </Link>
                {wheelCheck && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      wheelCheck.inBlackout
                        ? "bg-rose-500/15 text-rose-300"
                        : "bg-desk-raised text-desk-secondary"
                    }`}
                  >
                    {wheelCheck.inBlackout ? "BLACKOUT" : `Earnings ${wheelCheck.daysToEarnings}d`}
                  </span>
                )}
              </div>
              {wheelCheck ? (
                <div className="text-desk-secondary space-y-0.5">
                  <div>
                    <strong className="text-desk-text">{wheelCheck.regimeLabel}</strong> · State:{" "}
                    <span className="font-mono">{wheelCheck.state}</span>
                  </div>
                  <div className="text-desk-tertiary">{wheelCheck.directiveHeadline}</div>
                </div>
              ) : (
                <div className="text-desk-tertiary">
                  {selected.isIndex
                    ? "Index benchmark (feeds Layer-1 macro rules; no Wheel slot)."
                    : "No active Wheel slot for this ticker."}
                </div>
              )}
            </div>

            {/* CSP-Scanner */}
            <div className="rounded border border-desk-border bg-desk-card p-2.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <Link href="/" className="font-semibold text-desk-accent hover:underline">
                  CSP-Scanner &rarr;
                </Link>
                <span className="font-mono text-[10px] text-desk-tertiary">
                  {crossModels.cspSetupCount} live setup{crossModels.cspSetupCount === 1 ? "" : "s"}
                </span>
              </div>
              {cspCheck ? (
                <div className="text-desk-secondary">
                  <strong className="text-emerald-300">Active Put:</strong>{" "}
                  <span className="font-mono">
                    ${cspCheck.strike.toFixed(2)} ({cspCheck.dte}d) · {cspCheck.rocAnnualPct.toFixed(1)}% ann
                  </span>{" "}
                  · Score {cspCheck.score}
                </div>
              ) : cspHeldBack ? (
                <div className="text-amber-300">Held back: {cspHeldBack}</div>
              ) : (
                <div className="text-desk-tertiary">No active CSP setup on {selected.sym} in the latest scan.</div>
              )}
            </div>

            {/* IRA Plan */}
            <div className="rounded border border-desk-border bg-desk-card p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Link href="/ira" className="font-semibold text-desk-accent hover:underline">
                  IRA Plan &rarr;
                </Link>
                {crossModels.iraAsOfDate && (
                  <span className="font-mono text-[10px] text-desk-tertiary">{crossModels.iraAsOfDate}</span>
                )}
              </div>
              {crossModels.iraStrategies.length > 0 ? (
                <div className="space-y-1">
                  {crossModels.iraStrategies.map((st) => (
                    <div key={st.id} className="flex items-center justify-between gap-2">
                      <span className="text-desk-secondary font-medium">{st.name}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          st.regime === "GREEN"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : st.regime === "YELLOW"
                            ? "bg-amber-500/15 text-amber-300"
                            : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {st.regime} · {st.label}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-desk-tertiary">IRA Plan feed currently unavailable.</div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Plain-English Glossary Modal */}
      {glossaryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="umbl-glossary-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGlossaryOpen(false);
          }}
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-card border border-desk-borderStrong bg-desk-card p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-desk-border pb-3">
              <div>
                <h2 id="umbl-glossary-title" className="text-base sm:text-lg font-bold text-desk-text">
                  Plain-English Model Glossary
                </h2>
                <p className="text-xs text-desk-secondary mt-0.5">
                  Each letter answers one simple question — no quant background needed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGlossaryOpen(false)}
                className="rounded-control border border-desk-border bg-desk-raised p-1.5 text-desk-secondary hover:text-desk-text"
                aria-label="Close glossary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {GLOSSARY.map((g) => (
                <div key={g.code} className="rounded-lg border border-desk-border bg-desk-bg p-3 space-y-1">
                  <div className="text-sm font-bold text-desk-text">
                    <span className={`font-mono ${g.color}`}>{g.code}</span> · {g.name}
                  </div>
                  <div className="font-mono text-[11px] text-desk-tertiary">{g.threshold}</div>
                  <p className="text-xs leading-relaxed text-desk-secondary">{g.desc}</p>
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-desk-border bg-desk-bg p-3 space-y-1.5 text-xs text-desk-secondary">
              <div className="font-semibold text-desk-text">Two Non-Scored Stock Context Badges</div>
              <p>
                <strong className="text-desk-text">Driver (MACRO vs. IDIO):</strong> Tells you whether the drop happened with the whole market (<em>MACRO</em>) or on stock-specific news (<em>IDIO</em>, beta-adjusted 21-day return vs. SPY).
              </p>
              <p>
                <strong className="text-desk-text">Structure (BASE / HOLD / BOUNCE / FLUSH):</strong> Tells you whether the 10-day washout low has held for 2+ days with relative strength turning up (<em>BASE</em> — stronger floor) vs. a fresh Day 0–1 drop (<em>FLUSH</em> — knife-catching risk).
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
