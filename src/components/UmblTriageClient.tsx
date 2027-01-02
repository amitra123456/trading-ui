"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  CrossModelSummary,
  UmblDashboardState,
  UmblSymbolState,
} from "@/lib/umbl-data";

type ActionBucket = "buy" | "hold" | "wait";
type Tier = "full" | "half" | "def";
type FilterMode = "all" | "stocks" | "indexes";

interface SymbolEntry {
  sym: string;
  name: string;
  isIndex: boolean;
  data: UmblSymbolState;
  signal: ActionBucket;
  target: number;
  tier: Tier;
}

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

/* ---------- One vocabulary, used on rows, inspector and glossary ---------- */

const TIER_META: Record<
  Tier,
  { label: string; range: string; text: string; bar: string; edge: string; pill: string }
> = {
  full: {
    label: "Core (75–100%)",
    range: "75–100% stock · 0–25% cash",
    text: "text-emerald-300",
    bar: "bg-emerald-400",
    edge: "border-l-emerald-400",
    pill: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  },
  half: {
    label: "Reduced (45–74%)",
    range: "45–74% stock · 26–55% cash",
    text: "text-amber-300",
    bar: "bg-amber-400",
    edge: "border-l-amber-400",
    pill: "border-amber-500/35 bg-amber-500/15 text-amber-300",
  },
  def: {
    label: "Defensive (<45%)",
    range: "0–44% stock · 56–100% cash",
    text: "text-rose-300",
    bar: "bg-rose-400",
    edge: "border-l-rose-400",
    pill: "border-rose-500/35 bg-rose-500/15 text-rose-300",
  },
};

const SIGNAL_LABEL: Record<ActionBucket, string> = {
  buy: "Buy signal",
  hold: "Neutral signal",
  wait: "Defensive signal",
};

function signalName(regime: string): string {
  const r = regime.toUpperCase();
  if (r.includes("GREEN REVERSAL")) return "Green reversal";
  if (r.includes("CYAN BULL")) return "Cyan bull";
  if (r.includes("NEUTRAL") || r.includes("BUFFER")) return "Neutral buffer";
  if (r.includes("RED CASCADE")) return "Red cascade";
  return "Defensive";
}

function tierOf(target: number): Tier {
  if (target >= 75) return "full";
  if (target >= 45) return "half";
  return "def";
}

/** Target used for sizing: the 1+2+4 allocation when present, else the regime's base size. */
function targetOf(s: UmblSymbolState, signal: ActionBucket): number {
  if (typeof s.target_alloc_pct === "number") return s.target_alloc_pct;
  return signal === "buy" ? 100 : signal === "hold" ? 50 : 0;
}

function driverLabel(badge: string): string {
  if (badge === "INDEX") return "Index";
  if (badge.startsWith("MACRO")) return "Market-driven";
  return "Stock-specific";
}

function structureLabel(badge: string): string {
  if (badge.startsWith("BASE")) return "Base";
  if (badge.startsWith("HOLD")) return "Hold";
  if (badge.startsWith("BOUNCE")) return "Bounce";
  return "Flush";
}

/** The one line that explains why the size is what it is. */
function sizingReason(e: SymbolEntry): string {
  const s = e.data;
  const sig = signalName(s.regime);
  if (s.hurdle_capped) {
    if (e.signal === "wait" && s.secular_bull) {
      return `${sig} · trimmed, not zero, while the secular bull holds`;
    }
    return `${sig} · capped until a re-entry hurdle clears`;
  }
  if (s.hurdle_cleared) return `${sig} · re-entry hurdles cleared`;
  return sig;
}

function signalDiffers(e: SymbolEntry): boolean {
  const implied: Tier = e.signal === "buy" ? "full" : e.signal === "hold" ? "half" : "def";
  return implied !== e.tier;
}

function fmtPct(v: number, digits = 1): string {
  return `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(digits)}%`;
}

/** Weekdays elapsed since the as-of date (ET). Holidays are not modelled. */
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

/* ---------- Small building blocks ---------- */

