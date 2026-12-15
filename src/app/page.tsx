"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { Setup, Snapshot, HeldBack, Position, ActiveSignal, ClosedTrade } from "@/types/snapshot";
import { formatCurrency, formatPercent, formatNumber } from "@/lib/data";
import SignalChartModal from "@/components/SignalChartModal";
import SectorFilter, { SectorData } from "@/components/SectorFilter";
import EquityCurve from "@/components/EquityCurve";
import MarketRegimeCard, { MarketRegimeData } from "@/components/MarketRegimeCard";
import EvidencePage from "@/app/evidence/page";
import RulesPage from "@/app/rules/page";

/** "2026-11-18T15:33:53.98-05:00" -> "Nov 18, 3:33 PM ET" (keeps the ET wall-clock time from the string). */
function formatAsOf(iso?: string): string {
  if (!iso) return "time unknown";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return iso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const h = Number(m[4]);
  const h12 = ((h + 11) % 12) + 1;
  return `${months[Number(m[2]) - 1]} ${Number(m[3])}, ${h12}:${m[5]} ${h >= 12 ? "PM" : "AM"} ET`;
}

/**
 * Display status for a simulated trade. The pipeline labels every put more than 3% out of the money
 * "Hold (Theta Harvesting) · Safe OTM", even when the put now costs several times the credit received.
 * These positions are relabelled from their P&L so the badge never calls a position "safe".
 */
function positionView(a: ActiveSignal): { label: string; color: string; detail?: string } {
  const base = { label: a.status, color: a.badge_color || "#38BDF8", detail: a.triage_action };
  if (a.protocol !== "HOLD_THETA") return base;
  const cushion = a.current_spot > 0 ? ((a.current_spot - a.strike) / a.current_spot) * 100 : 0;
  const lossX = Math.abs(a.profit_pct) / 100; // loss as a multiple of the credit received
  if (a.profit_pct >= 0) {
    return {
      label: "Hold · time decay working",
      color: "#38BDF8",
      detail: `${cushion.toFixed(1)}% above the strike and the put has lost value since it was sold.`,
    };
  }
  if (a.profit_pct <= -100) {
    return {
      label: "At risk · loss exceeds credit",
      color: "#FF8B5C",
      detail: `Still ${cushion.toFixed(1)}% above the strike, but the put now costs ${(1 + lossX).toFixed(1)}× the credit. Decide: close, or accept assignment risk.`,
    };
  }
  return {
    label: "Watch · premium rising",
    color: "#F2B24C",
    detail: `Still ${cushion.toFixed(1)}% above the strike, but buying the put back now costs ${Math.abs(a.profit_pct).toFixed(0)}% more than the credit received.`,
  };
}