function Gauge({
  label,
  value,
  valueText,
  marks,
  tone,
  polarity,
  hint,
}: {
  label: string;
  value: number;
  valueText: string;
  marks: { at: number; label: string }[];
  tone: string;
  polarity: "Higher is better" | "Higher is worse";
  hint: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium text-desk-text">{label}</span>
        <span className="font-mono text-[13px] font-semibold tabular-nums text-desk-text">{valueText}</span>
      </div>
      <div className="relative mt-1.5 h-2.5 w-full rounded-full bg-desk-bg ring-1 ring-desk-border">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(pct, 1.5)}%` }} />
        {marks.map((m) => (
          <span
            key={m.at}
            title={m.label}
            className="absolute -top-1 h-[18px] w-px bg-desk-text/70"
            style={{ left: `${m.at}%` }}
          />
        ))}
      </div>
      <div className="relative mt-1 h-4 text-[11px] text-desk-tertiary">
        {marks.map((m) => (
          <span key={m.at} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${m.at}%` }}>
            {m.label}
          </span>
        ))}
      </div>
      <div className="flex justify-between gap-2 text-xs text-desk-tertiary">
        <span>{hint}</span>
        <span className="shrink-0">{polarity}</span>
      </div>
    </div>
  );
}

function Section({
  title,
  summary,
  summaryClass = "text-desk-secondary",
  defaultOpen = false,
  children,
}: {
  title: string;
  summary: string;
  summaryClass?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={defaultOpen} className="group border-t border-desk-border">
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className="text-[13px] font-semibold text-desk-text">{title}</span>
        <span className="flex items-center gap-2">
          <span className={`font-mono text-xs ${summaryClass}`}>{summary}</span>
          <ChevronDown className="h-4 w-4 text-desk-tertiary transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="pb-3">{children}</div>
    </details>
  );
}

function Stat({ label, value, note, tone = "text-desk-text" }: { label: string; value: string; note?: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className="truncate text-xs text-desk-tertiary">{label}</div>
      <div className={`font-mono text-base font-semibold tabular-nums ${tone}`}>{value}</div>
      {note && <div className="truncate text-xs text-desk-tertiary">{note}</div>}
    </div>
  );
}

/* ---------- Page ---------- */

export function UmblTriageClient({
  data,
  crossModels,
}: {
  data: UmblDashboardState;
  crossModels: CrossModelSummary;
}) {
  const entries = useMemo<SymbolEntry[]>(() => {
    const list = Object.entries(data.symbols).map(([sym, s]) => {
      const signal = classifyBucket(s.regime);
      const target = targetOf(s, signal);
      return {
        sym,
        name: TICKER_NAMES[sym] || sym,
        isIndex: INDEX_SYMBOLS.has(sym.toUpperCase()),
        data: s,
        signal,
        target,
        tier: tierOf(target),
      };
    });
    const rank: Record<ActionBucket, number> = { buy: 0, hold: 1, wait: 2 };
    return list.sort(
      (a, b) =>
        b.target - a.target ||
        Number(Boolean(b.data.hurdle_cleared)) - Number(Boolean(a.data.hurdle_cleared)) ||
        rank[a.signal] - rank[b.signal] ||
        a.sym.localeCompare(b.sym),
    );
  }, [data.symbols]);

  const [filter, setFilter] = useState<FilterMode>("all");
  const [selectedSym, setSelectedSym] = useState<string>(() => entries[0]?.sym || "SPY");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showMacroDetails, setShowMacroDetails] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [daysOld, setDaysOld] = useState<number | null>(null);
  const glossaryCloseRef = useRef<HTMLButtonElement>(null);
  const glossaryOpenerRef = useRef<HTMLButtonElement>(null);
  const glossaryWasOpen = useRef(false);

  useEffect(() => {
    setDaysOld(tradingDaysOld(data.as_of_date, new Date()));
  }, [data.as_of_date]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setGlossaryOpen(false);
        setSheetOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (glossaryOpen) {
      glossaryWasOpen.current = true;
      glossaryCloseRef.current?.focus();
    } else if (glossaryWasOpen.current) {
      glossaryWasOpen.current = false;
      glossaryOpenerRef.current?.focus();
    }
  }, [glossaryOpen]);

  const filteredEntries = useMemo(() => {
    if (filter === "stocks") return entries.filter((e) => !e.isIndex);
    if (filter === "indexes") return entries.filter((e) => e.isIndex);
    return entries;
  }, [entries, filter]);

  const selected =
    filteredEntries.find((e) => e.sym === selectedSym) ||
    entries.find((e) => e.sym === selectedSym) ||
    filteredEntries[0] ||
    entries[0];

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

  if (!selected) {
    return (
      <div className="rounded-card border border-desk-border bg-desk-card p-8 text-center text-sm text-desk-secondary">
        No UMBL-RS symbols available in the live snapshot.
      </div>
    );
  }

  const s = selected.data;
  const tier = TIER_META[selected.tier];
  const wheelCheck = crossModels.wheelByTicker[selected.sym];
  const cspCheck = crossModels.cspByTicker[selected.sym];
  const cspHeldBack = crossModels.cspHeldBackByTicker[selected.sym];
  const stale = daysOld !== null && daysOld >= 2;

  const pick = (sym: string) => {
    setSelectedSym(sym);
    setSheetOpen(true);
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Hero: what the market is doing, how old the data is */}
      <section className="rounded-card border border-desk-border bg-desk-card p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${weather.iconBg}`}>
              <WeatherIcon className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight text-desk-text sm:text-2xl">UMBL-RS Sizing Board</h1>
              <p className={`mt-0.5 text-sm font-semibold ${weather.tone}`}>{weather.headline}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
                    stale
                      ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                      : "border-desk-border bg-desk-bg text-desk-secondary"
                  }`}
                >
                  {stale && <AlertTriangle className="h-3.5 w-3.5" />}
                  As of {data.as_of_date}
                  {daysOld !== null && (
                    <span className="font-semibold">
                      · {daysOld === 0 ? "latest close" : `${daysOld} trading day${daysOld === 1 ? "" : "s"} old`}
                    </span>
                  )}
                </span>
                {typeof macro?.secular_score_pct === "number" && (
                  <span
                    title="SPY versus its 50-month and 200-week moving averages. While the secular bull holds, defensive signals trim positions instead of going to cash."
                    className="rounded-full border border-desk-border bg-desk-bg px-2.5 py-1 font-medium text-desk-secondary"
                  >
                    Secular trend:{" "}
                    <span className={macro.secular_bull ? "text-emerald-300" : "text-rose-300"}>
                      {macro.secular_bull ? "bull" : "bear"} ({macro.secular_score_pct.toFixed(0)}%)
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div role="group" aria-label="Filter tickers" className="inline-flex rounded-control border border-desk-border bg-desk-bg p-1">
              {(
                [
                  { k: "all", label: `All ${entries.length}` },
                  { k: "stocks", label: `Stocks ${entries.filter((e) => !e.isIndex).length}` },
                  { k: "indexes", label: `Indexes ${entries.filter((e) => e.isIndex).length}` },
                ] as { k: FilterMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.k}
                  type="button"
                  aria-pressed={filter === opt.k}
                  onClick={() => setFilter(opt.k)}
                  className={`min-h-[36px] whitespace-nowrap rounded-md px-3 text-[13px] font-semibold transition-colors ${
                    filter === opt.k ? "bg-desk-raised text-desk-text" : "text-desk-secondary hover:text-desk-text"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              ref={glossaryOpenerRef}
              type="button"
              onClick={() => setGlossaryOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-control border border-desk-border bg-desk-raised px-3 text-[13px] font-semibold text-desk-text transition-colors hover:border-desk-accent"
            >
              <HelpCircle className="h-4 w-4 text-desk-accent" />
              Glossary
            </button>
          </div>
        </div>

        {/* Macro pulse: labelled values instead of a run of abbreviations */}
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-desk-border pt-4 sm:grid-cols-3 lg:grid-cols-6">
          {macro && (
            <Stat
              label="Volatility (VIX)"
              value={vix.toFixed(2)}
              note={`3-month ${vix3m.toFixed(2)} · ratio ${vixRatio.toFixed(2)}`}
              tone={vix >= 30 ? "text-rose-300" : vix >= 22 ? "text-amber-300" : "text-desk-text"}
            />
          )}
          {macro && (
            <Stat
              label="Credit, 3 days"
              value={fmtPct(cred3d, 2)}
              note="HYG vs LQD"
              tone={cred3d < -0.2 ? "text-rose-300" : cred3d < 0 ? "text-amber-300" : "text-desk-text"}
            />
          )}
          <Stat
            label="Red Swan pillars"
            value={`${rsPillars} of 5`}
            note={`score ${rsEma5.toFixed(1)} · alert at 70`}
            tone={rsPillars >= 4 ? "text-rose-300" : rsPillars >= 3 ? "text-amber-300" : "text-desk-text"}
          />
          {macro && (
            <Stat
              label="Liquidation alarms"
              value={`${macroLPillars} of 4`}
              note="Model L"
              tone={macroLPillars >= 3 ? "text-rose-300" : macroLPillars >= 1 ? "text-amber-300" : "text-desk-text"}
            />
          )}
          {typeof macro?.global_breadth_count === "number" && (
            <Stat
              label="Global breadth"
              value={`${macro.global_breadth_count} of 10`}
              note={`above 50-day · context only`}
              tone={macro.global_breadth_count <= 2 ? "text-amber-300" : "text-desk-text"}
            />
          )}
          {typeof macro?.xlk_rsp_ratio === "number" && (
            <Stat
              label="Tech leadership"
              value={macro.xlk_rsp_ratio.toFixed(3)}
              note={`XLK/RSP ${macro.xlk_rsp_above_sma50 ? "above" : "below"} 50-day`}
              tone={macro.xlk_rsp_above_sma50 ? "text-desk-text" : "text-amber-300"}
            />
          )}
          {typeof macro?.lowq_ema5 === "number" && (
            <Stat
              label="Nasdaq 52w lows"
              value={`${macro.lowq_ema5.toFixed(1)}%`}
              note={
                macro.lowq_danger_trim_active
                  ? "Danger Trim active (5–12%)"
                  : macro.lowq_washout_macro
                    ? "Washout Alert (≥12%)"
                    : `LOWQ 5D EMA · ${(macro.lowq_zone ?? "calm").toLowerCase()}`
              }
              tone={
                macro.lowq_danger_trim_active
                  ? "text-rose-300"
                  : macro.lowq_washout_macro
                    ? "text-emerald-300"
                    : macro.lowq_ema5 > 5
                      ? "text-amber-300"
                      : "text-desk-text"
              }
            />
          )}
        </div>

        {macro && (
          <button
            type="button"
            aria-expanded={showMacroDetails}
            onClick={() => setShowMacroDetails((v) => !v)}
            className="mt-3 inline-flex min-h-[36px] items-center gap-1 rounded-control text-[13px] font-medium text-desk-accent hover:underline"
          >
            {showMacroDetails ? "Hide pillar detail" : "Show pillar detail"}
            {showMacroDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        )}

        {/* Expandable RS (5 Pillars), Macro L (4 Alarms) & Secular / Global Breadth Detail */}
        {macro && showMacroDetails && (
          <div className="mt-3 grid grid-cols-1 lg:grid-cols-3 gap-3 rounded-lg border border-desk-border bg-desk-bg p-3 text-xs">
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

      {/* Ranked list (sized by target allocation) + inspector */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <div className="min-w-0 space-y-4 xl:col-span-7">
          {(["full", "half", "def"] as Tier[]).map((tierKey) => {
            const meta = TIER_META[tierKey];
            const items = filteredEntries.filter((e) => e.tier === tierKey);
            return (
              <section key={tierKey} aria-label={meta.label}>
                <div className="mb-2 flex items-baseline gap-2 px-1">
                  <h2 className={`text-sm font-bold uppercase tracking-wider ${meta.text}`}>{meta.label}</h2>
                  <span className="text-xs text-desk-tertiary">{meta.range}</span>
                  <span className="ml-auto font-mono text-xs text-desk-secondary">
                    {items.length} ticker{items.length === 1 ? "" : "s"}
                  </span>
                </div>

                {items.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-desk-border px-4 py-3 text-[13px] text-desk-tertiary">
                    None today.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {items.map((item) => {
                      const d = item.data;
                      const isSelected = selected.sym === item.sym;
                      const ret1 = d.ret1d_pct;
                      return (
                        <button
                          key={item.sym}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => pick(item.sym)}
                          className={`grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 rounded-lg border border-l-4 px-4 py-3 text-left transition-colors sm:grid-cols-[150px_1fr_132px] ${meta.edge} ${
                            isSelected
                              ? "border-y-desk-accent border-r-desk-accent bg-desk-raised"
                              : "border-y-desk-border border-r-desk-border bg-desk-card hover:bg-desk-raised/60"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2">
                              <span className="font-mono text-base font-bold text-desk-text">{item.sym}</span>
                              <span className="truncate text-xs text-desk-tertiary">{item.name}</span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 font-mono text-[13px]">
                              <span className="text-desk-secondary">${d.close.toFixed(2)}</span>
                              {typeof ret1 === "number" && (
                                <span className={`inline-flex items-center ${ret1 >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                                  {ret1 >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                                  {fmtPct(ret1, 2)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="order-3 col-span-2 min-w-0 sm:order-2 sm:col-span-1">
                            <div className="text-[13px] text-desk-text">{sizingReason(item)}</div>
                            <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs text-desk-secondary">
                              <span className="rounded border border-desk-border bg-desk-bg px-1.5 py-0.5">
                                Drawdown <span className="font-mono">{fmtPct(d.dd63_pct)}</span>
                              </span>
                              <span title={structurePlain(d)} className="rounded border border-desk-border bg-desk-bg px-1.5 py-0.5">
                                {structureLabel(d.structure_badge)}
                              </span>
                              <span title={driverPlain(d)} className="rounded border border-desk-border bg-desk-bg px-1.5 py-0.5">
                                {driverLabel(d.driver_badge)}
                              </span>
                            </div>
                          </div>

                          <div className="order-2 w-32 text-right sm:order-3">
                            <div className={`font-mono text-lg font-bold leading-none tabular-nums ${meta.text}`}>
                              {item.target}% Stock
                            </div>
                            <div className="mt-1 font-mono text-[11px] tabular-nums text-desk-tertiary">
                              {Math.max(0, 100 - item.target)}% Cash
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-desk-bg ring-1 ring-desk-border/60">
                              <div className={`h-full ${meta.bar}`} style={{ width: `${Math.max(0, Math.min(100, item.target))}%` }} />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
          <p className="px-1 text-xs text-desk-tertiary">
            Ranked by target equity allocation. The signal sets direction; hurdles and the secular trend set size.
          </p>
        </div>

        {/* Inspector: side panel on desktop, bottom sheet on smaller screens */}
        {sheetOpen && (
          <div className="fixed inset-0 z-40 bg-black/60 xl:hidden" aria-hidden="true" onClick={() => setSheetOpen(false)} />
        )}
        <aside
          aria-label={`${selected.sym} detail`}
          className={`${
            sheetOpen ? "fixed inset-x-0 bottom-0 z-50 max-h-[88vh] overflow-y-auto rounded-t-2xl" : "hidden"
          } min-w-0 border border-desk-border bg-desk-card p-4 sm:p-5 xl:sticky xl:inset-x-auto xl:bottom-auto xl:top-20 xl:z-auto xl:col-span-5 xl:block xl:max-h-none xl:overflow-visible xl:rounded-card`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h2 className="font-mono text-2xl font-bold text-desk-text">{selected.sym}</h2>
                <span className="truncate text-[13px] text-desk-secondary">{selected.name}</span>
              </div>
              <div className="mt-0.5 font-mono text-[13px] text-desk-secondary">
                ${s.close.toFixed(2)}
                {typeof s.ret1d_pct === "number" && (
                  <span className={s.ret1d_pct >= 0 ? " text-emerald-300" : " text-rose-300"}> {fmtPct(s.ret1d_pct, 2)}</span>
                )}
                <span className="text-desk-tertiary"> · drawdown {fmtPct(s.dd63_pct)} from 63-day high</span>
              </div>
            </div>
            <div className="flex shrink-0 items-start gap-3">
              <div className="text-right">
                <div className={`font-mono text-2xl sm:text-3xl font-bold leading-none tabular-nums ${tier.text}`}>
                  {selected.target}% Stock
                </div>
                <div className="mt-1 font-mono text-xs tabular-nums text-desk-secondary">
                  {Math.max(0, 100 - selected.target)}% Cash · <span className={`font-sans font-semibold ${tier.text}`}>{tier.label}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Close detail"
                className="flex h-11 w-11 items-center justify-center rounded-control border border-desk-border bg-desk-raised text-desk-secondary xl:hidden"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Allocation scale with tier boundaries */}
          <div className="relative mt-4 h-2.5 w-full rounded-full bg-desk-bg ring-1 ring-desk-border">
            <div className={`h-full rounded-full ${tier.bar}`} style={{ width: `${Math.max(1.5, Math.min(100, selected.target))}%` }} />
            <span className="absolute -top-1 left-[45%] h-[18px] w-px bg-desk-text/70" />
            <span className="absolute -top-1 left-[75%] h-[18px] w-px bg-desk-text/70" />
          </div>
          <div className="relative mt-1 h-4 text-[11px] text-desk-tertiary">
            <span className="absolute left-0">Defensive</span>
            <span className="absolute left-[45%] pl-1">Reduced · 45%</span>
            <span className="absolute left-[75%] pl-1">Core · 75%</span>
          </div>

          {/* Decision */}
          <div className="mt-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-desk-tertiary">What to do today</div>
            <p className="mt-1.5 text-base font-semibold leading-snug text-desk-text">
              Hold {selected.target}% {selected.sym} stock · {Math.max(0, 100 - selected.target)}% cash.
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-desk-secondary">{buildPlainSummary(selected.sym, s)}</p>
            {signalDiffers(selected) && (
              <div className="mt-3 flex gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-[13px] leading-relaxed text-desk-text">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  <strong>Signal and size differ.</strong> The {SIGNAL_LABEL[selected.signal].toLowerCase()} alone says
                  “{s.posture}”. The allocation layer sets {selected.target}% stock / {Math.max(0, 100 - selected.target)}% cash
                  {s.hurdle_capped ? " because no re-entry hurdle has cleared" : ""}
                  {selected.signal === "wait" && s.secular_bull ? " and keeps a core position while the secular bull holds" : ""}.
                </span>
              </div>
            )}
          </div>

          <div className="mt-4 rounded-lg border border-desk-border bg-desk-bg p-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-desk-tertiary">What would change this</div>
            <p className="mt-1 text-[13px] leading-relaxed text-desk-text">{buildNextTrigger(s)}</p>
            {s.hurdle_capped && (
              <p className="mt-1 text-[13px] leading-relaxed text-desk-text">
                Size rises above 50% once price closes above ${s.sma50?.toFixed(2) ?? "—"} (50-day) and ${s.ema20.toFixed(2)} (EMA20),
                or retraces 61.8% of the drop (now {s.hurdle_fib_retrace_pct?.toFixed(1) ?? "—"}%).
              </p>
            )}
            {s.lowq_danger_trimmed && (
              <p className="mt-1 text-[13px] leading-relaxed text-rose-200">
                <strong>LOWQ Danger Trim active:</strong> Size is capped at 50% because Red Swan is elevated (RS ≥ 50)
                and Nasdaq 52-week lows are in the 5–12% breakdown zone.
              </p>
            )}
          </div>
          {s.lowq_washout_alert && (
            <div className="mt-3 flex gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-[13px] leading-relaxed text-emerald-100">
              <span>
                <strong>Washout Alert (display only):</strong> Nasdaq 52-week lows reached capitulation (LOWQ ≥ 12%)
                during a ≥ 8% drawdown. Historical rebound odds are elevated, though this badge does not override target size.
              </span>
            </div>
          )}

          <div className="mt-4">
            <Section title="Model gauges" summary={`${signalName(s.regime)}`} defaultOpen>
              <div className="space-y-4 pt-1">
                <Gauge
                  label="U · Trend compass"
                  value={s.u_zeroma_v2_ema3}
                  valueText={`${s.u_zeroma_v2_ema3.toFixed(1)}%`}
                  marks={[
                    { at: 42, label: "42" },
                    { at: 52, label: "52" },
                  ]}
                  tone={s.u_zeroma_v2_ema3 >= 52 ? "bg-emerald-400" : s.u_zeroma_v2_ema3 < 42 ? "bg-rose-400" : "bg-amber-400"}
                  polarity="Higher is better"
                  hint="Trend strength · exit under 42, bull from 52"
                />
                <Gauge
                  label="M · Crash speedometer"
                  value={s.m_ema5}
                  valueText={`${s.m_ema5.toFixed(1)}% · ${s.dm_ema5 <= 0 ? "cooling" : "rising"} ${fmtPct(s.dm_ema5).replace("%", "")}`}
                  marks={[
                    { at: 70, label: "70" },
                    { at: 85, label: "85" },
                  ]}
                  tone={s.m_ema5 >= 70 ? "bg-rose-400" : s.m_ema5 >= 45 ? "bg-amber-400" : "bg-emerald-400"}
                  polarity="Higher is worse"
                  hint="Panic speed · warn 70, emergency 85"
                />
                <Gauge
                  label={s.b_gate_open ? "B · Bottom detector" : "B · Bottom detector (locked near highs)"}
                  value={s.model_b}
                  valueText={s.b_gate_open ? `${s.model_b.toFixed(1)}%` : `locked · raw ${s.model_b_raw.toFixed(1)}%`}
                  marks={[{ at: 40, label: "40" }]}
                  tone={!s.b_gate_open ? "bg-desk-tertiary/50" : s.model_b >= 40 ? "bg-emerald-400" : "bg-desk-tertiary"}
                  polarity="Higher is better"
                  hint={s.b_gate_open ? "Reversal from 40 with the dead-cat gate open" : "Unlocks after a 10% dip"}
                />
                <Gauge
                  label="L · Liquidation counter"
                  value={s.model_l}
                  valueText={`${s.model_l} of 100`}
                  marks={[
                    { at: 60, label: "60" },
                    { at: 80, label: "80" },
                  ]}
                  tone={s.model_l >= 80 ? "bg-rose-400" : s.model_l >= 60 ? "bg-amber-400" : "bg-emerald-400"}
                  polarity="Higher is worse"
                  hint="Panic signals · block 60, crash 80"
                />
                <Gauge
                  label="RS · Red Swan radar"
                  value={rsEma5}
                  valueText={`${rsEma5.toFixed(1)} · ${rsPillars} of 5 pillars`}
                  marks={[{ at: 70, label: "70" }]}
                  tone={rsPillars >= 4 && rsEma5 >= 70 ? "bg-rose-400" : "bg-emerald-400"}
                  polarity="Higher is worse"
                  hint="Early-top fragility · alert from 70"
                />
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="font-medium text-desk-text">DC · Dead-cat gate</span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${s.dc_cleared ? "text-emerald-300" : "text-rose-300"}`}
                  >
                    {s.dc_cleared ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                    {s.dc_cleared ? "Open: bounces can be trusted" : "Closed: wait"}
                  </span>
                </div>
              </div>
            </Section>

            {typeof s.hurdle_cleared === "boolean" && (
              <Section
                title="Re-entry hurdles"
                summary={s.hurdle_cleared ? "Cleared" : s.hurdle_capped ? "Capped at 50%" : "Pending"}
                summaryClass={s.hurdle_cleared ? "text-emerald-300" : "text-amber-300"}
              >
                <ul className="space-y-1.5 text-[13px]">
                  <li className="flex items-center justify-between gap-3">
                    <span className="text-desk-secondary">
                      Close above 50-day (${s.sma50?.toFixed(2) ?? "—"}) and EMA20 (${s.ema20.toFixed(2)})
                    </span>
                    <span className={`shrink-0 font-semibold ${s.hurdle_wk_ma_ok ? "text-emerald-300" : "text-desk-secondary"}`}>
                      {s.hurdle_wk_ma_ok ? "Met" : "Not met"}
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-3">
                    <span className="text-desk-secondary">
                      Retrace 61.8% of the drop (now {s.hurdle_fib_retrace_pct?.toFixed(1) ?? "—"}%)
                    </span>
                    <span className={`shrink-0 font-semibold ${s.hurdle_fib618_ok ? "text-emerald-300" : "text-desk-secondary"}`}>
                      {s.hurdle_fib618_ok ? "Met" : "Not met"}
                    </span>
                  </li>
                </ul>
                <p className="mt-2 text-xs text-desk-tertiary">Either one lifts the 50% cap.</p>
              </Section>
            )}

            {typeof s.prob_dd10_63d_pct === "number" && (
              <Section
                title="63-day historical odds"
                summary={`${s.prob_dd10_63d_pct.toFixed(0)}% chance of a 10% drop`}
                summaryClass={s.prob_dd10_63d_pct >= 35 ? "text-rose-300" : s.prob_dd10_63d_pct >= 22 ? "text-amber-300" : "text-desk-secondary"}
              >
                <div className="grid grid-cols-4 gap-3">
                  <Stat label="5% dip" value={`${s.prob_dd5_63d_pct?.toFixed(0)}%`} />
                  <Stat label="10% drop" value={`${s.prob_dd10_63d_pct.toFixed(0)}%`} tone={s.prob_dd10_63d_pct >= 35 ? "text-rose-300" : "text-desk-text"} />
                  <Stat label="20% crash" value={`${s.prob_dd20_63d_pct?.toFixed(0)}%`} tone={(s.prob_dd20_63d_pct ?? 0) >= 20 ? "text-rose-300" : "text-desk-text"} />
                  <Stat
                    label="Avg 3-mo return"
                    value={fmtPct(s.hist_avg_ret63d_pct ?? 0)}
                    tone={(s.hist_avg_ret63d_pct ?? 0) >= 0 ? "text-desk-text" : "text-rose-300"}
                  />
                </div>
                <p className="mt-2 text-xs text-desk-tertiary">
                  Base rates from {s.hist_state_n ?? 0} past days in this secular and signal state, lagged 63 trading days.
                </p>
              </Section>
            )}

            <Section title="Context" summary={`${structureLabel(s.structure_badge)} · ${driverLabel(s.driver_badge)}`}>
              <div className="space-y-2 text-[13px] leading-relaxed text-desk-secondary">
                <p>
                  <strong className="text-desk-text">{structureLabel(s.structure_badge)}.</strong> {structurePlain(s)}
                </p>
                <p>
                  <strong className="text-desk-text">{driverLabel(s.driver_badge)}.</strong> {driverPlain(s)}
                </p>
              </div>
            </Section>

            <Section
              title="Other models"
              summary={[wheelCheck ? "Wheel" : null, cspCheck ? "CSP put" : cspHeldBack ? "CSP held back" : null].filter(Boolean).join(" · ") || "No overlap"}
            >
              <dl className="space-y-2.5 text-[13px]">
                <div>
                  <dt>
                    <Link href="/wheel" className="font-semibold text-desk-accent hover:underline">
                      Adaptive Wheel
                    </Link>
                  </dt>
                  <dd className="text-desk-secondary">
                    {wheelCheck
                      ? `${wheelCheck.regimeLabel} · ${wheelCheck.state} · ${wheelCheck.directiveHeadline}${
                          wheelCheck.inBlackout ? " · earnings blackout" : ` · earnings in ${wheelCheck.daysToEarnings}d`
                        }`
                      : selected.isIndex
                      ? "Index benchmark; no Wheel slot."
                      : "No Wheel slot for this ticker."}
                  </dd>
                </div>
                <div>
                  <dt>
                    <Link href="/" className="font-semibold text-desk-accent hover:underline">
                      CSP-Scanner
                    </Link>
                  </dt>
                  <dd className="text-desk-secondary">
                    {cspCheck
                      ? `Active put $${cspCheck.strike.toFixed(2)}, ${cspCheck.dte} days, ${cspCheck.rocAnnualPct.toFixed(1)}% annualized, score ${cspCheck.score}`
                      : cspHeldBack
                      ? `Held back: ${cspHeldBack}`
                      : `No setup on ${selected.sym} in the latest scan.`}
                  </dd>
                </div>
                <div>
                  <dt>
                    <Link href="/ira" className="font-semibold text-desk-accent hover:underline">
                      IRA Plan
                    </Link>
                  </dt>
                  <dd className="text-desk-secondary">
                    {crossModels.iraStrategies.length > 0
                      ? crossModels.iraStrategies.map((st) => `${st.name}: ${st.regime.toLowerCase()} (${st.label})`).join(" · ")
                      : "Feed unavailable."}
                  </dd>
                </div>
              </dl>
            </Section>
          </div>
        </aside>
      </div>

      {/* Plain-English Glossary Modal */}
      {glossaryOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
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
                ref={glossaryCloseRef}
                type="button"
                onClick={() => setGlossaryOpen(false)}
                className="rounded-control border border-desk-border bg-desk-raised flex h-11 w-11 items-center justify-center text-desk-secondary hover:text-desk-text"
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
                <strong className="text-desk-text">Driver (Market-driven vs. Stock-specific):</strong> Tells you whether the drop happened with the whole market or on stock-specific news (beta-adjusted 21-day return vs. SPY).
              </p>
              <p>
                <strong className="text-desk-text">Structure (Base / Hold / Bounce / Flush):</strong> Tells you whether the 10-day washout low has held for 2+ days with relative strength turning up (<em>Base</em> — stronger floor) vs. a fresh Day 0–1 drop (<em>Flush</em> — knife-catching risk).
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