export default function CspScannerPage() {
  const [activeView, setActiveView] = useState<"screener" | "open" | "history" | "analysis" | "rules">("screener");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [preset, setPreset] = useState<"conservative" | "core" | "aggressive" | "custom">("core");
  
  // Primary CC-Scanner-style Screener Filters
  const [greenDaysOnly, setGreenDaysOnly] = useState(false);
  const [topSectorsOnly, setTopSectorsOnly] = useState(false);
  const [topSectorsN, setTopSectorsN] = useState<number>(4);

  // Market sentiment & sector ranking data (shared with CC-Scanner)
  const [marketRegime, setMarketRegime] = useState<MarketRegimeData | null>(null);
  useEffect(() => {
    fetch("/cc/data/latest.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setMarketRegime(d))
      .catch(() => setMarketRegime(null));
  }, []);

  // Filter toggle states (all start inactive so full qualified universe is visible, then filter dynamically)
  const [skipEarnings, setSkipEarnings] = useState(false);
  const [redDaysOnly, setRedDaysOnly] = useState(false);
  const [hideHeld, setHideHeld] = useState(false);
  const [requireMacroVpoc, setRequireMacroVpoc] = useState(false);
  const [requireOte618, setRequireOte618] = useState(false);
  const [skipDeterioratingNews, setSkipDeterioratingNews] = useState(false);

  // Tree expansion state for Active Positions & Closed Trades
  const [expandedActiveTrees, setExpandedActiveTrees] = useState<Record<string, boolean>>({});
  const [expandedClosedTrees, setExpandedClosedTrees] = useState<Record<string, boolean>>({});
  const [expandAllActive, setExpandAllActive] = useState(false);
  const [expandAllClosed, setExpandAllClosed] = useState(false);

  // Setups table: per-row strike-options expanders and the daily chart modal
  const [expandedLadders, setExpandedLadders] = useState<Record<string, boolean>>({});
  const [chartSetup, setChartSetup] = useState<Setup | null>(null);

  // S&P 500 sector filter (each sector = its 10 largest companies by market cap)
  const [sectorData, setSectorData] = useState<SectorData | null>(null);
  const [sector, setSector] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/sectors")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setSectorData(d))
      .catch(() => setSectorData(null));
  }, []);

  // Admin Review & Approval State (status: approved | disapproved | none, and comments)
  const [reviewRecords, setReviewRecords] = useState<Record<string, { status: "approved" | "disapproved" | "none"; comment: string }>>({});

  useEffect(() => {
    // 1. Initial cached read
    try {
      const cached = localStorage.getItem("csp_review_records");
      if (cached) {
        setReviewRecords(JSON.parse(cached));
      }
    } catch (e) {}

    // 2. Fetch from /api/approve
    fetch("/api/approve")
      .then((r) => r.json())
      .then((data) => {
        if (data.records && typeof data.records === "object") {
          setReviewRecords(data.records);
          localStorage.setItem("csp_review_records", JSON.stringify(data.records));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    async function loadData() {
      try {
        const res = await fetch("/api/snapshot", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setSnapshot(data);
        }
      } catch (e) {
        console.error("Failed to load snapshot:", e);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const heldTickers = useMemo(() => {
    return new Set(snapshot?.positions?.map((p) => p.ticker.toUpperCase()) || []);
  }, [snapshot]);

  // Counts for toggle chips
  const earningsHoldCount = useMemo(() => {
    if (!snapshot?.setups) return 0;
    return snapshot.setups.filter((s) => s.watchouts?.some((w) => w.title.toLowerCase().includes("earning"))).length;
  }, [snapshot]);

  const heldInUniverseCount = useMemo(() => {
    if (!snapshot?.setups) return 0;
    return snapshot.setups.filter((s) => heldTickers.has(s.ticker.toUpperCase())).length;
  }, [snapshot, heldTickers]);

  const macroVpocPassCount = useMemo(() => {
    if (!snapshot?.setups) return 0;
    return snapshot.setups.filter((s) => typeof s.levels?.macro_vpoc === "number" && s.strike <= s.levels.macro_vpoc).length;
  }, [snapshot]);

  const ote618PassCount = useMemo(() => {
    if (!snapshot?.setups) return 0;
    return snapshot.setups.filter((s) => typeof s.levels?.ote_618 === "number" && s.strike <= s.levels.ote_618).length;
  }, [snapshot]);

  const deterioratingNewsCount = useMemo(() => {
    if (!snapshot?.setups) return 0;
    return snapshot.setups.filter((s) => s.news_sentiment?.is_deteriorating).length;
  }, [snapshot]);

  // Map ticker -> sector name from sectorData (and normalize sector names for Top N ranking lookup)
  const tickerToSector = useMemo(() => {
    const m: Record<string, string> = {};
    if (sectorData?.sectors) {
      for (const [secName, list] of Object.entries(sectorData.sectors)) {
        for (const r of list) m[r.ticker.toUpperCase()] = secName;
      }
    }
    return m;
  }, [sectorData]);

  const topRankedSectorNames = useMemo(() => {
    const ss = marketRegime?.sector_sentiment || {};
    return new Set(
      Object.entries(ss)
        .filter(([, info]) => info.rs_rank <= topSectorsN)
        .map(([name]) => name.toLowerCase())
    );
  }, [marketRegime, topSectorsN]);

  // Filter setups based on preset and toggles
  const filteredSetups = useMemo(() => {
    if (!snapshot?.setups) return [];
    return snapshot.setups.filter((s) => {
      // Preset gates
      if (preset === "conservative" && (s.cushion_pct < 15.0 || s.score < 70)) return false;
      if (preset === "core" && (s.cushion_pct < 12.0 || s.score < 65)) return false;
      if (preset === "aggressive" && s.cushion_pct < 8.0) return false;

      // Primary CC-Scanner-style filters: Green days, Top 1-8 sectors, Skip bad news
      if (greenDaysOnly) {
        const isGreen =
          typeof s.day_change_pct === "number"
            ? s.day_change_pct > 0
            : s.is_red_day === false;
        if (!isGreen) return false;
      }
      if (topSectorsOnly && topRankedSectorNames.size > 0) {
        const secName = (tickerToSector[s.ticker.toUpperCase()] || (s as unknown as { sector?: string }).sector || "").toLowerCase();
        if (!secName || !topRankedSectorNames.has(secName)) return false;
      }

      // Secondary toggle chips
      if (skipEarnings && s.watchouts?.some((w) => w.title.toLowerCase().includes("earning") || w.detail.toLowerCase().includes("earning"))) return false;
      if (redDaysOnly && (s.is_red_day === false || (typeof s.day_change_pct === "number" && s.day_change_pct >= 0))) return false;
      if (hideHeld && heldTickers.has(s.ticker.toUpperCase())) return false;
      if (requireMacroVpoc && !(typeof s.levels?.macro_vpoc === "number" && s.strike <= s.levels.macro_vpoc)) return false;
      if (requireOte618 && !(typeof s.levels?.ote_618 === "number" && s.strike <= s.levels.ote_618)) return false;
      if (skipDeterioratingNews && s.news_sentiment?.is_deteriorating) return false;

      // Sector chip
      if (sector && sectorData && !(sectorData.sectors[sector] || []).some((r) => r.ticker === s.ticker.toUpperCase())) return false;

      return true;
    });
  }, [snapshot, preset, greenDaysOnly, topSectorsOnly, topRankedSectorNames, tickerToSector, skipEarnings, redDaysOnly, hideHeld, requireMacroVpoc, requireOte618, skipDeterioratingNews, heldTickers, sector, sectorData]);

  const setupTickerSet = useMemo(() => new Set((snapshot?.setups || []).map((s) => s.ticker.toUpperCase())), [snapshot]);
  const heldBackReasons = useMemo(() => {
    const m: Record<string, string> = {};
    (snapshot?.held_back || []).forEach((h) => { m[h.ticker.toUpperCase()] = h.reason; });
    return m;
  }, [snapshot]);

  // Aggregate "If you take all N"
  const totals = useMemo(() => {
    const totalCash = filteredSetups.reduce((acc, s) => acc + s.collateral, 0);
    const totalCredit = filteredSetups.reduce((acc, s) => acc + s.credit, 0);
    const avgRoc = filteredSetups.length > 0 ? filteredSetups.reduce((acc, s) => acc + s.roc_cycle_pct, 0) / filteredSetups.length : 0;
    return { totalCash, totalCredit, avgRoc };
  }, [filteredSetups]);

  // Card 2: Active in-flight open positions
  const activeSignals = useMemo(() => {
    return (snapshot?.active_signals || []) as ActiveSignal[];
  }, [snapshot]);

  const activeStats = useMemo(() => {
    if (!activeSignals.length) return { count: 0, tpHit: 0, harvesting: 0, tested: 0 };
    const tpHit = activeSignals.filter((a) => a.profit_pct >= 50.0).length;
    const harvesting = activeSignals.filter((a) => a.profit_pct >= 0.0 && a.profit_pct < 50.0).length;
    const tested = activeSignals.filter((a) => a.profit_pct < 0.0).length;
    return { count: activeSignals.length, tpHit, harvesting, tested };
  }, [activeSignals]);

  // Card 3: Closed trades
  const closedTrades = useMemo(() => {
    return (snapshot?.closed_trades || []) as ClosedTrade[];
  }, [snapshot]);

  const closedStats = useMemo(() => {
    if (!closedTrades.length) return { count: 0, wr: 0, totalPnl: 0, avgDays: 0 };
    const wins = closedTrades.filter((t) => t.result === "WIN").length;
    const wr = (wins / closedTrades.length) * 100;
    const totalPnl = closedTrades.reduce((sum, t) => sum + (t.realized_gain * 100), 0);
    const avgDays = closedTrades.reduce((sum, t) => sum + t.days_held, 0) / closedTrades.length;
    return { count: closedTrades.length, wr, totalPnl, avgDays };
  }, [closedTrades]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 w-64 bg-desk-card rounded-control" />
        <div className="h-14 w-full bg-desk-card rounded-control" />
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-3 h-96 bg-desk-card rounded-card" />
          <div className="h-96 bg-desk-card rounded-card" />
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="rounded-card border border-desk-risk/30 bg-desk-risk/10 p-8 text-center">
        <h2 className="text-lg font-bold text-desk-riskText">Snapshot Data Unavailable</h2>
        <p className="text-sm text-desk-secondary mt-2">
          Unable to load the snapshot. Ensure <code>data/snapshots/latest.json</code> exists.
        </p>
      </div>
    );
  }

  const presetRules = {
    conservative: "≥ 15% Cushion · Score ≥ 70 · Low Beta Pullbacks",
    core: "≥ 12% Cushion · Score ≥ 65 · 30-45 DTE · Strict Institutional",
    aggressive: "≥ 8% Cushion · Score ≥ 60 · Momentum / Shorter DTE",
    custom: "Custom user-configured rule parameters",
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* 1. Header with Metadata */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-desk-border pb-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-desk-text">CSP-Scanner</h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                snapshot.run?.status === "ok"
                  ? "bg-desk-raised text-desk-secondary border-desk-border"
                  : "bg-amber-500/10 text-amber-400 border-amber-500/30"
              }`}
              title={`Run ${snapshot.run?.run_id || "unknown"} · status: ${snapshot.run?.status || "unknown"}`}
            >
              {snapshot.run?.status === "ok" ? "Snapshot" : `Partial snapshot`} &middot; {formatAsOf(snapshot.run?.as_of_et)}
            </span>
          </div>
          <p className="text-xs text-desk-secondary mt-1">
            Run {snapshot.run?.run_id || "—"} &middot; Option prices may be delayed or indicative; check your broker before trading.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-desk-tertiary">Data sources:</span>
          {Object.entries(snapshot.run?.sources || {}).map(([k, v]) => (
            <span key={k} className="rounded bg-desk-raised px-2 py-0.5 text-[11px] font-mono text-desk-secondary border border-desk-border" title={k}>
              {k}: {v}
            </span>
          ))}
        </div>
      </div>

      {/* Top Card: Market Sentiment & Sector Rankings (Identical to CC-Scanner) */}
      <MarketRegimeCard
        data={marketRegime}
        topSectorsOnly={topSectorsOnly}
        topSectorsN={topSectorsN}
        onSelectTopN={(rank) => {
          setTopSectorsN(rank);
          setTopSectorsOnly(true);
        }}
      />

      {/* Strategy Sub-Navigation Bar (Under Market Sentiment & Sector Rankings) */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-card border border-desk-border bg-desk-card p-1.5">
        {(
          [
            { id: "screener", label: "Screener", count: filteredSetups.length },
            { id: "open", label: "Open Trades", count: activeSignals.length },
            { id: "history", label: "History", count: closedTrades.length },
            { id: "analysis", label: "Historical Analysis" },
            { id: "rules", label: "Rules" },
          ] as const
        ).map((tab) => {
          const isCurrent = activeView === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveView(tab.id)}
              className={`inline-flex items-center gap-2 rounded-control px-4 py-2 text-xs font-semibold transition-all ${
                isCurrent
                  ? "bg-desk-accent text-desk-bg shadow-sm"
                  : "text-desk-secondary hover:bg-desk-raised hover:text-desk-text"
              }`}
            >
              <span>{tab.label}</span>
              {"count" in tab && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                    isCurrent ? "bg-desk-bg/20 text-desk-bg" : "bg-desk-raised text-desk-secondary"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeView === "screener" && (
      <>
      {/* 1. Primary CC-Scanner-Style Filter Bar: Green days, Top 1-8 Sectors Dropdown, Skip Bad News */}
      <div className="rounded-card border border-desk-border bg-desk-card px-4 py-3 flex flex-wrap items-center gap-5">
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-desk-text cursor-pointer select-none">
          <input
            type="checkbox"
            checked={greenDaysOnly}
            onChange={(e) => {
              setGreenDaysOnly(e.target.checked);
              if (e.target.checked) setRedDaysOnly(false);
            }}
            className="h-4 w-4 rounded border-desk-border accent-emerald-400 cursor-pointer"
          />
          <span>Green days</span>
          <span className="font-normal text-desk-tertiary">(up today)</span>
        </label>

        <div className="inline-flex items-center gap-2 text-xs font-semibold text-desk-text">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={topSectorsOnly}
              onChange={(e) => setTopSectorsOnly(e.target.checked)}
              className="h-4 w-4 rounded border-desk-border accent-desk-accent cursor-pointer"
            />
            <span>Top</span>
          </label>
          <select
            aria-label="Number of top sectors"
            value={topSectorsN}
            onChange={(e) => {
              setTopSectorsN(Number(e.target.value));
              setTopSectorsOnly(true);
            }}
            className="rounded-control border border-desk-border bg-desk-bg px-2.5 py-1 font-mono text-xs font-semibold text-desk-text focus:border-desk-accent focus:outline-none"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <span className="font-normal text-desk-secondary">sectors only</span>
        </div>

        <label
          className="inline-flex items-center gap-2 text-xs font-semibold text-desk-text cursor-pointer select-none"
          title="Exclude stocks whose 5-day news sentiment is negative or deteriorating vs 21-day baseline"
        >
          <input
            type="checkbox"
            checked={skipDeterioratingNews}
            onChange={(e) => setSkipDeterioratingNews(e.target.checked)}
            className="h-4 w-4 rounded border-desk-border accent-rose-400 cursor-pointer"
          />
          <span>Skip bad news</span>
          {deterioratingNewsCount > 0 && (
            <span className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${skipDeterioratingNews ? "bg-rose-500/20 text-rose-300 font-bold" : "bg-desk-raised text-desk-tertiary"}`}>
              {skipDeterioratingNews ? `-${deterioratingNewsCount}` : `${deterioratingNewsCount}`}
            </span>
          )}
        </label>
      </div>

      {/* 2. Preset Segmented Control & Filter Toggles */}
      <div className="rounded-card border border-desk-border bg-desk-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center rounded-control bg-desk-bg p-1 border border-desk-border">
            {(["conservative", "core", "aggressive", "custom"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPreset(p)}
                className={`min-h-[36px] rounded-control px-3.5 py-1.5 text-xs font-semibold capitalize transition-all ${
                  preset === p
                    ? "bg-desk-raised text-desk-text shadow-sm"
                    : "text-desk-secondary hover:text-desk-text"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSkipEarnings(!skipEarnings)}
              className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-semibold border transition-all ${
                skipEarnings
                  ? "bg-amber-500/15 border-amber-500/50 text-amber-400 shadow-sm"
                  : "bg-desk-bg border-desk-border text-desk-secondary hover:text-desk-text hover:border-desk-borderHover"
              }`}
              title="Filter out stocks with upcoming earnings announcements"
            >
              <span className={`w-2 h-2 rounded-full ${skipEarnings ? "bg-amber-400" : "bg-desk-border"}`} />
              Skip earnings weeks
              {earningsHoldCount > 0 && (
                <span className={`px-1.5 py-0.5 rounded text-[11px] font-mono ${skipEarnings ? "bg-amber-500/20 text-amber-300 font-bold" : "bg-desk-raised text-desk-tertiary"}`}>
                  {skipEarnings ? `-${earningsHoldCount}` : `${earningsHoldCount}`}
                </span>
              )}
            </button>
            <button
              onClick={() => setRedDaysOnly(!redDaysOnly)}
              className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-semibold border transition-all ${
                redDaysOnly
                  ? "bg-rose-500/15 border-rose-500/50 text-rose-400 shadow-sm"
                  : "bg-desk-bg border-desk-border text-desk-secondary hover:text-desk-text hover:border-desk-borderHover"
              }`}
              title="Only show stocks having a red day / pullback"
            >
              <span className={`w-2 h-2 rounded-full ${redDaysOnly ? "bg-rose-400" : "bg-desk-border"}`} />
              Red days only
            </button>
            <button
              onClick={() => setHideHeld(!hideHeld)}
              className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-semibold border transition-all ${
                hideHeld
                  ? "bg-desk-accent/15 border-desk-accent/50 text-desk-accent shadow-sm"
                  : "bg-desk-bg border-desk-border text-desk-secondary hover:text-desk-text hover:border-desk-borderHover"
              }`}
              title="Hide stocks where you already hold open positions"
            >
              <span className={`w-2 h-2 rounded-full ${hideHeld ? "bg-desk-accent" : "bg-desk-border"}`} />
              Hide names I hold
              {heldInUniverseCount > 0 && (
                <span className={`px-1.5 py-0.5 rounded text-[11px] font-mono ${hideHeld ? "bg-desk-accent/20 text-desk-accent font-bold" : "bg-desk-raised text-desk-tertiary"}`}>
                  {hideHeld ? `-${heldInUniverseCount}` : `${heldInUniverseCount} held`}
                </span>
              )}
            </button>
            <label
              className={`min-h-[36px] inline-flex items-center gap-2 rounded-control px-3 py-1.5 text-xs font-semibold border cursor-pointer select-none transition-all ${
                requireMacroVpoc
                  ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300 shadow-sm"
                  : "bg-desk-bg border-desk-border text-desk-secondary hover:text-desk-text hover:border-desk-borderHover"
              }`}
              title="Backtest-verified filter: cuts 63% of OOS losers while keeping 87% of profit"
            >
              <input
                type="checkbox"
                checked={requireMacroVpoc}
                onChange={(e) => setRequireMacroVpoc(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-desk-border accent-emerald-400 cursor-pointer"
              />
              <span>Strike ≤ Macro VPOC (252d)</span>
              <span className={`px-1.5 py-0.5 rounded text-[11px] font-mono ${requireMacroVpoc ? "bg-emerald-500/20 text-emerald-200 font-bold" : "bg-desk-raised text-desk-tertiary"}`}>
                {macroVpocPassCount}
              </span>
            </label>
            <label
              className={`min-h-[36px] inline-flex items-center gap-2 rounded-control px-3 py-1.5 text-xs font-semibold border cursor-pointer select-none transition-all ${
                requireOte618
                  ? "bg-sky-500/15 border-sky-500/50 text-sky-300 shadow-sm"
                  : "bg-desk-bg border-desk-border text-desk-secondary hover:text-desk-text hover:border-desk-borderHover"
              }`}
              title="Backtest-verified filter: cuts 40% of OOS losers while keeping 89% of profit"
            >
              <input
                type="checkbox"
                checked={requireOte618}
                onChange={(e) => setRequireOte618(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-desk-border accent-sky-400 cursor-pointer"
              />
              <span>Strike ≤ OTE 0.618</span>
              <span className={`px-1.5 py-0.5 rounded text-[11px] font-mono ${requireOte618 ? "bg-sky-500/20 text-sky-200 font-bold" : "bg-desk-raised text-desk-tertiary"}`}>
                {ote618PassCount}
              </span>
            </label>
            <label
              className={`min-h-[36px] inline-flex items-center gap-2 rounded-control px-3 py-1.5 text-xs font-semibold border cursor-pointer select-none transition-all ${
                skipDeterioratingNews
                  ? "bg-rose-500/15 border-rose-500/50 text-rose-300 shadow-sm"
                  : "bg-desk-bg border-desk-border text-desk-secondary hover:text-desk-text hover:border-desk-borderHover"
              }`}
              title="Exclude stocks whose 5-day news sentiment is negative (≤ -15) or deteriorating vs 21-day baseline (Δ ≤ -10)"
            >
              <input
                type="checkbox"
                checked={skipDeterioratingNews}
                onChange={(e) => setSkipDeterioratingNews(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-desk-border accent-rose-400 cursor-pointer"
              />
              <span>Skip deteriorating news</span>
              <span className={`px-1.5 py-0.5 rounded text-[11px] font-mono ${skipDeterioratingNews ? "bg-rose-500/20 text-rose-200 font-bold" : "bg-desk-raised text-desk-tertiary"}`}>
                {deterioratingNewsCount > 0 ? (skipDeterioratingNews ? `-${deterioratingNewsCount}` : `${deterioratingNewsCount} flagged`) : "0"}
              </span>
            </label>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-desk-tertiary pt-1 border-t border-desk-border/50">
          <span>{presetRules[preset]}</span>
          <Link href="/rules" className="text-desk-accent hover:underline">
            Edit rules
          </Link>
        </div>

        <SectorFilter
          data={sectorData}
          selected={sector}
          onSelect={setSector}
          setupTickers={setupTickerSet}
          heldBack={heldBackReasons}
        />
      </div>

      {/* 4. Main 2-Column Grid (Card 1: Table + Right Rail) */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Setups Table: Card 1 */}
        <div className="flex-1 min-w-0 rounded-card border border-desk-border bg-desk-card overflow-hidden">
          <div className="p-4 border-b border-desk-border bg-desk-raised/60 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-desk-text uppercase tracking-wider flex items-center gap-2">
                <span>⚡ Today&apos;s Qualified Setups</span>
                <span className="text-xs font-mono font-normal text-desk-accent">({filteredSetups.length} ready to enter)</span>
              </h2>
              <p className="text-xs text-desk-secondary mt-0.5">
                Evaluated at market close (3:35 PM ET) &middot; Min {snapshot.rules?.cushion_min_pct || 12}% Cushion &middot; 1X Standard Allocation (1 Contract)
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-center text-sm">
              <thead className="border-b border-desk-border bg-desk-raised text-xs text-desk-secondary font-medium uppercase tracking-wider">
                <tr>
                  <th className="py-3 pl-3 pr-0 text-center w-10"><span className="sr-only">Strike options</span></th>
                  <th className="py-3 px-3 text-center">Stock</th>
                  <th className="py-3 px-3 text-center">Date of Signal</th>
                  <th className="py-3 px-3 text-center">Current Price</th>
                  <th className="py-3 px-3 text-center">Put Strike</th>
                  <th className="py-3 px-3 text-center">Put Expiration</th>
                  <th className="py-3 px-3 text-center">Credit</th>
                  <th className="py-3 px-3 text-center">Position Size</th>
                  <th className="py-3 px-3 text-center">Return/Cycle</th>
                  <th className="py-3 px-3 text-center">Model Score</th>
                  <th className="py-3 px-4 text-center">Expert Analysis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-desk-border font-mono text-xs">
                {filteredSetups.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-12 text-center text-desk-secondary font-sans text-sm">
                      No setups qualify under current filters. Try relaxing the cushion or enabling earnings weeks.
                    </td>
                  </tr>
                ) : (
                  filteredSetups.map((s) => {
                    const sym = s.ticker.toUpperCase();
                    const rec = reviewRecords[sym] || { status: "none", comment: "" };
                    const status = rec.status;
                    const comment = rec.comment;
                    const signalDate = s.spot_ts ? s.spot_ts.slice(0, 10) : (snapshot.run?.as_of_et?.slice(0, 10) || "2026-11-18");

                    const ladderOpen = !!expandedLadders[sym];

                    return (
                      <React.Fragment key={s.ticker}>
                      <tr className={`hover:bg-desk-raised/60 transition-colors ${status === "approved" ? "bg-emerald-500/[0.02]" : status === "disapproved" ? "bg-rose-500/[0.02]" : ""}`}>
                        {/* 0. Strike options expander */}
                        <td className="py-3.5 pl-3 pr-0 text-center">
                          <button
                            onClick={() => setExpandedLadders((prev) => ({ ...prev, [sym]: !prev[sym] }))}
                            className={`h-7 w-7 rounded-control border text-xs font-bold transition-colors ${
                              ladderOpen
                                ? "bg-desk-accent/20 border-desk-accent text-desk-accent"
                                : "bg-desk-raised border-desk-border text-desk-secondary hover:text-desk-text"
                            }`}
                            aria-expanded={ladderOpen}
                            aria-label={`${ladderOpen ? "Hide" : "Show"} strike options for ${s.ticker}`}
                            title="Recommended strike and the next 2 safer strikes"
                          >
                            {ladderOpen ? "▾" : "▸"}
                          </button>
                        </td>

                        {/* 1. Stock: opens the daily chart */}
                        <td className="py-3.5 px-3 font-sans text-center">
                          <button
                            onClick={() => setChartSetup(s)}
                            className="inline-flex flex-col items-center hover:text-desk-accent group"
                            title={`Open ${s.ticker} daily chart`}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <span className="text-sm font-mono text-desk-accent font-bold group-hover:underline">{s.ticker}</span>
                              {heldTickers.has(sym) && (
                                <span className="rounded bg-sky-500/15 px-1 py-0.2 text-[11px] font-mono text-sky-400 font-semibold border border-sky-500/30" title="Held in your open portfolio">
                                  HELD
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-desk-secondary truncate max-w-[110px]">{s.name}</span>
                          </button>
                          {s.news_sentiment && (
                            <div className="mt-1">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold border ${
                                  s.news_sentiment.is_deteriorating
                                    ? "bg-rose-500/15 text-rose-300 border-rose-500/40"
                                    : s.news_sentiment.trend === "improving"
                                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                                    : "bg-desk-raised text-desk-tertiary border-desk-border"
                                }`}
                                title={
                                  s.news_sentiment.headlines?.[0]?.headline
                                    ? `5D: ${s.news_sentiment.score_5d > 0 ? "+" : ""}${s.news_sentiment.score_5d} vs 21D: ${s.news_sentiment.score_21d > 0 ? "+" : ""}${s.news_sentiment.score_21d} — ${s.news_sentiment.headlines[0].headline}`
                                    : `5D: ${s.news_sentiment.score_5d} vs 21D: ${s.news_sentiment.score_21d}`
                                }
                              >
                                {s.news_sentiment.is_deteriorating
                                  ? "↓ Deteriorating"
                                  : s.news_sentiment.trend === "improving"
                                  ? "↑ Improving"
                                  : "• Stable"}
                              </span>
                            </div>
                          )}
                        </td>

                        {/* 2. Date of Signal */}
                        <td className="py-3.5 px-3 font-mono text-center">
                          <div className="font-medium text-white">{signalDate}</div>
                          <div className="text-[11px] text-desk-tertiary">3:35 PM ET</div>
                        </td>

                        {/* 3. Current Price */}
                        <td className="py-3.5 px-3 font-mono font-bold text-center">
                          <div className="text-white">${s.spot.toFixed(2)}</div>
                          {typeof (s as any).day_change_pct === "number" && (
                            <div className={`text-[11px] font-medium ${(s as any).day_change_pct < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                              {(s as any).day_change_pct > 0 ? "+" : ""}{(s as any).day_change_pct.toFixed(2)}%
                            </div>
                          )}
                        </td>

                        {/* 4. Put Strike */}
                        <td className="py-3.5 px-3 font-mono text-center">
                          <div className="font-bold text-emerald-400">${s.strike.toFixed(1)}P</div>
                          <div className="text-[11px] text-desk-secondary">+{s.cushion_pct.toFixed(1)}% Cushion</div>
                          {typeof s.levels?.macro_vpoc === "number" && (
                            <div
                              className={`text-[10px] mt-0.5 ${
                                s.strike <= s.levels.macro_vpoc ? "text-emerald-300" : "text-amber-300/80"
                              }`}
                              title="252-day Macro VPOC (1Y Volume-Weighted Average Price)"
                            >
                              VPOC ${s.levels.macro_vpoc.toFixed(1)} {s.strike <= s.levels.macro_vpoc ? "✓" : "↑"}
                            </div>
                          )}
                          {typeof s.levels?.vwap20 === "number" && (
                            <div className="text-[10px] text-desk-tertiary" title="20-day VWAP">
                              20d VWAP ${s.levels.vwap20.toFixed(1)}
                            </div>
                          )}
                        </td>

                        {/* 5. Put Expiration */}
                        <td className="py-3.5 px-3 font-mono text-center">
                          <div className="font-semibold text-white">{s.expiry}</div>
                          <div className="text-[11px] text-desk-tertiary">{s.dte} DTE</div>
                          {s.watchouts?.some((w) => w.title.toLowerCase().includes("earning")) && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1 py-0.2 text-[11px] font-mono text-amber-400 border border-amber-500/30 mt-0.5" title="Trade spans earnings announcement window">
                              ⚠️ Earnings
                            </span>
                          )}
                        </td>

                        {/* 6. Credit */}
                        <td className="py-3.5 px-3 font-mono text-center">
                          <div className="font-semibold text-desk-text">${s.bid.toFixed(2)}</div>
                          <div className="text-[11px] text-desk-secondary">(${s.credit.toFixed(0)})</div>
                        </td>

                        {/* 7. Position Size (1X or 2x..) */}
                        <td className="py-3.5 px-3 font-mono text-center">
                          <div className="flex justify-center">
                            {s.sizing_tier === "2x" ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                                🔥 2X (2 Cont)
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-desk-raised text-desk-secondary border border-desk-border whitespace-nowrap">
                                1X (1 Cont)
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 8. Return/Cycle */}
                        <td className="py-3.5 px-3 font-mono text-center">
                          <div className="font-bold text-desk-accent">+{s.roc_cycle_pct.toFixed(2)}%</div>
                          <div className="text-[11px] text-desk-secondary">({s.roc_annual_pct.toFixed(1)}% Ann.)</div>
                        </td>

                        {/* 9. Model Score */}
                        <td className="py-3.5 px-3 font-mono text-center">
                          <div className="inline-flex flex-col items-center">
                            <span className="font-bold text-white px-2 py-0.5 rounded bg-desk-raised border border-desk-border">
                              {s.score.toFixed(1)}
                            </span>
                            <span className="text-[11px] text-desk-tertiary mt-0.5">
                              PoS {s.odds_otm_market_pct.toFixed(0)}%
                            </span>
                          </div>
                        </td>

                        {/* 10. Approved Column (Green Tick or Red Cross with Comment Note) */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex flex-col items-center justify-center">
                            {status === "approved" ? (
                              <div
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-control bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 font-bold shadow-sm select-none"
                                title={comment ? `Approved: ${comment}` : "Approved by Admin"}
                              >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="20 6 9 17 4 12" />
                                </svg>
                                <span className="text-[11px] font-mono">Approved</span>
                              </div>
                            ) : status === "disapproved" ? (
                              <div
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-control bg-rose-500/15 border border-rose-500/40 text-rose-400 font-bold shadow-sm select-none"
                                title={comment ? `Disapproved: ${comment}` : "Disapproved by Admin"}
                              >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                  <line x1="18" y1="6" x2="6" y2="18" />
                                  <line x1="6" y1="6" x2="18" y2="18" />
                                </svg>
                                <span className="text-[11px] font-mono">Disapproved</span>
                              </div>
                            ) : (
                              <div
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-control bg-desk-raised border border-desk-border text-desk-tertiary select-none"
                                title="Pending Admin Review"
                              >
                                <span className="text-[11px]">⏳</span>
                                <span className="text-[11px] font-mono">Pending</span>
                              </div>
                            )}

                            {comment && (
                              <div
                                className="text-[11px] text-desk-secondary font-mono italic mt-1 max-w-[130px] truncate"
                                title={comment}
                              >
                                💬 {comment}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Strike options: recommended strike + next 2 safer strikes */}
                      {ladderOpen && (
                        <tr className="bg-[#0B0E14]">
                          <td colSpan={11} className="px-4 py-3 text-left font-sans">
                            {s.strike_ladder && s.strike_ladder.length > 0 ? (
                              <div className="space-y-2">
                                <p className="text-xs text-desk-secondary">
                                  {s.ticker} puts expiring {s.expiry} ({s.dte} DTE) · stock ${s.spot.toFixed(2)} at signal.
                                  Mid = halfway between bid and ask; ROI = mid ÷ strike; PoS = market-implied chance of expiring worthless (1 − |delta|); breakeven = strike − mid.
                                </p>
                                <div className="overflow-x-auto rounded-control border border-desk-border">
                                  <table className="w-full text-xs font-mono">
                                    <thead className="bg-desk-raised text-desk-secondary uppercase tracking-wider">
                                      <tr>
                                        <th className="py-2 px-3 text-left">Strike</th>
                                        <th className="py-2 px-3 text-right">Below stock</th>
                                        <th className="py-2 px-3 text-right">Bid / Ask</th>
                                        <th className="py-2 px-3 text-right">Mid</th>
                                        <th className="py-2 px-3 text-right">ROI (cycle / yr)</th>
                                        <th className="py-2 px-3 text-right">PoS</th>
                                        <th className="py-2 px-3 text-right">Breakeven</th>
                                        <th className="py-2 px-3 text-right">Open int.</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-desk-border">
                                      {s.strike_ladder.map((l) => (
                                        <tr key={l.strike} className={l.role === "recommended" ? "bg-desk-accent/5" : ""}>
                                          <td className="py-2 px-3 text-left">
                                            <span className="font-bold text-desk-text">${l.strike.toFixed(2)}</span>
                                            <span className={`ml-2 rounded px-1.5 py-0.5 text-[11px] ${l.role === "recommended" ? "bg-desk-accent/15 text-desk-accent" : "bg-desk-raised text-desk-secondary"}`}>
                                              {l.role === "recommended" ? "Recommended" : "Safer"}
                                            </span>
                                          </td>
                                          <td className="py-2 px-3 text-right text-desk-secondary">{l.cushion_pct.toFixed(1)}%</td>
                                          <td className="py-2 px-3 text-right text-desk-secondary">
                                            {l.bid > 0 ? `$${l.bid.toFixed(2)} / $${l.ask.toFixed(2)}` : "no bid"}
                                          </td>
                                          <td className="py-2 px-3 text-right font-semibold text-desk-text">${l.mid.toFixed(2)}</td>
                                          <td className="py-2 px-3 text-right text-desk-text">
                                            {l.roi_cycle_pct.toFixed(2)}% <span className="text-desk-tertiary">/ {l.roi_annual_pct.toFixed(1)}%</span>
                                          </td>
                                          <td className="py-2 px-3 text-right text-desk-text">{l.pos_pct > 0 ? `${l.pos_pct.toFixed(0)}%` : "—"}</td>
                                          <td className="py-2 px-3 text-right text-desk-text">${l.breakeven.toFixed(2)}</td>
                                          <td className="py-2 px-3 text-right text-desk-secondary">{l.open_interest.toLocaleString()}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-desk-secondary">
                                Strike options are added by the daily scan, and this snapshot ({formatAsOf(snapshot.run?.as_of_et)}) was made before that feature existed. They will appear after the next scan.
                              </p>
                            )}

                            {s.levels && (
                              <div className="mt-3 rounded-lg border border-desk-border bg-desk-card p-3">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-desk-text mb-2 text-left">
                                  VWAP &amp; Proven Support Levels (Real Daily OHLCV)
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs text-left">
                                  <div className="rounded bg-desk-raised px-2.5 py-1.5 border border-desk-border/60">
                                    <div className="text-[10px] uppercase text-desk-tertiary">Macro VPOC (252d)</div>
                                    <div className={`font-bold ${typeof s.levels.macro_vpoc === "number" && s.strike <= s.levels.macro_vpoc ? "text-emerald-300" : "text-desk-text"}`}>
                                      {typeof s.levels.macro_vpoc === "number" ? `$${s.levels.macro_vpoc.toFixed(2)}` : "—"}
                                    </div>
                                    <div className="text-[10px] text-desk-secondary">
                                      {typeof s.levels.macro_vpoc === "number" ? (s.strike <= s.levels.macro_vpoc ? "Strike ≤ VPOC ✓" : "Strike > VPOC") : "—"}
                                    </div>
                                  </div>
                                  <div className="rounded bg-desk-raised px-2.5 py-1.5 border border-desk-border/60">
                                    <div className="text-[10px] uppercase text-desk-tertiary">20-Day VWAP</div>
                                    <div className="font-bold text-desk-text">
                                      {typeof s.levels.vwap20 === "number" ? `$${s.levels.vwap20.toFixed(2)}` : "—"}
                                    </div>
                                    <div className="text-[10px] text-desk-secondary">Short-term volume avg</div>
                                  </div>
                                  <div className="rounded bg-desk-raised px-2.5 py-1.5 border border-desk-border/60">
                                    <div className="text-[10px] uppercase text-desk-tertiary">Anchored VWAP</div>
                                    <div className="font-bold text-desk-text">
                                      {typeof s.levels.avwap === "number" ? `$${s.levels.avwap.toFixed(2)}` : "—"}
                                    </div>
                                    <div className="text-[10px] text-desk-secondary">From swing-low anchor</div>
                                  </div>
                                  <div className="rounded bg-desk-raised px-2.5 py-1.5 border border-desk-border/60">
                                    <div className="text-[10px] uppercase text-desk-tertiary">OTE 0.618 (60d)</div>
                                    <div className={`font-bold ${typeof s.levels.ote_618 === "number" && s.strike <= s.levels.ote_618 ? "text-sky-300" : "text-desk-text"}`}>
                                      {typeof s.levels.ote_618 === "number" ? `$${s.levels.ote_618.toFixed(2)}` : "—"}
                                    </div>
                                    <div className="text-[10px] text-desk-secondary">
                                      {typeof s.levels.ote_618 === "number" ? (s.strike <= s.levels.ote_618 ? "Strike ≤ OTE ✓" : "Strike > OTE") : "—"}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {s.off_exchange && (
                              <div className="mt-3 rounded-lg border border-desk-border bg-desk-card p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-2">
                                  <span className="font-semibold uppercase tracking-wider text-desk-text">
                                    FINRA TRF Off-Exchange (Exchange D · 15m Delayed SIP)
                                  </span>
                                  <span className="font-mono text-desk-tertiary">
                                    Window: {s.off_exchange.window_label} · {s.off_exchange.sampled_trades.toLocaleString()} SIP trades sampled
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                                  <div className="rounded bg-desk-raised px-2.5 py-1.5 border border-desk-border/60">
                                    <div className="text-[10px] uppercase text-desk-tertiary">Off-Exchange %</div>
                                    <div className="font-bold text-desk-text">{s.off_exchange.trf_pct.toFixed(1)}%</div>
                                    <div className="text-[10px] text-desk-secondary">
                                      {s.off_exchange.trf_volume.toLocaleString()} / {s.off_exchange.total_sampled_volume.toLocaleString()} sh
                                    </div>
                                  </div>
                                  <div className="rounded bg-desk-raised px-2.5 py-1.5 border border-desk-border/60">
                                    <div className="text-[10px] uppercase text-desk-tertiary">TRF VWAP</div>
                                    <div className="font-bold text-desk-text">
                                      {s.off_exchange.trf_vwap ? `$${s.off_exchange.trf_vwap.toFixed(2)}` : "—"}
                                    </div>
                                    <div className="text-[10px] text-desk-secondary">Exchange D avg price</div>
                                  </div>
                                  <div className="rounded bg-desk-raised px-2.5 py-1.5 border border-desk-border/60">
                                    <div className="text-[10px] uppercase text-desk-tertiary">10k+ Share Blocks</div>
                                    <div className="font-bold text-desk-text">{s.off_exchange.block_prints_10k}</div>
                                    <div className="text-[10px] text-desk-secondary">FINRA TRF prints ≥ 10k</div>
                                  </div>
                                  <div className="rounded bg-desk-raised px-2.5 py-1.5 border border-desk-border/60">
                                    <div className="text-[10px] uppercase text-desk-tertiary">Largest TRF Print</div>
                                    <div className="font-bold text-desk-text">
                                      {s.off_exchange.largest_trf_block
                                        ? `${s.off_exchange.largest_trf_block.size.toLocaleString()} @ $${s.off_exchange.largest_trf_block.price.toFixed(2)}`
                                        : "—"}
                                    </div>
                                    <div className="text-[10px] text-desk-secondary truncate">
                                      {s.off_exchange.largest_trf_block?.timestamp || "No exchange D prints"}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {s.news_sentiment && (
                              <div className="mt-3 rounded-lg border border-desk-border bg-desk-card p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-2">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold uppercase tracking-wider text-desk-text">
                                      News Sentiment (5D vs 21D · 0 Score Weight)
                                    </span>
                                    <span
                                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                        s.news_sentiment.is_deteriorating
                                          ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                                          : s.news_sentiment.trend === "improving"
                                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                          : "bg-desk-raised text-desk-secondary border border-desk-border"
                                      }`}
                                    >
                                      {s.news_sentiment.is_deteriorating
                                        ? "Deteriorating"
                                        : s.news_sentiment.trend === "improving"
                                        ? "Improving"
                                        : "Stable"}
                                    </span>
                                  </div>
                                  <span className="font-mono text-desk-tertiary">
                                    5D: <strong className="text-desk-text">{s.news_sentiment.score_5d > 0 ? `+${s.news_sentiment.score_5d}` : s.news_sentiment.score_5d}</strong> · 10D: {s.news_sentiment.score_10d > 0 ? `+${s.news_sentiment.score_10d}` : s.news_sentiment.score_10d} · 21D: {s.news_sentiment.score_21d > 0 ? `+${s.news_sentiment.score_21d}` : s.news_sentiment.score_21d} · Δ5v21: <strong className={s.news_sentiment.momentum_delta <= -10 ? "text-rose-400" : s.news_sentiment.momentum_delta >= 10 ? "text-emerald-400" : "text-desk-text"}>{s.news_sentiment.momentum_delta > 0 ? `+${s.news_sentiment.momentum_delta}` : s.news_sentiment.momentum_delta}</strong>
                                  </span>
                                </div>
                                {s.news_sentiment.headlines && s.news_sentiment.headlines.length > 0 && (
                                  <ul className="space-y-1 text-left text-[11px] text-desk-secondary">
                                    {s.news_sentiment.headlines.map((h, i) => (
                                      <li key={i} className="flex items-start gap-2">
                                        <span
                                          className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                            h.polarity === "Negative" || h.polarity === "Bearish"
                                              ? "bg-rose-500/15 text-rose-300"
                                              : h.polarity === "Positive" || h.polarity === "Bullish"
                                              ? "bg-emerald-500/15 text-emerald-300"
                                              : "bg-desk-raised text-desk-tertiary"
                                          }`}
                                        >
                                          {h.polarity}
                                        </span>
                                        <span className="text-desk-tertiary font-mono shrink-0">{h.date}</span>
                                        <span className="text-desk-text">{h.headline}</span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Rail: Portfolio Impact & Held Back (Narrower & Smaller Fonts) */}
        <div className="w-full lg:w-60 xl:w-64 shrink-0 space-y-3.5">
          {/* "If you take all N" card */}
          <div className="rounded-card border border-desk-border bg-desk-card p-3.5 space-y-3">
            <h2 className="text-xs font-bold text-desk-text uppercase tracking-wider">
              If you take all {filteredSetups.length}
            </h2>

            <div className="space-y-2.5 font-mono text-xs">
              <div>
                <span className="text-[11px] text-desk-tertiary block uppercase">Cash collateral</span>
                <span className="text-sm font-bold text-desk-text">{formatCurrency(totals.totalCash)}</span>
              </div>

              <div>
                <span className="text-[11px] text-desk-tertiary block uppercase">Credit collected</span>
                <span className="text-sm font-bold text-desk-accent">{formatCurrency(totals.totalCredit)}</span>
              </div>

              <div>
                <span className="text-[11px] text-desk-tertiary block uppercase">Avg return / cycle</span>
                <span className="text-xs font-bold text-desk-text">{totals.avgRoc.toFixed(2)}%</span>
              </div>
            </div>

            {filteredSetups.length > 5 && (
              <div className="rounded-control bg-desk-caution/10 border border-desk-caution/30 p-2 text-[11px] text-desk-cautionText font-sans leading-tight">
                ⚠️ Sector concentration warning: taking all {filteredSetups.length} setups exceeds recommended collateral cap.
              </div>
            )}
          </div>

          {/* "Held Back · N" card */}
          <div className="rounded-card border border-desk-border bg-desk-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-desk-text uppercase tracking-wider">
                Held back &middot; {snapshot.held_back?.length || 0}
              </h2>
              <span className="text-[11px] text-desk-tertiary">Gates</span>
            </div>

            <div className="divide-y divide-desk-border/60 max-h-72 overflow-y-auto pr-1">
              {(!snapshot.held_back || snapshot.held_back.length === 0) ? (
                <div className="text-[11px] text-desk-secondary py-2">No candidates held back.</div>
              ) : (
                snapshot.held_back.slice(0, 10).map((h, i) => (
                  <div key={i} className="py-2 text-[11px]">
                    <span className="font-mono font-bold text-desk-accent text-xs">{h.ticker}</span>
                    <p className="text-desk-secondary text-[11px] leading-tight mt-0.5">{h.reason}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
      </>
      )}

      {/* ========================================================= */}
      {/* 5. Card 2: Active Open Positions (In-Flight Until 50% TP) */}
      {/* ========================================================= */}
      {activeView === "open" && (
      <div className="rounded-card border border-desk-border bg-desk-card overflow-hidden space-y-4">
        <div className="p-4 border-b border-desk-border bg-desk-raised/60 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-desk-text uppercase tracking-wider flex items-center gap-2">
              <span>⏳ Model Tracker: Simulated Open Trades</span>
              <span className="text-xs font-mono font-normal text-amber-400">({activeSignals.length} simulated)</span>
            </h2>
            <p className="text-xs text-desk-secondary mt-0.5">
              Trades the simulator would have opened, marked with model (Black-Scholes) prices. These are not your account. Sorted newest first.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="px-2.5 py-1 rounded bg-desk-bg border border-desk-border text-desk-secondary">
              Total Active: <strong className="text-desk-text">{activeStats.count}</strong>
            </span>
            <span className="px-2.5 py-1 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              🎯 50% TP Hit: <strong>{activeStats.tpHit}</strong>
            </span>
            <span className="px-2.5 py-1 rounded bg-desk-accent/10 border border-desk-accent/30 text-desk-accent">
              ⏳ Harvesting: <strong>{activeStats.harvesting}</strong>
            </span>
            <span className="px-2.5 py-1 rounded bg-desk-risk/10 border border-desk-risk/30 text-desk-riskText">
              Losing: <strong>{activeStats.tested}</strong>
            </span>
            <button
              onClick={() => {
                const next = !expandAllActive;
                setExpandAllActive(next);
                const m: Record<string, boolean> = {};
                activeSignals.forEach((a, i) => {
                  m[`${a.ticker}-${a.entry_date}-${i}`] = next;
                });
                setExpandedActiveTrees(m);
              }}
              className="px-2.5 py-1 rounded bg-desk-raised hover:bg-desk-border border border-desk-border text-desk-accent hover:text-white transition-colors font-bold"
              title="Expand or collapse lifecycle breakdown for all active trades"
            >
              {expandAllActive ? "▲ Collapse All" : "▼ Expand All"}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="border-b border-desk-border bg-desk-raised text-[11px] text-desk-secondary font-medium uppercase tracking-tight">
              <tr>
                <th className="py-2.5 px-2 text-center w-12">Details</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Entry Date</th>
                <th className="py-2.5 px-2">Stock</th>
                <th className="py-2.5 px-1.5 text-center">Rolls</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Put Strike</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Spot Price</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Cushion</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Entry Credit</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Put Mark</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Unrealized P&amp;L</th>
                <th className="py-2.5 px-2 min-w-[95px] max-w-[120px]">Progress</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Expiry</th>
                <th className="py-2.5 px-2 text-right">Action Protocol</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-desk-border font-mono text-[11px]">
              {activeSignals.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-8 text-center text-desk-secondary font-sans text-xs">
                    No active positions currently recorded in flight.
                  </td>
                </tr>
              ) : (
                activeSignals.map((a, idx) => {
                  const rowKey = `${a.ticker}-${a.entry_date}-${idx}`;
                  const isExpanded = expandedActiveTrees[rowKey] ?? expandAllActive;
                  const cushion = a.current_spot > 0 ? ((a.current_spot - a.strike) / a.current_spot) * 100 : 0;
                  const unrealizedDollars = (a.entry_price - a.current_price) * 100;
                  const pnlColor =
                    a.profit_pct >= 50.0
                      ? "text-emerald-400"
                      : a.profit_pct >= 0
                      ? "text-desk-accent"
                      : "text-desk-riskText";

                  return (
                    <React.Fragment key={rowKey}>
                      <tr className="hover:bg-desk-raised/60 transition-colors">
                        {/* 1. Lifecycle Expander */}
                        <td className="py-2 px-2 text-center">
                          <button
                            onClick={() =>
                              setExpandedActiveTrees((prev) => ({
                                ...prev,
                                [rowKey]: !isExpanded,
                              }))
                            }
                            className={`px-1.5 py-0.5 rounded text-[11px] font-bold border transition-colors ${
                              isExpanded
                                ? "bg-desk-accent/20 border-desk-accent text-desk-accent"
                                : "bg-desk-raised border-desk-border text-desk-secondary hover:text-white"
                            }`}
                            title="Toggle lifecycle & roll details"
                          >
                            {isExpanded ? "▼ Hide" : "▶ Expand"}
                          </button>
                        </td>

                        {/* 2. Entry Date */}
                        <td className="py-2 px-2 text-desk-secondary whitespace-nowrap text-[11px]">{a.entry_date}</td>

                        {/* 3. Stock */}
                        <td className="py-2 px-2 font-sans font-bold">
                          <Link href={`/ticket/${a.ticker}`} className="text-desk-accent hover:underline">
                            {a.ticker}
                          </Link>
                        </td>

                        {/* 4. Rolls Badge */}
                        <td className="py-2 px-1.5 text-center">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-bold whitespace-nowrap ${
                              a.rolls === 0
                                ? "bg-desk-bg border border-desk-border text-desk-secondary"
                                : a.rolls === 1
                                ? "bg-purple-500/15 border border-purple-500/30 text-purple-300"
                                : "bg-amber-500/20 border border-amber-500/40 text-amber-300"
                            }`}
                            title={a.rolls >= 2 ? "Hard 2-Roll Cap reached" : `${a.rolls} rolls executed`}
                          >
                            {a.rolls === 0 ? "0 Rolls" : a.rolls === 1 ? "1 Roll" : "2 Rolls (Max)"}
                          </span>
                        </td>

                        {/* 5. Put Strike */}
                        <td className="py-2 px-2 font-semibold text-desk-text whitespace-nowrap">${a.strike.toFixed(1)}P</td>

                        {/* 6. Spot Price */}
                        <td className="py-2 px-2 text-desk-text whitespace-nowrap">${a.current_spot.toFixed(2)}</td>

                        {/* 7. Cushion */}
                        <td className="py-2 px-2 whitespace-nowrap">
                          <span className={cushion > 0 ? "text-desk-accent font-semibold" : "text-desk-riskText font-semibold"}>
                            {cushion > 0 ? "+" : ""}{cushion.toFixed(1)}%
                          </span>
                        </td>

                        {/* 8. Entry Credit */}
                        <td className="py-2 px-2 text-desk-text whitespace-nowrap">${a.entry_price.toFixed(2)}</td>

                        {/* 9. Put Mark */}
                        <td className="py-2 px-2 font-bold text-desk-text whitespace-nowrap">${a.current_price.toFixed(2)}</td>

                        {/* 10. Unrealized P&L ($ & %) */}
                        <td className="py-2 px-2 font-mono whitespace-nowrap">
                          <div className={`font-bold ${pnlColor}`}>
                            {unrealizedDollars >= 0 ? "+" : ""}${unrealizedDollars.toFixed(0)}
                          </div>
                          <div className={`text-[11px] ${pnlColor}`}>
                            {a.profit_pct <= -100
                              ? `−${(Math.abs(a.profit_pct) / 100).toFixed(1)}× credit`
                              : `${a.profit_pct > 0 ? "+" : ""}${a.profit_pct.toFixed(1)}%`}
                          </div>
                        </td>

                        {/* 11. Progress Bar */}
                        <td className="py-2 px-2 min-w-[90px] max-w-[115px]">
                          {(() => {
                            const isPos = a.profit_pct >= 0;
                            const rightW = isPos ? Math.min(50, (a.profit_pct / 50.0) * 50) : 0;
                            const leftW = !isPos ? Math.min(50, (Math.abs(a.profit_pct) / 100.0) * 50) : 0;
                            const posColor = a.profit_pct >= 50 ? "bg-emerald-500" : "bg-desk-accent";
                            const labelColor = a.profit_pct >= 50 ? "text-emerald-400" : isPos ? "text-desk-accent" : "text-desk-riskText";
                            const subLabel = a.profit_pct >= 50 ? "🎯 50% TP" : isPos ? `${((a.profit_pct / 50) * 100).toFixed(0)}% to target` : "Losing";

                            return (
                              <div>
                                <div className="flex items-center justify-between text-[11px] mb-0.5">
                                  <span className={`font-mono font-semibold ${labelColor}`}>
                                    {a.profit_pct <= -100
                                      ? `−${(Math.abs(a.profit_pct) / 100).toFixed(1)}×`
                                      : `${a.profit_pct > 0 ? "+" : ""}${a.profit_pct.toFixed(1)}%`}
                                  </span>
                                  <span className="text-[11px] text-desk-secondary">
                                    {subLabel}
                                  </span>
                                </div>
                                <div className="relative h-1.5 w-full bg-desk-bg rounded-full overflow-hidden border border-desk-border/60">
                                  <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-desk-border z-10" />
                                  {isPos ? (
                                    <div
                                      className={`absolute left-1/2 top-0 bottom-0 ${posColor} rounded-r-full transition-all`}
                                      style={{ width: `${rightW}%` }}
                                    />
                                  ) : (
                                    <div
                                      className="absolute right-1/2 top-0 bottom-0 bg-desk-riskText rounded-l-full transition-all"
                                      style={{ width: `${leftW}%` }}
                                    />
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                        </td>

                        {/* 12. Expiry */}
                        <td className="py-2 px-2 text-desk-secondary whitespace-nowrap text-[11px]">{a.expiry}</td>

                        {/* 13. Action Protocol */}
                        <td className="py-2 px-2 text-right min-w-[150px] max-w-[200px]">
                          {(() => {
                            const v = positionView(a);
                            return (
                              <>
                                <span
                                  className="inline-block px-1.5 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap"
                                  style={{ backgroundColor: `${v.color}18`, color: v.color, border: `1px solid ${v.color}40` }}
                                >
                                  {v.label}
                                </span>
                                {v.detail && (
                                  <div className="text-[11px] text-desk-secondary mt-0.5 max-w-[195px] ml-auto leading-tight line-clamp-2" title={v.detail}>
                                    {v.detail}
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </td>
                      </tr>

                      {/* Tree Sub-Row */}
                      {isExpanded && a.lifecycle_tree && a.lifecycle_tree.length > 0 && (
                        <tr className="bg-[#0B0E14] border-b border-desk-border/80">
                          <td colSpan={13} className="py-2.5 px-4">
                            <div className="py-2.5 px-4 bg-[#121821] border-l-4 border-desk-accent rounded-r-lg space-y-2 font-mono text-xs shadow-inner">
                              <div className="flex items-center justify-between text-[11px] pb-1.5 border-b border-desk-border/50 text-desk-tertiary">
                                <span className="font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                                  <span>🌿 Campaign Lifecycle Breakdown &middot; {a.ticker}</span>
                                </span>
                                <span className="text-desk-secondary">
                                  Roll Status: <strong className="text-white">{a.rolls} / 2</strong> Max Allowed Rolls Executed
                                </span>
                              </div>

                              <div className="space-y-1.5 pt-0.5">
                                {a.lifecycle_tree.map((node, i) => {
                                  const isLast = i === (a.lifecycle_tree?.length || 0) - 1;
                                  const isInitial = node.step === "initial";
                                  const isRoll = node.step.startsWith("roll");
                                  const isAssign = node.step === "exit_assignment";

                                  return (
                                    <div
                                      key={i}
                                      className="flex flex-col md:flex-row md:items-center justify-between gap-2 p-1.5 rounded hover:bg-[#151D28] transition-colors"
                                    >
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-desk-tertiary select-none font-bold shrink-0">
                                          {isLast ? "└──" : "├──"}
                                        </span>

                                        <span
                                          className={`px-2 py-0.5 rounded text-[11px] font-bold shrink-0 ${
                                            isInitial
                                              ? "bg-sky-500/15 text-sky-400 border border-sky-500/30"
                                              : isRoll
                                              ? "bg-purple-500/15 text-purple-400 border border-purple-500/30"
                                              : isAssign
                                              ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                                              : "bg-desk-raised text-desk-secondary border border-desk-border"
                                          }`}
                                        >
                                          {node.title}
                                        </span>

                                        <span className="text-[11px] text-white font-medium shrink-0">{node.date}</span>

                                        {node.strike && (
                                          <span className="text-[11px] text-desk-secondary shrink-0">
                                            Strike: <strong className="text-white">${node.strike.toFixed(1)}P</strong>
                                          </span>
                                        )}

                                        <span className="text-[11px] text-desk-tertiary font-sans truncate max-w-[280px] lg:max-w-md" title={node.details}>
                                          &middot; {node.details}
                                        </span>
                                      </div>

                                      {/* Amount $ and % */}
                                      <div className="flex items-center gap-2 shrink-0 pl-6 md:pl-0 font-mono">
                                        <span
                                          className={`text-xs font-bold ${
                                            node.amount_dollars >= 0 ? "text-emerald-400" : "text-rose-400"
                                          }`}
                                        >
                                          {node.amount_dollars >= 0 ? "+" : ""}${node.amount_dollars.toFixed(0)}
                                        </span>
                                        <span
                                          className={`text-[11px] font-bold px-1.5 py-0.2 rounded ${
                                            node.pnl_pct >= 0 ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"
                                          }`}
                                        >
                                          {node.pnl_pct >= 0 ? "+" : ""}{node.pnl_pct.toFixed(1)}%
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* ========================================================= */}
      {/* 6. Card 3: Closed Trades & Realized Results               */}
      {/* ========================================================= */}
      {activeView === "history" && (
      <>
      <div className="rounded-card border border-desk-border bg-desk-card overflow-hidden space-y-4">
        <div className="p-4 border-b border-desk-border bg-desk-raised/60 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-desk-text uppercase tracking-wider flex items-center gap-2">
              <span>🏁 Closed Trades &amp; Realized Results</span>
              <span className="text-xs font-mono font-normal text-amber-400">(Simulated)</span>
            </h2>
            <p className="text-xs text-desk-secondary mt-0.5">
              Most recent trades closed by the simulator, using the 50% take-profit rule, net-credit rolls and assignment. Model prices, no bid/ask spreads; not a record of real trades.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const next = !expandAllClosed;
                setExpandAllClosed(next);
                const m: Record<string, boolean> = {};
                closedTrades.forEach((c, i) => {
                  m[`${c.ticker}-${c.close_date}-${i}`] = next;
                });
                setExpandedClosedTrees(m);
              }}
              className="px-2.5 py-1 rounded bg-desk-raised hover:bg-desk-border border border-desk-border text-desk-accent hover:text-white transition-colors font-bold font-mono text-xs"
              title="Expand or collapse lifecycle breakdown for all closed trades"
            >
              {expandAllClosed ? "▲ Collapse All" : "▼ Expand All"}
            </button>
          </div>
        </div>

        {/* 4 Mini KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 px-4">
          <div className="rounded-control bg-desk-raised/60 border border-desk-border p-3">
            <span className="text-[11px] text-desk-secondary uppercase font-medium block">Total Closed</span>
            <span className="text-lg font-bold font-mono text-desk-text">{closedStats.count} Trades</span>
          </div>
          <div className="rounded-control bg-desk-raised/60 border border-desk-border p-3">
            <span className="text-[11px] text-desk-secondary uppercase font-medium block">Win Rate</span>
            <span className={`text-lg font-bold font-mono ${closedStats.wr >= 75 ? "text-emerald-400" : "text-desk-accent"}`}>
              {closedStats.wr.toFixed(1)}%
            </span>
          </div>
          <div className="rounded-control bg-desk-raised/60 border border-desk-border p-3">
            <span className="text-[11px] text-desk-secondary uppercase font-medium block">Realized Gain</span>
            <span className={`text-lg font-bold font-mono ${closedStats.totalPnl >= 0 ? "text-emerald-400" : "text-desk-riskText"}`}>
              {closedStats.totalPnl >= 0 ? "+" : ""}{formatCurrency(closedStats.totalPnl)}
            </span>
          </div>
          <div className="rounded-control bg-desk-raised/60 border border-desk-border p-3">
            <span className="text-[11px] text-desk-secondary uppercase font-medium block">Avg Hold Time</span>
            <span className="text-lg font-bold font-mono text-desk-text">{closedStats.avgDays.toFixed(1)} Days</span>
          </div>
        </div>

        {/* Closed Trades Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="border-b border-desk-border bg-desk-raised text-[11px] text-desk-secondary font-medium uppercase tracking-tight">
              <tr>
                <th className="py-2.5 px-2 text-center w-12">Details</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Open Date</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Close Date</th>
                <th className="py-2.5 px-2">Stock</th>
                <th className="py-2.5 px-1.5 text-center">Rolls</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Put Strike</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Entry &rarr; Exit</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Realized P&amp;L</th>
                <th className="py-2.5 px-2">Days</th>
                <th className="py-2.5 px-2">Result</th>
                <th className="py-2.5 px-2 text-right">Exit Reason &amp; Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-desk-border font-mono text-[11px]">
              {closedTrades.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-desk-secondary font-sans text-xs">
                    No closed trades found in history.
                  </td>
                </tr>
              ) : (
                closedTrades.slice(0, 30).map((c, idx) => {
                  const rowKey = `${c.ticker}-${c.close_date}-${idx}`;
                  const isExpanded = expandedClosedTrees[rowKey] ?? expandAllClosed;
                  const gain = c.realized_gain * 100;
                  const isWin = c.result === "WIN";
                  const rolls = c.rolls ?? (c.exit_type.includes("(2 rolls)") ? 2 : c.exit_type.includes("(1 rolls)") ? 1 : 0);

                  return (
                    <React.Fragment key={rowKey}>
                      <tr className="hover:bg-desk-raised/60 transition-colors">
                        {/* 1. Lifecycle Expander */}
                        <td className="py-2 px-2 text-center">
                          <button
                            onClick={() =>
                              setExpandedClosedTrees((prev) => ({
                                ...prev,
                                [rowKey]: !isExpanded,
                              }))
                            }
                            className={`px-1.5 py-0.5 rounded text-[11px] font-bold border transition-colors ${
                              isExpanded
                                ? "bg-desk-accent/20 border-desk-accent text-desk-accent"
                                : "bg-desk-raised border-desk-border text-desk-secondary hover:text-white"
                            }`}
                            title="Toggle lifecycle & roll details"
                          >
                            {isExpanded ? "▼ Hide" : "▶ Expand"}
                          </button>
                        </td>

                        {/* 2. Open Date */}
                        <td className="py-2 px-2 text-desk-secondary whitespace-nowrap text-[11px]">{c.open_date}</td>

                        {/* 3. Close Date */}
                        <td className="py-2 px-2 text-desk-secondary font-semibold whitespace-nowrap text-[11px]">{c.close_date}</td>

                        {/* 4. Stock */}
                        <td className="py-2 px-2 font-sans font-bold">
                          <Link href={`/ticket/${c.ticker}`} className="text-desk-accent hover:underline">
                            {c.ticker}
                          </Link>
                        </td>

                        {/* 5. Rolls Badge */}
                        <td className="py-2 px-1.5 text-center">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-bold whitespace-nowrap ${
                              rolls === 0
                                ? "bg-desk-bg border border-desk-border text-desk-secondary"
                                : rolls === 1
                                ? "bg-purple-500/15 border border-purple-500/30 text-purple-300"
                                : "bg-amber-500/20 border border-amber-500/40 text-amber-300"
                            }`}
                            title={`${rolls} rolls executed in lifecycle`}
                          >
                            {rolls === 0 ? "0 Rolls" : rolls === 1 ? "1 Roll" : "2 Rolls (Max)"}
                          </span>
                        </td>

                        {/* 6. Put Strike */}
                        <td className="py-2 px-2 font-semibold text-desk-text whitespace-nowrap">${c.strike.toFixed(1)}P</td>

                        {/* 7. Entry -> Exit */}
                        <td className="py-2 px-2 text-desk-secondary whitespace-nowrap text-[11px]">
                          ${c.entry_credit.toFixed(2)} &rarr; ${c.exit_debit.toFixed(2)}
                        </td>

                        {/* 8. Realized P&L ($ & %) */}
                        <td className="py-2 px-2 font-mono whitespace-nowrap">
                          <div className={`font-bold ${gain >= 0 ? "text-emerald-400" : "text-desk-riskText"}`}>
                            {gain >= 0 ? "+" : ""}${gain.toFixed(1)}
                          </div>
                          <div className={`text-[11px] ${c.profit_pct >= 0 ? "text-emerald-400" : "text-desk-riskText"}`}>
                            {c.profit_pct > 0 ? "+" : ""}{c.profit_pct.toFixed(1)}%
                          </div>
                        </td>

                        {/* 9. Days */}
                        <td className="py-2 px-2 text-desk-secondary whitespace-nowrap">{c.days_held}d</td>

                        {/* 10. Result */}
                        <td className="py-2 px-2">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-bold ${
                              isWin
                                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                : "bg-desk-risk/15 text-desk-riskText border border-desk-risk/30"
                            }`}
                          >
                            {c.result}
                          </span>
                        </td>

                        {/* 11. Exit Reason */}
                        <td className="py-2 px-2 text-right text-desk-secondary text-[11px] truncate max-w-[200px]">
                          <span className={c.exit_type.includes("Stop Loss") ? "text-rose-400 font-bold" : c.exit_type.includes("Assigned") ? "text-amber-400 font-bold" : ""}>
                            {c.exit_type}
                          </span>
                        </td>
                      </tr>

                      {/* Tree Sub-Row */}
                      {isExpanded && c.lifecycle_tree && c.lifecycle_tree.length > 0 && (
                        <tr className="bg-[#0B0E14] border-b border-desk-border/80">
                          <td colSpan={11} className="py-2.5 px-4">
                            <div className="py-2.5 px-4 bg-[#121821] border-l-4 border-emerald-500 rounded-r-lg space-y-2 font-mono text-xs shadow-inner">
                              <div className="flex items-center justify-between text-[11px] pb-1.5 border-b border-desk-border/50 text-desk-tertiary">
                                <span className="font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                                  <span>🌿 Campaign Lifecycle Breakdown &middot; {c.ticker}</span>
                                </span>
                                <span className="text-desk-secondary">
                                  {c.days_held} Days Hold &middot; {rolls} Roll{rolls === 1 ? "" : "s"} &middot; Outcome: <strong className={isWin ? "text-emerald-400" : "text-rose-400"}>{c.result}</strong>
                                </span>
                              </div>

                              <div className="space-y-1.5 pt-0.5">
                                {c.lifecycle_tree.map((node, i) => {
                                  const isLast = i === (c.lifecycle_tree?.length || 0) - 1;
                                  const isInitial = node.step === "initial";
                                  const isRoll = node.step.startsWith("roll");
                                  const isTP = node.step === "exit_tp";
                                  const isStop = node.step === "exit_loss";
                                  const isAssign = node.step === "exit_assignment";

                                  return (
                                    <div
                                      key={i}
                                      className="flex flex-col md:flex-row md:items-center justify-between gap-2 p-1.5 rounded hover:bg-[#151D28] transition-colors"
                                    >
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-desk-tertiary select-none font-bold shrink-0">
                                          {isLast ? "└──" : "├──"}
                                        </span>

                                        <span
                                          className={`px-2 py-0.5 rounded text-[11px] font-bold shrink-0 ${
                                            isInitial
                                              ? "bg-sky-500/15 text-sky-400 border border-sky-500/30"
                                              : isRoll
                                              ? "bg-purple-500/15 text-purple-400 border border-purple-500/30"
                                              : isTP
                                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                              : isStop
                                              ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                                              : isAssign
                                              ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                                              : "bg-desk-raised text-desk-secondary border border-desk-border"
                                          }`}
                                        >
                                          {node.title}
                                        </span>

                                        <span className="text-[11px] text-white font-medium shrink-0">{node.date}</span>

                                        {node.strike && (
                                          <span className="text-[11px] text-desk-secondary shrink-0">
                                            Strike: <strong className="text-white">${node.strike.toFixed(1)}P</strong>
                                          </span>
                                        )}

                                        <span className="text-[11px] text-desk-tertiary font-sans truncate max-w-[280px] lg:max-w-md" title={node.details}>
                                          &middot; {node.details}
                                        </span>
                                      </div>

                                      {/* Amount $ and % */}
                                      <div className="flex items-center gap-2 shrink-0 pl-6 md:pl-0 font-mono">
                                        <span
                                          className={`text-xs font-bold ${
                                            node.amount_dollars >= 0 ? "text-emerald-400" : "text-rose-400"
                                          }`}
                                        >
                                          {node.amount_dollars >= 0 ? "+" : ""}${node.amount_dollars.toFixed(0)}
                                        </span>
                                        <span
                                          className={`text-[11px] font-bold px-1.5 py-0.2 rounded ${
                                            node.pnl_pct >= 0 ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"
                                          }`}
                                        >
                                          {node.pnl_pct >= 0 ? "+" : ""}{node.pnl_pct.toFixed(1)}%
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 7. Equity curve of simulated trades, 1 contract each, with a date range slider */}
      <EquityCurve />
      </>
      )}

      {activeView === "analysis" && <EvidencePage />}

      {activeView === "rules" && <RulesPage />}

      {/* Daily chart for a clicked setup: signal price and CSP strike lines */}
      <SignalChartModal
        ticker={chartSetup?.ticker ?? null}
        name={chartSetup?.name}
        signalPrice={chartSetup?.spot}
        strike={chartSetup?.strike}
        expiry={chartSetup?.expiry}
        onClose={() => setChartSetup(null)}
      />

      {/* 8. Legend Footer */}
      <footer className="rounded-card border border-desk-border bg-desk-raised/40 p-4 text-xs text-desk-secondary space-y-1">
        <p>
          <strong className="text-desk-text">Market odds:</strong> Implied probability of expiring out of the money derived directly from options chain delta and Parkinson historical volatility.
        </p>
        <p>
          <strong className="text-desk-text">Cushion:</strong> Percentage drop required before the underlying reaches your strike price.
        </p>
      </footer>
    </div>
  );
}
